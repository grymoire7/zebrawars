// Pure (no three): turns a resolved turn into a timeline the views animate. Lives in render because
// only presentation reads it; the sim never sees playback.
import type {
  BattleState,
  ChargeKind,
  Coord,
  GranulomaId,
  GermId,
  SimEvent,
  SwarmId,
} from "../sim/types";
import type { GermKindId } from "../sim/germs";

export type ResolveStep = "move" | "engulf" | "germ" | "tick";

interface BeatBase {
  readonly step: ResolveStep;
  /** Seconds from the start of playback (after compression). */
  readonly start: number;
  readonly duration: number;
  /** When this beat's log lines appear (the impact moment). */
  readonly reveal: number;
  /** Indices into the event list this beat plays. */
  readonly events: readonly number[];
}

export type EngulfOutcome = "kill" | "residualKill" | "load";

export type Beat = BeatBase &
  (
    | {
        readonly kind: "move";
        readonly swarmId: SwarmId;
        readonly path: readonly Coord[];
      }
    | {
        readonly kind: "engulf";
        readonly swarmId: SwarmId;
        readonly germId: GermId;
        /** Where the swarm stands when it engulfs (after its move). */
        readonly from: Coord;
        readonly at: Coord;
        readonly outcome: EngulfOutcome;
        /** Residual kill chance rolled; null when nothing was rolled (leaky). */
        readonly chance: number | null;
        /** Load count after the beat. */
        readonly load: number;
        /**
         * In a pair fight (#93), the other swarms in it, each where it stands, pouring on with
         * `swarmId` (the pair's lead swarm, which takes the germ); empty for a lone engulf.
         */
        readonly pair: readonly { swarmId: SwarmId; from: Coord }[];
      }
    | {
        /** A lone swarm bit a big germ (#92): it shrank by one and stayed on its tile. */
        readonly kind: "bite";
        readonly swarmId: SwarmId;
        readonly germId: GermId;
        /** Where the swarm stands when it bites (after its move). */
        readonly from: Coord;
        readonly at: Coord;
        readonly sizeBefore: number;
        readonly size: number;
      }
    | {
        readonly kind: "killed";
        readonly germId: GermId;
        readonly at: Coord;
      }
    | {
        /** A swarm stepped next to a hidden germ: it turns visible. */
        readonly kind: "reveal";
        readonly germId: GermId;
        readonly at: Coord;
        readonly swarmId: SwarmId;
      }
    | {
        /** A charge: a dose from above onto a germ, or onto a swarm's carried load. */
        readonly kind: "dose";
        readonly charge: ChargeKind;
        readonly target: "germ" | "load";
        readonly at: Coord;
        readonly germId: GermId | null;
        readonly swarmId: SwarmId | null;
        /** Load count before and after (0 and 0 for a germ target). */
        readonly loadBefore: number;
        readonly load: number;
      }
    | {
        readonly kind: "walled";
        readonly swarmId: SwarmId;
        readonly granulomaId: GranulomaId;
        readonly at: Coord;
      }
    | {
        /** Carried-load kill rolls: a ResidualKill run with no Engulfed before it. */
        readonly kind: "carried";
        readonly swarmId: SwarmId;
        readonly at: Coord;
        readonly rolls: number;
        /** At least one roll killed its germ. */
        readonly success: boolean;
        /** Load count after the beat. */
        readonly load: number;
      }
    | {
        readonly kind: "grow";
        readonly germId: GermId;
        readonly at: Coord;
        readonly sizeBefore: number;
        readonly size: number;
      }
    | {
        readonly kind: "spread" | "spore";
        readonly germId: GermId;
        readonly newGermId: GermId;
        readonly from: Coord;
        readonly to: Coord;
        readonly size: number;
        readonly parentSizeBefore: number;
        readonly parentSize: number;
      }
    | {
        readonly kind: "blocked";
        readonly germId: GermId;
        readonly intent: "spread" | "spore";
        readonly from: Coord;
        readonly at: Coord;
        readonly swarmId: SwarmId;
      }
    | {
        /** A group arrived at its door (the new germ is in the after state). */
        readonly kind: "arrive";
        readonly germId: GermId;
        readonly germ: GermKindId;
        readonly at: Coord;
        readonly size: number;
        /** Size added by missed doses (0 when none). */
        readonly bonus: number;
      }
    | {
        /** A swarm on the door met the group: it died there or tries again next turn. */
        readonly kind: "arriveBlocked";
        readonly germ: GermKindId;
        readonly at: Coord;
        readonly size: number;
        readonly swarmId: SwarmId | null;
        readonly fate: "died" | "delayed";
      }
    | {
        readonly kind: "inflame";
        readonly at: Coord;
        readonly inflammation: number;
      }
    | {
        readonly kind: "tissue";
        readonly from: number;
        readonly to: number;
      }
  );

export type BeatKind = Beat["kind"];

export interface ResolveStepSpan {
  readonly step: ResolveStep;
  readonly start: number;
  readonly end: number;
}

export interface Timeline {
  readonly beats: readonly Beat[];
  readonly steps: readonly ResolveStepSpan[];
  /** Total seconds at 1x, tail included. 0 when there is nothing to play. */
  readonly duration: number;
  /** Factor applied to fit MAX_DURATION (1 = uncompressed). */
  readonly compression: number;
}

/**
 * Seconds at 1x. Moves are short and simultaneous; engulfs are the climax, staggered so each
 * flash or swell reads on its own; germs cascade in telegraph order with overlap.
 */
export const TIMING = {
  moveBase: 0.3,
  movePerStep: 0.18,
  moveMax: 1.0,
  engulf: 1.05,
  engulfRoll: 1.3,
  engulfStagger: 0.28,
  bite: 0.85,
  grow: 0.5,
  reveal: 0.6,
  dose: 1.9,
  wall: 0.7,
  carried: 0.8,
  spread: 0.65,
  spore: 0.85,
  blocked: 0.75,
  arrive: 0.7,
  arriveBlocked: 0.75,
  germStagger: 0.24,
  tick: 0.55,
  stepGap: 0.18,
  tail: 0.3,
  maxDuration: 4,
} as const;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type Draft = DistributiveOmit<Beat, "start" | "duration" | "reveal"> & {
  duration: number;
  /** Reveal as a fraction of the beat. */
  revealAt: number;
};

const STEPS: readonly ResolveStep[] = ["move", "engulf", "germ", "tick"];

/**
 * Groups events into beats by step, staggers them, and compresses the whole thing to at most
 * TIMING.maxDuration. `before` supplies what events leave out (start sizes, where a blocked
 * germ sits, swarm positions, starting tissue health).
 */
export function buildTimeline(
  before: BattleState,
  events: readonly SimEvent[],
): Timeline {
  const drafts: Record<ResolveStep, Draft[]> = {
    move: [],
    engulf: [],
    germ: [],
    tick: [],
  };
  const swarmAt = new Map<SwarmId, Coord>(
    before.swarms.map((s) => [s.id, s.at]),
  );
  const germ = new Map(before.germs.map((p) => [p.id, p]));
  const sizes = new Map(before.germs.map((p) => [p.id, p.size]));
  const loads = new Map(before.swarms.map((s) => [s.id, s.load.length]));
  let tissue = before.tissueHealth;
  const inflamed = new Map<number, Draft>();

  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    switch (e.type) {
      case "SwarmMoved": {
        const steps = Math.max(1, e.path.length - 1);
        drafts.move.push({
          kind: "move",
          step: "move",
          swarmId: e.swarmId,
          path: e.path,
          events: [i],
          duration: Math.min(
            TIMING.moveMax,
            TIMING.moveBase + TIMING.movePerStep * steps,
          ),
          revealAt: 1,
        });
        swarmAt.set(e.swarmId, e.path[e.path.length - 1]!);
        break;
      }
      case "Paired":
        // Played by the Engulfed that always follows it, as one beat.
        break;
      case "Engulfed": {
        // Engulfed is followed by an optional ResidualKill and then Killed or Loaded. In a pair
        // fight (#93) a Paired comes just before it.
        const paired = events[i - 1];
        const pairIds =
          paired?.type === "Paired" && paired.germId === e.germId
            ? paired.swarmIds.filter((id) => id !== e.swarmId)
            : [];
        const idx = pairIds.length > 0 ? [i - 1, i] : [i];
        let chance: number | null = null;
        let outcome: EngulfOutcome = "kill";
        let j = i + 1;
        const r = events[j];
        if (r?.type === "ResidualKill" && r.swarmId === e.swarmId) {
          chance = r.chance;
          outcome = r.success ? "residualKill" : "load";
          idx.push(j++);
        }
        const end = events[j];
        if (end?.type === "Killed" && end.germId === e.germId) {
          idx.push(j++);
        } else if (end?.type === "Loaded" && end.swarmId === e.swarmId) {
          outcome = "load";
          loads.set(e.swarmId, end.load.length);
          idx.push(j++);
        }
        const p = germ.get(e.germId);
        drafts.engulf.push({
          kind: "engulf",
          step: "engulf",
          swarmId: e.swarmId,
          germId: e.germId,
          from: swarmAt.get(e.swarmId) ?? p?.at ?? { x: 0, y: 0 },
          at: p?.at ?? swarmAt.get(e.swarmId) ?? { x: 0, y: 0 },
          outcome,
          chance,
          load: loads.get(e.swarmId) ?? 0,
          pair: pairIds.map((id) => ({
            swarmId: id,
            from: swarmAt.get(id) ?? { x: 0, y: 0 },
          })),
          events: idx,
          duration:
            chance !== null && chance > 0 ? TIMING.engulfRoll : TIMING.engulf,
          revealAt: 0.6,
        });
        i = j - 1;
        break;
      }
      case "Bitten":
        drafts.engulf.push({
          kind: "bite",
          step: "engulf",
          swarmId: e.swarmId,
          germId: e.germId,
          from: swarmAt.get(e.swarmId) ?? e.at,
          at: e.at,
          sizeBefore: sizes.get(e.germId) ?? e.size + 1,
          size: e.size,
          events: [i],
          duration: TIMING.bite,
          revealAt: 0.55,
        });
        sizes.set(e.germId, e.size);
        break;
      case "Revealed":
        drafts.engulf.push({
          kind: "reveal",
          step: "engulf",
          germId: e.germId,
          at: e.at,
          swarmId: e.swarmId,
          events: [i],
          duration: TIMING.reveal,
          revealAt: 0.35,
        });
        break;
      case "ChargeUsed": {
        // Followed by Killed (germ target) or Loaded (load target).
        const idx = [i];
        const next = events[i + 1];
        const loadBefore = e.swarmId ? (loads.get(e.swarmId) ?? 0) : 0;
        let load = loadBefore;
        if (
          e.target === "germ" &&
          next?.type === "Killed" &&
          next.germId === e.germId
        ) {
          idx.push(i + 1);
        } else if (
          e.target === "load" &&
          next?.type === "Loaded" &&
          next.swarmId === e.swarmId
        ) {
          load = next.load.length;
          loads.set(next.swarmId, load);
          idx.push(i + 1);
        }
        drafts.engulf.push({
          kind: "dose",
          step: "engulf",
          charge: e.charge,
          target: e.target,
          at: e.at,
          germId: e.germId,
          swarmId: e.swarmId,
          loadBefore,
          load,
          events: idx,
          duration: TIMING.dose,
          revealAt: 0.55,
        });
        i += idx.length - 1;
        break;
      }
      case "Killed":
        drafts.engulf.push({
          kind: "killed",
          step: "engulf",
          germId: e.germId,
          at: e.at,
          events: [i],
          duration: TIMING.grow,
          revealAt: 0.3,
        });
        break;
      case "Walled":
        drafts.engulf.push({
          kind: "walled",
          step: "engulf",
          swarmId: e.swarmId,
          granulomaId: e.granulomaId,
          at: e.at,
          events: [i],
          duration: TIMING.wall,
          revealAt: 0.5,
        });
        loads.set(e.swarmId, 0);
        break;
      case "ResidualKill": {
        // A roll not folded into an Engulfed is a carried load's: the run for one swarm, then
        // the Loaded that follows if any load died.
        const idx = [i];
        let success = e.success;
        let j = i + 1;
        for (
          let r = events[j];
          r?.type === "ResidualKill" && r.swarmId === e.swarmId;
          r = events[++j]
        ) {
          success ||= r.success;
          idx.push(j);
        }
        const end = events[j];
        if (end?.type === "Loaded" && end.swarmId === e.swarmId) {
          loads.set(e.swarmId, end.load.length);
          idx.push(j++);
        }
        drafts.engulf.push({
          kind: "carried",
          step: "engulf",
          swarmId: e.swarmId,
          at: swarmAt.get(e.swarmId) ?? { x: 0, y: 0 },
          rolls: idx.filter((n) => events[n]!.type === "ResidualKill").length,
          success,
          load: loads.get(e.swarmId) ?? 0,
          events: idx,
          duration: TIMING.carried,
          revealAt: 0.5,
        });
        i = j - 1;
        break;
      }
      case "Grew":
        drafts.germ.push({
          kind: "grow",
          step: "germ",
          germId: e.germId,
          at: germ.get(e.germId)?.at ?? { x: 0, y: 0 },
          sizeBefore: sizes.get(e.germId) ?? e.size,
          size: e.size,
          events: [i],
          duration: TIMING.grow,
          revealAt: 0.45,
        });
        sizes.set(e.germId, e.size);
        break;
      case "Spread":
      case "Spored":
        drafts.germ.push({
          kind: e.type === "Spread" ? "spread" : "spore",
          step: "germ",
          germId: e.germId,
          newGermId: e.newGermId,
          from: e.from,
          to: e.to,
          size: e.size,
          parentSizeBefore: sizes.get(e.germId) ?? e.parentSize,
          parentSize: e.parentSize,
          events: [i],
          duration: e.type === "Spread" ? TIMING.spread : TIMING.spore,
          revealAt: 0.75,
        });
        sizes.set(e.germId, e.parentSize);
        sizes.set(e.newGermId, e.size);
        break;
      case "Blocked":
        drafts.germ.push({
          kind: "blocked",
          step: "germ",
          germId: e.germId,
          intent: e.intent,
          from: germ.get(e.germId)?.at ?? e.at,
          at: e.at,
          swarmId: e.swarmId,
          events: [i],
          duration: TIMING.blocked,
          revealAt: 0.5,
        });
        break;
      case "Arrived":
        drafts.germ.push({
          kind: "arrive",
          step: "germ",
          germId: e.germId,
          germ: e.kind,
          at: e.at,
          size: e.size,
          bonus: e.bonus ?? 0,
          events: [i],
          duration: TIMING.arrive,
          revealAt: 0.5,
        });
        break;
      case "ArrivalBlocked":
        drafts.germ.push({
          kind: "arriveBlocked",
          step: "germ",
          germ: e.kind,
          at: e.at,
          size: e.size,
          swarmId: e.swarmId,
          fate: e.fate,
          events: [i],
          duration: TIMING.arriveBlocked,
          revealAt: 0.5,
        });
        break;
      case "InflammationChanged": {
        // Several changes to one tile in a turn play as one pulse to the last value.
        const key = e.at.y * before.board.width + e.at.x;
        const prev = inflamed.get(key);
        if (prev && prev.kind === "inflame") {
          inflamed.set(key, {
            ...prev,
            inflammation: e.inflammation,
            events: [...prev.events, i],
          });
        } else {
          inflamed.set(key, {
            kind: "inflame",
            step: "tick",
            at: e.at,
            inflammation: e.inflammation,
            events: [i],
            duration: TIMING.tick,
            revealAt: 0.4,
          });
        }
        break;
      }
      case "TissueDamaged":
        drafts.tick.push({
          kind: "tissue",
          step: "tick",
          from: tissue,
          to: e.tissueHealth,
          events: [i],
          duration: TIMING.tick,
          revealAt: 0.4,
        });
        tissue = e.tissueHealth;
        break;
      default:
      // A stray Loaded has no beat and is revealed at the end with any other unmatched event.
    }
  }
  drafts.tick.unshift(...inflamed.values());

  const stagger: Record<ResolveStep, number> = {
    move: 0,
    engulf: TIMING.engulfStagger,
    germ: TIMING.germStagger,
    tick: 0,
  };
  const beats: Beat[] = [];
  const steps: ResolveStepSpan[] = [];
  let cursor = 0;
  for (const step of STEPS) {
    const list = drafts[step];
    if (list.length === 0) continue;
    if (steps.length > 0) cursor += TIMING.stepGap;
    const start = cursor;
    let end = start;
    list.forEach((d, n) => {
      const s = start + n * stagger[step];
      const { revealAt, duration, ...rest } = d;
      beats.push({
        ...rest,
        start: s,
        duration,
        reveal: s + duration * revealAt,
      } as Beat);
      end = Math.max(end, s + duration);
    });
    steps.push({ step, start, end });
    cursor = end;
  }
  if (beats.length === 0) {
    return { beats, steps, duration: 0, compression: 1 };
  }
  const raw = cursor + TIMING.tail;
  const k = raw > TIMING.maxDuration ? TIMING.maxDuration / raw : 1;
  if (k === 1) return { beats, steps, duration: raw, compression: 1 };
  return {
    beats: beats.map((b) => ({
      ...b,
      start: b.start * k,
      duration: b.duration * k,
      reveal: b.reveal * k,
    })),
    steps: steps.map((p) => ({ ...p, start: p.start * k, end: p.end * k })),
    duration: TIMING.maxDuration,
    compression: k,
  };
}

/** 0..1 progress of `beat` at time `t` (0 before it starts, 1 once it ends). */
export function beatProgress(beat: Beat, t: number): number {
  if (beat.duration <= 0) return t >= beat.start ? 1 : 0;
  return Math.min(1, Math.max(0, (t - beat.start) / beat.duration));
}

export type Speed = 1 | 2;

/**
 * One turn's playback. Shows `before` while playing and `after` once done; the views animate the
 * gap from the timeline. Skipping only moves the clock, so it always lands on `after`.
 */
export interface Playback {
  readonly before: BattleState;
  readonly after: BattleState;
  readonly events: readonly SimEvent[];
  readonly timeline: Timeline;
  /** Seconds into the timeline. */
  readonly time: number;
  readonly done: boolean;
  /** Ended by skip rather than by running out. */
  readonly skipped: boolean;
  speed: Speed;
  /** Advances by real seconds (times speed). True if what the HUD shows changed. */
  advance(dtSeconds: number): boolean;
  skip(): void;
  /** Events whose beat has reached its impact, in event order. */
  revealed(): readonly SimEvent[];
  /** The state the board should show: `before` while playing, `after` when done. */
  displayState(): BattleState;
}

export function createPlayback(
  before: BattleState,
  events: readonly SimEvent[],
  after: BattleState,
  speed: Speed = 1,
): Playback {
  const timeline = buildTimeline(before, events);
  const revealAt = new Float64Array(events.length).fill(timeline.duration);
  for (const b of timeline.beats) {
    for (const i of b.events) revealAt[i] = b.reveal;
  }
  let time = 0;
  let done = timeline.duration === 0;
  let skipped = false;
  let shown = done ? events.length : 0;
  const count = () => {
    if (done) return events.length;
    let n = 0;
    for (let i = 0; i < revealAt.length; i++) if (revealAt[i]! <= time) n++;
    return n;
  };
  const pb: Playback = {
    before,
    after,
    events,
    timeline,
    get time() {
      return time;
    },
    get done() {
      return done;
    },
    get skipped() {
      return skipped;
    },
    speed,
    advance(dt) {
      if (done) return false;
      time = Math.min(timeline.duration, time + dt * pb.speed);
      if (time >= timeline.duration) done = true;
      const n = count();
      const changed = n !== shown || done;
      shown = n;
      return changed;
    },
    skip() {
      if (done) return;
      skipped = true;
      time = timeline.duration;
      done = true;
      shown = events.length;
    },
    revealed() {
      if (done) return events;
      return events.filter((_, i) => revealAt[i]! <= time);
    },
    displayState: () => (done ? after : before),
  };
  return pb;
}
