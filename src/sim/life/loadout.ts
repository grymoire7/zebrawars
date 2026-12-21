import { sameCoord } from "../board";
import { battleSettings, PARAMS } from "../params";
import type { GermKindId } from "../germs";
import { rngInt, type RngState } from "../rng";
import type {
  Arrival,
  BattleKind,
  Coord,
  PatrolThreats,
  WaveSettings,
} from "../types";
import { missedDosesOf } from "./meds";
import { battleDueReasons, battleKindOf, weekOver } from "./calendar";
import { activityDef } from "./activities";
import type { BattleReason, LifeState } from "./types";

// The only bridge from the life phase into a battle: plain JSON, read by battleFromLoadout
// (battle/setup.ts). The debug panel and scenario presets build one directly.

/** One germ the player was exposed to by an activity this week. */
export interface Exposure {
  readonly kind: GermKindId;
  /** Starting size before the loadout's `load` bonus. */
  readonly size: number;
  /** Where it enters; omitted = the first free tile of PARAMS.setup.doors. */
  readonly at?: Coord;
}

/** Something left from an earlier battle that starts this one on the board. */
export interface CarriedReservoir {
  readonly kind: GermKindId;
  readonly size: number;
  /** Starts as a hidden germ unless a doctor visit reveals it. */
  readonly hidden: boolean;
  /** Omitted = the first free tile of PARAMS.setup.reservoirTiles. */
  readonly at?: Coord;
}

export interface Loadout {
  readonly schema: 1;
  /** Label carried into BattleState.scenario. */
  readonly scenario: string;
  /** Omitted = "full". Sets the battle's PARAMS.battle settings. */
  readonly kind?: BattleKind;
  readonly seed: number;
  /** 0..1 adherence over the last days; sets the glow and the charges. */
  readonly medLevel: number;
  readonly exposures: readonly Exposure[];
  /** Later groups (see Arrival); omitted = none, so the battle is just its exposures. */
  readonly arrivals?: readonly Arrival[];
  /**
   * Doses missed in the med window before the battle (loadoutFromLife sets it). They grow the
   * exposures and arrivals by the kind's `missedDoseGrowth` (PARAMS.battle). Capped at
   * PARAMS.maxGermSize; reservoirs are not affected. 0 = as listed.
   */
  readonly load: number;
  /** At most PARAMS.setup.maxReservoirs are used, in list order. */
  readonly reservoirs: readonly CarriedReservoir[];
  /** Reveals every hidden germ and adds PARAMS.meds.doctorStrongCharges strong charges. */
  readonly doctorVisit: boolean;
  /** Game-only life-phase resource. The battle does not read it; the outcome adds to it. */
  readonly energy: number;
  /** Per-disease residual oxidase activity; omitted = PARAMS.residualKillChance. */
  readonly residualKillChance?: number;
  /**
   * Turns before the battle ends on the clock; omitted = the kind's own (PARAMS.battle). Can
   * only shorten it: a tutorial fight ends earlier than a full battle.
   */
  readonly maxTurns?: number;
  /**
   * Keeps placement and varied germ placement off: the swarms start on
   * PARAMS.setup.swarmStarts and the germs on their own tiles. The duel board, the rule tests'
   * fixture, sets it. Omitted = the settings decide.
   */
  readonly fixedStarts?: true;
  /**
   * The tiles were placed by hand (a named scenario's board), so each tile it sets stays where it
   * is under varied germ placement, which draws only the tiles left unset. Omitted = the tiles
   * are only the fixed placement's (a campaign week's activity tiles, a patrol's draw), and varied
   * placement draws them all again.
   */
  readonly handPlaced?: true;
  /**
   * The carried rules are off (CARRIED_OFF, #112): no carried germ breaks out and the body never
   * walls off. Arc 1's fights set it, so the tutorial plays as designed. Omitted = the settings decide.
   */
  readonly carriedOff?: true;
}

/** The battle's seed: fixed by the life seed and week, whatever was played. */
export function battleSeed(life: LifeState): number {
  return (
    (Math.imul(life.seed ^ PARAMS.life.battleSeedSalt, 0x85ebca6b) +
      life.week) >>>
    0
  );
}

/**
 * A patrol's threats (ThreatSource "patrol"): count and distinct tiles drawn from `rng` (the
 * week-end life rng in a campaign, the seed in the named scenario).
 */
export function patrolThreats(rng: RngState, t: PatrolThreats): Exposure[] {
  let r = rngInt(rng, t.max - t.min + 1);
  const count = t.min + r.value;
  const tiles: Coord[] = [...t.tiles];
  const out: Exposure[] = [];
  for (let i = 0; i < count; i++) {
    r = rngInt(r.rng, tiles.length);
    const [at] = tiles.splice(r.value, 1);
    out.push({ kind: t.kind, size: t.size, at });
  }
  return out;
}

/**
 * The week's exposures, each on the first tile of its activity's `at` list not yet taken, else
 * the first door of PARAMS.setup.doors no activity tile took.
 */
function weekThreats(life: LifeState): Exposure[] {
  const taken: Coord[] = [];
  const exposures = life.exposures.map((e): Exposure => {
    const at = activityDef(e.activity).exposure.at.find(
      (c) => !taken.some((t) => sameCoord(t, c)),
    );
    if (at) taken.push(at);
    return at
      ? { kind: e.kind, size: e.size, at }
      : { kind: e.kind, size: e.size };
  });
  const fallback = PARAMS.setup.doors.filter(
    (c) => !taken.some((t) => sameCoord(t, c)),
  );
  return exposures.map((e) =>
    e.at ? e : { ...e, at: fallback.shift() as Coord },
  );
}

/**
 * Splits a battle's threats by its WaveSettings: the first `onBoard` start on the board and the
 * rest arrive `delay` turns in at their own tile. The first `secondGroups` on the board each also
 * send a second group `delay` turns in, `sizeDrop` smaller (at least 1), each at the first door of
 * PARAMS.setup.doors no earlier arrival uses, preferring doors no threat starts on. A second
 * group with no door left is dropped. Arrivals list the held-back threats first.
 */
export function battleWaves(
  threats: readonly Exposure[],
  w: WaveSettings,
): Pick<Loadout, "exposures" | "arrivals"> {
  const onBoard = w.onBoard === "all" ? threats.length : w.onBoard;
  const exposures = threats.slice(0, onBoard);
  const turn = 1 + w.delay;
  const heldBack = threats.slice(onBoard).map((e): Arrival => ({
    turn,
    kind: e.kind,
    size: e.size,
    door: e.at as Coord,
  }));
  const starts: Coord[] = exposures.flatMap((e) => (e.at ? [e.at] : []));
  const used: Coord[] = heldBack.map((a) => a.door);
  const free = (d: Coord, list: readonly Coord[]) =>
    !list.some((u) => sameCoord(u, d));
  const second = exposures.slice(0, w.secondGroups).flatMap((e): Arrival[] => {
    const door =
      PARAMS.setup.doors.find((d) => free(d, used) && free(d, starts)) ??
      PARAMS.setup.doors.find((d) => free(d, used));
    if (!door) return [];
    used.push(door);
    return [
      { turn, kind: e.kind, size: Math.max(1, e.size - w.sizeDrop), door },
    ];
  });
  return { exposures, arrivals: [...heldBack, ...second] };
}

/**
 * Builds the battle's loadout from the life phase as it stands (normally once the week is over),
 * for the kind due (a skirmish only once the week is over) and by that kind's PARAMS.battle
 * settings: its threats split into waves, the week-end med level, the carried reservoirs (active
 * ones start visible) and the doctor flag where the settings let them on the board, and the
 * energy left. `load` is the doses missed in the med window.
 */
export function loadoutFromLife(life: LifeState): Loadout {
  const kind: BattleKind =
    weekOver(life) && battleKindOf(life) === "skirmish" ? "skirmish" : "full";
  const settings = battleSettings(kind);
  const threats =
    settings.threats.from === "patrol"
      ? patrolThreats(life.rng, settings.threats)
      : weekThreats(life);
  return {
    schema: 1,
    scenario:
      kind === "full"
        ? `life-week-${life.week}`
        : `life-week-${life.week}-${kind}`,
    kind,
    seed: battleSeed(life),
    medLevel: life.medLevel,
    ...battleWaves(threats, settings.waves),
    load: missedDosesOf(life.doses),
    // An active reservoir is an active infection now, so it starts visible.
    reservoirs: settings.reservoirs
      ? life.reservoirs.map((r) => {
          const c: CarriedReservoir = {
            kind: r.kind,
            size: r.size,
            hidden: r.hidden && !r.active,
          };
          return r.at ? { ...c, at: r.at } : c;
        })
      : [],
    doctorVisit: settings.doctorVisit && life.flags.doctorVisit,
    energy: life.energy,
  };
}

export interface BattleDue {
  /** Full with any reason, else a skirmish. Mid-week, as it stands so far. */
  readonly battleKind: BattleKind;
  /** Why it is a full battle; empty for a skirmish. */
  readonly reasons: readonly BattleReason[];
}

export function battleDue(life: LifeState): BattleDue {
  return {
    battleKind: battleKindOf(life),
    reasons: battleDueReasons(life),
  };
}
