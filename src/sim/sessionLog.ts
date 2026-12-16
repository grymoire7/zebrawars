import type { DifficultyId } from "./difficulty";
import type { CampaignStep, CampaignSummary } from "./campaign";
import type {
  BattleReason,
  ActivityId,
  Dose,
  DoctorTiming,
  EventId,
  Symptom,
} from "./life/types";
import type { GermKindId } from "./germs";
import type { SkirmishGame } from "./skirmish";
import type {
  BattleGrade,
  BattleKind,
  ChargeOrder,
  Coord,
  Order,
} from "./types";

// The playtest session log (T14): plain JSON entries, appended in order, exported as a file. No
// names, dates or device data: `t` is milliseconds since the session started, supplied by the UI
// along with every other timing. Campaign steps are logged from their events; turns, probes and UI
// actions come from the UI directly.

interface At {
  /** Milliseconds since the session started. */
  readonly t: number;
}

interface InCycle extends At {
  readonly cycle: number;
}

export type SessionEntry =
  | (At & {
      readonly type: "session";
      readonly seed: number;
      readonly cycles: number;
      /** Omitted for a standard summer, so standard logs read as they always did. */
      readonly difficulty?: DifficultyId;
    })
  | (InCycle & { readonly type: "weekStarted"; readonly energy: number })
  | (InCycle & {
      readonly type: "activity";
      readonly action: "placed";
      readonly day: number;
      readonly slot: number;
      readonly activity: ActivityId;
    })
  | (InCycle & {
      readonly type: "meds";
      readonly day: number;
      readonly taken: boolean;
      readonly cause: Dose["cause"];
      /** Why a slipped dose slipped; absent in older logs and for other causes. */
      readonly because?: "lateNight" | "event";
    })
  | (InCycle & {
      /** The week's life event, logged once when the week starts. */
      readonly type: "event";
      readonly event: EventId;
    })
  | (InCycle & {
      readonly type: "friction";
      readonly day: number;
      readonly activity: ActivityId;
    })
  | (InCycle & {
      readonly type: "symptom";
      readonly day: number;
      readonly kind: Symptom["kind"];
    })
  | (InCycle & {
      /** Last week's lost skirmish: flavor, not a symptom. */
      readonly type: "aftermath";
      readonly kind: "wornOut" | "flareUp";
    })
  | (InCycle & {
      readonly type: "doctor";
      readonly day: number;
      readonly timing: DoctorTiming;
      readonly finding: "reservoir" | "viral";
      readonly revealed: number;
    })
  | (InCycle & {
      readonly type: "exposure";
      readonly day: number;
      readonly activity: ActivityId;
      readonly chance: number;
      readonly exposed: boolean;
      readonly kinds: readonly GermKindId[];
    })
  | (InCycle & {
      readonly type: "battleStarted";
      readonly battleKind: BattleKind;
      /** Written on every skirmish; read it with skirmishGameOf. */
      readonly game?: SkirmishGame;
      readonly reasons: readonly BattleReason[];
      readonly hiddenGerms: number;
      /**
       * The battle was built with #87's rules (the debug switch), so a replay must turn them on.
       * Omitted = off, so logs without the switch read as they always did.
       */
      readonly newRules?: true;
    })
  | (InCycle & {
      /**
       * Where the player put the swarms before turn 1 (#89), in swarm order: logged when Play
       * starts turn 1, before that turn's entry, so a placed battle replays exactly.
       */
      readonly type: "placement";
      readonly swarms: readonly Coord[];
      /** From the battle opening to Play. */
      readonly planningMs: number;
    })
  | (InCycle & {
      readonly type: "turn";
      readonly turn: number;
      readonly orders: readonly Order[];
      readonly chargeOrder: ChargeOrder | null;
      /** From the telegraph appearing to Play Turn. */
      readonly planningMs: number;
      /** Playback watched before it ended or was skipped. */
      readonly playbackMs: number;
      readonly skipped: boolean;
      readonly replays: number;
      /** Playback speed multiplier (1, 2). */
      readonly speed: number;
    })
  | (InCycle & {
      /** The prediction probe: what the player said would happen, scored by the observer. */
      readonly type: "probe";
      readonly turn: number;
      readonly correct: boolean | null;
      readonly note: string;
    })
  | (InCycle & {
      readonly type: "outcome";
      readonly battleKind: BattleKind;
      readonly game?: SkirmishGame;
      /**
       * "abandoned" closes a fight left mid-play (skin game, lung skirmish or full battle) and started
       * over on Continue: it pairs the battleStarted and ends the abandoned turns, but it is not a
       * result, so a reader counting results skips it.
       */
      readonly result: BattleGrade | "notCleared" | "abandoned";
      readonly tissueLost: number;
      readonly reservoirs: number;
    })
  | (InCycle & {
      readonly type: "carried";
      readonly kept: number;
      readonly dropped: number;
      readonly energyNext: number;
    })
  | (At & {
      readonly type: "ui";
      readonly action: string;
      readonly detail: string;
    })
  | (At & { readonly type: "ended"; readonly summary: CampaignSummary });

export type SessionEntryType = SessionEntry["type"];

/** The game a logged skirmish was played on; an entry written before `game` existed was the lung. */
export const skirmishGameOf = (e: {
  readonly game?: SkirmishGame;
}): SkirmishGame => e.game ?? "lung";

export interface SessionLog {
  readonly schema: 1;
  readonly entries: readonly SessionEntry[];
}

const TYPES: readonly SessionEntryType[] = [
  "session",
  "weekStarted",
  "activity",
  "meds",
  "event",
  "friction",
  "symptom",
  "aftermath",
  "doctor",
  "exposure",
  "battleStarted",
  "placement",
  "turn",
  "probe",
  "outcome",
  "carried",
  "ui",
  "ended",
];

export function createSessionLog(
  seed: number,
  cycles: number,
  t = 0,
  difficulty: DifficultyId = "standard",
): SessionLog {
  const harder = difficulty === "standard" ? {} : { difficulty };
  return {
    schema: 1,
    entries: [{ t, type: "session", seed, cycles, ...harder }],
  };
}

/** Appends one entry. Throws if time runs backwards, so a log always replays in order. */
export function appendEntry(log: SessionLog, entry: SessionEntry): SessionLog {
  const last = log.entries.at(-1);
  if (last && entry.t < last.t) {
    throw new Error(
      `entry at ${entry.t} ms is before the last one (${last.t} ms)`,
    );
  }
  return { ...log, entries: [...log.entries, entry] };
}

/** The entries a campaign step's events make, all stamped `t`. */
export function entriesFor(step: CampaignStep, t: number): SessionEntry[] {
  const c = step.state;
  const cycle = c.cycle;
  const out: SessionEntry[] = [];
  for (const e of step.events) {
    switch (e.type) {
      case "Life": {
        const v = e.event;
        if (v.type === "ActivityPlaced") {
          out.push({
            t,
            cycle,
            type: "activity",
            action: "placed",
            day: v.day,
            slot: v.slot,
            activity: v.activity,
          });
        } else if (v.type === "MedsTaken" || v.type === "MedsSkipped") {
          out.push({
            t,
            cycle,
            type: "meds",
            day: v.day,
            taken: v.type === "MedsTaken",
            cause: v.cause,
            ...(v.type === "MedsSkipped" && v.because
              ? { because: v.because }
              : {}),
          });
        } else if (v.type === "WeekEvent") {
          out.push({ t, cycle, type: "event", event: v.event });
        } else if (v.type === "FrictionEvent") {
          out.push({
            t,
            cycle,
            type: "friction",
            day: v.day,
            activity: v.activity,
          });
        } else if (v.type === "SymptomAppeared") {
          out.push({
            t,
            cycle,
            type: "symptom",
            day: v.symptom.day,
            kind: v.symptom.kind,
          });
        } else if (v.type === "SkirmishAftermath") {
          out.push({ t, cycle, type: "aftermath", kind: v.aftermath.kind });
        } else if (v.type === "DoctorVisited") {
          out.push({
            t,
            cycle,
            type: "doctor",
            day: v.day,
            timing: v.timing,
            finding: v.finding,
            revealed: v.revealed,
          });
        } else if (v.type === "ExposureRolled") {
          out.push({
            t,
            cycle,
            type: "exposure",
            day: v.day,
            activity: v.activity,
            chance: v.chance,
            exposed: v.exposed,
            kinds: v.kinds,
          });
        }
        break;
      }
      case "WeekStarted":
        out.push({ t, cycle: e.cycle, type: "weekStarted", energy: e.energy });
        break;
      case "BattleStarted":
        out.push({
          t,
          cycle,
          type: "battleStarted",
          battleKind: e.battleKind,
          ...(e.game ? { game: e.game } : {}),
          reasons: e.reasons,
          hiddenGerms: e.hiddenGerms,
          ...(e.newRules ? { newRules: true as const } : {}),
        });
        break;
      case "BattleEnded": {
        // A fight left mid-play was never graded, cost no tissue and found no reservoir.
        const ended = "abandoned" in e ? null : e;
        out.push({
          t,
          cycle,
          type: "outcome",
          battleKind: e.battleKind,
          ...(e.battleKind === "skirmish" ? { game: e.game } : {}),
          result: ended?.outcome.grade ?? "abandoned",
          tissueLost: ended?.outcome.tissue.lost ?? 0,
          // A skirmish's board never holds a reservoir.
          reservoirs:
            ended?.battleKind === "full" ? ended.outcome.reservoirs.length : 0,
        });
        break;
      }
      case "Carried":
        out.push({
          t,
          cycle: c.history.at(-1)?.cycle ?? cycle,
          type: "carried",
          kept: e.kept.length,
          dropped: e.dropped.length,
          energyNext: e.energy.to,
        });
        break;
      case "CampaignEnded":
        out.push({ t, type: "ended", summary: e.summary });
        break;
      case "Battle":
        break;
    }
  }
  return out;
}

/** Logs a campaign step: every entry its events make, stamped `t`. */
export function logStep(
  log: SessionLog,
  step: CampaignStep,
  t: number,
): SessionLog {
  return entriesFor(step, t).reduce(appendEntry, log);
}

export function exportSessionLog(log: SessionLog): string {
  return JSON.stringify(log, null, 2);
}

/** Logs exported before the glossary rename stored an exposure entry's `exposed` flag as `landed`. */
function readLegacyExposure(e: SessionEntry): SessionEntry {
  if (e.type !== "exposure" || !("landed" in e)) return e;
  const { landed, ...rest } = e as SessionEntry & { landed: boolean };
  return { ...rest, exposed: landed } as SessionEntry;
}

/** Logs exported before the glossary rename stored a turn's charge order as `support` (its type was "support" too). */
function readLegacyChargeOrder(e: SessionEntry): SessionEntry {
  if (e.type !== "turn" || !("support" in e)) return e;
  const { support, ...rest } = e as SessionEntry & {
    support: (Record<string, unknown> & { type: string }) | null;
  };
  const chargeOrder = support && { ...support, type: "charge" };
  return { ...rest, chargeOrder } as SessionEntry;
}

/** Reads an exported log back. Throws on anything that is not one. */
export function parseSessionLog(text: string): SessionLog {
  const data: unknown = JSON.parse(text);
  const log = data as SessionLog;
  if (
    typeof data !== "object" ||
    data === null ||
    log.schema !== 1 ||
    !Array.isArray(log.entries)
  ) {
    throw new Error("not a session log");
  }
  log.entries.forEach((e, i) => {
    if (typeof e?.t !== "number" || !TYPES.includes(e.type)) {
      throw new Error(`entry ${i} is not a session entry`);
    }
  });
  return {
    ...log,
    entries: log.entries.map((e) =>
      readLegacyChargeOrder(readLegacyExposure(e)),
    ),
  };
}
