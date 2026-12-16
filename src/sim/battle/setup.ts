import { createBoard, isAdjacent, sameCoord } from "../board";
import type { Loadout } from "../life/loadout";
import { battleSettings, PARAMS, turnLimit } from "../params";
import { rngFromSeed } from "../rng";
import type {
  Arrival,
  BattleState,
  Coord,
  MedCharges,
  MedState,
  MissedDoseGrowth,
  Germ,
} from "../types";
import { validateBattle } from "../validate";
import { initBattle } from "./intents";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Charges for a med level (the first PARAMS.meds.chargeTiers tier it reaches), plus the doctor's. */
export function chargesFor(medLevel: number, doctorVisit = false): MedCharges {
  const level = clamp01(medLevel);
  const tier = PARAMS.meds.chargeTiers.find((t) => level >= t.minLevel);
  return {
    antibacterial: tier?.antibacterial ?? 0,
    antifungal: tier?.antifungal ?? 0,
    strong: doctorVisit ? PARAMS.meds.doctorStrongCharges : 0,
  };
}

export function medStateFor(medLevel: number, doctorVisit = false): MedState {
  const level = clamp01(medLevel);
  return { level, glow: level, charges: chargesFor(level, doctorVisit) };
}

/**
 * A grower for the germs of one battle, called arrivals first, then exposures: each call returns
 * the germ's size after the missed doses (`load`) and what they added, after the
 * PARAMS.maxGermSize cap. `everyGerm` adds `load` to each; `oneGermPerDose` adds 1 to the next
 * `load` germs that can still grow.
 */
function doseGrowth(
  rule: MissedDoseGrowth,
  load: number,
): (size: number) => { size: number; bonus: number } {
  let left = load;
  return (size) => {
    const want = rule === "everyGerm" ? load : Math.min(1, left);
    const grown = Math.min(PARAMS.maxGermSize, size + want);
    const bonus = Math.max(0, grown - size);
    if (rule === "oneGermPerDose") left -= bonus;
    return { size: grown, bonus };
  };
}

/**
 * Builds the opening BattleState, first telegraph included, carrying the kind's battle settings
 * (with #87's rules over them when the loadout asks for the new rules). Swarms start on
 * PARAMS.setup.swarmStarts (always all of them: neutrophil count is not a lever). Germ ids run
 * p1.. over exposures, then reservoirs. Exposures and arrivals grow by the missed doses (`load`)
 * by the kind's `missedDoseGrowth` (PARAMS.battle), each arrival recording its own `bonus` (under
 * `everyGerm` the battle also carries the count on `missedDoses`); the first `maxReservoirs`
 * reservoirs become tokens, hidden unless the doctor visit reveals them. Tiles left unset take
 * the first free tile of their list, skipping tiles next to a swarm; a token placed next to a
 * swarm anyway starts visible, so no swarm ever starts a turn next to a hidden germ (applyMoves
 * relies on it). Throws if a placement fails or the result is not a valid battle.
 */
export function battleFromLoadout(loadout: Loadout): BattleState {
  const swarms = PARAMS.setup.swarmStarts
    .slice(0, PARAMS.swarmCount)
    .map((at, i) => ({ id: `s${i + 1}`, at, load: [], busyTurns: 0 }));
  const taken: Coord[] = swarms.map((s) => s.at);
  const nearSwarm = (c: Coord) => swarms.some((s) => isAdjacent(s.at, c));
  const place = (at: Coord | undefined, list: readonly Coord[]): Coord => {
    const c =
      at ??
      list.find((t) => !taken.some((u) => sameCoord(u, t)) && !nearSwarm(t));
    if (!c) throw new Error("no free tile left for a germ");
    taken.push(c);
    return c;
  };

  const kind = loadout.kind ?? "full";
  const settings = battleSettings(kind, loadout.newRules);
  const load = Math.max(0, loadout.load);
  // Arrivals first, in turn order, then the exposures: the order `oneGermPerDose` grows them in.
  const incoming = [...(loadout.arrivals ?? [])].sort(
    (a, b) => a.turn - b.turn,
  );
  const grow = doseGrowth(settings.missedDoseGrowth, load);
  const arrivals: Arrival[] = incoming.map((a) => {
    const { size, bonus } = grow(a.size);
    return {
      turn: a.turn,
      kind: a.kind,
      size,
      door: a.door,
      ...(bonus > 0 ? { bonus } : {}),
    };
  });
  const germs: Germ[] = [];
  const add = (p: Omit<Germ, "id">) =>
    germs.push({ id: `p${germs.length + 1}`, ...p });
  for (const e of loadout.exposures) {
    add({
      kind: e.kind,
      size: grow(e.size).size,
      at: place(e.at, PARAMS.setup.doors),
      hidden: false,
    });
  }
  for (const r of loadout.reservoirs.slice(0, PARAMS.setup.maxReservoirs)) {
    const at = place(r.at, PARAMS.setup.reservoirTiles);
    add({
      kind: r.kind,
      size: Math.min(PARAMS.maxGermSize, r.size),
      at,
      hidden: r.hidden && !loadout.doctorVisit && !nearSwarm(at),
    });
  }

  const battle: BattleState = {
    scenario: loadout.scenario,
    kind,
    settings,
    turn: 1,
    maxTurns: loadout.maxTurns ?? turnLimit(settings),
    board: createBoard(PARAMS.boardWidth, PARAMS.boardHeight),
    swarms,
    germs,
    granulomas: [],
    arrivals,
    ...(settings.missedDoseGrowth === "everyGerm" && load > 0
      ? { missedDoses: load }
      : {}),
    intents: [],
    meds: medStateFor(loadout.medLevel, loadout.doctorVisit),
    tissueHealth: PARAMS.maxTissueHealth,
    residualKillChance: loadout.residualKillChance ?? PARAMS.residualKillChance,
    rng: {
      intents: rngFromSeed(loadout.seed),
      resolution: rngFromSeed(loadout.seed ^ 0x9e3779b9),
    },
    nextId: germs.length + 1,
  };
  const problems = validateBattle(battle);
  if (problems.length > 0) {
    throw new Error(`invalid loadout: ${problems.join("; ")}`);
  }
  return initBattle(battle);
}
