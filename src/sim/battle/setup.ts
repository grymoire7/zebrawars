import { createBoard, isAdjacent, sameCoord } from "../board";
import type { Loadout } from "../life/loadout";
import { battleSettings, CARRIED_OFF, PARAMS, turnLimit } from "../params";
import { rngFromSeed } from "../rng";
import type {
  Arrival,
  BattleSettings,
  BattleState,
  Coord,
  MedCharges,
  MedState,
  MissedDoseGrowth,
  Germ,
  Swarm,
  SwarmId,
} from "../types";
import { validateBattle } from "../validate";
import {
  doorTiles,
  swarmEntries,
  variedDraws,
  variedStartTiles,
} from "./germStarts";
import { initBattle } from "./intents";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** The id of the swarm at `index` in swarm order: s1, s2, s3. */
export const swarmIdAt = (index: number): SwarmId => `s${index + 1}`;

/** The swarm at `index` in swarm order as it enters a battle on `at`: free and unloaded. */
export const freshSwarm = (index: number, at: Coord): Swarm => ({
  id: swarmIdAt(index),
  at,
  load: [],
  busyTurns: 0,
});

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
 * The settings a loadout's battle is built with: its kind's (PARAMS.battle), with placement and
 * varied germ placement off when it keeps fixed starts, and the carried rules off when it asks.
 */
function loadoutSettings(loadout: Loadout): BattleSettings {
  return {
    ...battleSettings(loadout.kind ?? "full"),
    ...(loadout.fixedStarts
      ? { vessels: null, germPlacement: { mode: "fixed" } as const }
      : {}),
    ...(loadout.carriedOff ? { carried: CARRIED_OFF } : {}),
  };
}

/**
 * Builds the opening BattleState, first telegraph included, carrying `settings`: the loadout's
 * (loadoutSettings) unless a test passes others to try one setting alone. Swarms start on PARAMS.setup.swarmStarts (always all of them:
 * neutrophil count is not a lever), or, with placement on, the battle opens in its placement stage
 * with no swarm on the board (placeSwarms puts them on vessels); germs never start on a vessel.
 * Germ ids run p1.. over exposures, then reservoirs. Exposures and arrivals grow by the missed
 * doses (`load`) by the settings' `missedDoseGrowth`, each arrival recording its own `bonus`
 * (under `everyGerm` the battle also carries the count on `missedDoses`); the first
 * `maxReservoirs` reservoirs become tokens, hidden unless the doctor visit reveals them.
 *
 * Fixed germ placement: tiles left unset take the first free tile of their list, skipping tiles
 * next to a swarm; a token placed next to a swarm anyway starts visible, so no swarm ever starts
 * a turn next to a hidden germ (applyMoves relies on it). Arrivals keep their doors.
 *
 * Varied germ placement (#87): every exposure and reservoir lands on a tile drawn at random at
 * least `minVesselDistance` steps from every swarm entry (germStarts.ts), and every group comes
 * in at a door drawn from every edge (doorTiles), never one a germ starts on or another group due
 * the same turn takes. The loadout's own tiles are only the fixed placement's (a campaign week's
 * activity tiles, a patrol's draw), so they are drawn again, unless the loadout is hand-placed:
 * then each tile it sets stays, wherever it is, and the draws avoid them. The draws use their own stream, so the battle's rolls
 * are the same as with the setting off.
 *
 * Throws if a placement fails or the result is not a valid battle.
 */
export function battleFromLoadout(
  loadout: Loadout,
  settings: BattleSettings = loadoutSettings(loadout),
): BattleState {
  const kind = loadout.kind ?? "full";
  const starts = PARAMS.setup.swarmStarts.slice(0, PARAMS.swarmCount);
  // With placement on, the swarms wait off the board until placeSwarms puts them on vessels.
  const swarms: Swarm[] = settings.vessels
    ? []
    : starts.map((at, i) => freshSwarm(i, at));
  const varied =
    settings.germPlacement.mode === "varied" ? settings.germPlacement : null;
  const reservoirs = loadout.reservoirs.slice(0, PARAMS.setup.maxReservoirs);
  // A hand-placed loadout's tiles win over varied placement; the rest are drawn.
  const handPlaced = (at: Coord | undefined) =>
    loadout.handPlaced ? at : undefined;
  // Varied tiles keep their distance from where the swarms enter, and stay off the hand-placed
  // tiles, so only those are taken.
  const taken: Coord[] = varied
    ? [
        ...swarmEntries(settings),
        ...[...loadout.exposures, ...reservoirs].flatMap((g) => {
          const at = handPlaced(g.at);
          return at ? [at] : [];
        }),
      ]
    : [...starts, ...(settings.vessels ?? [])];
  const nearStart = (c: Coord) => starts.some((s) => isAdjacent(s, c));
  const nearSwarm = (c: Coord) => swarms.some((s) => isAdjacent(s.at, c));
  const draw = variedDraws(loadout.seed);
  const place = (at: Coord | undefined, list: readonly Coord[]): Coord => {
    const c = varied
      ? (handPlaced(at) ??
        draw(variedStartTiles(settings, varied.minVesselDistance, taken)))
      : (at ??
        list.find((t) => !taken.some((u) => sameCoord(u, t)) && !nearStart(t)));
    if (!c) throw new Error("no free tile left for a germ");
    taken.push(c);
    return c;
  };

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
  for (const r of reservoirs) {
    const at = place(r.at, PARAMS.setup.reservoirTiles);
    add({
      kind: r.kind,
      size: Math.min(PARAMS.maxGermSize, r.size),
      at,
      hidden: r.hidden && !loadout.doctorVisit && !nearSwarm(at),
    });
  }
  // Varied: every group comes in at a door drawn from every edge, clear of the germs on the board
  // and of the groups due the same turn. A hand-placed loadout keeps its doors.
  const landing =
    varied && !loadout.handPlaced
      ? arrivals.reduce<Arrival[]>((done, a) => {
          const door = draw(
            doorTiles(settings).filter(
              (d) =>
                !germs.some((p) => sameCoord(p.at, d)) &&
                !done.some((b) => b.turn === a.turn && sameCoord(b.door, d)),
            ),
          );
          if (!door) throw new Error("no free door left for a group");
          return [...done, { ...a, door }];
        }, [])
      : arrivals;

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
    arrivals: landing,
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
    ...(settings.vessels ? { placing: true as const } : {}),
  };
  const problems = validateBattle(battle);
  if (problems.length > 0) {
    throw new Error(`invalid loadout: ${problems.join("; ")}`);
  }
  return initBattle(battle);
}
