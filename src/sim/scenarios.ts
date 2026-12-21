import { battleFromLoadout } from "./battle/setup";
import { battleWaves, patrolThreats, type Loadout } from "./life/loadout";
import { PARAMS } from "./params";
import { rngFromSeed } from "./rng";
import type { BattleState } from "./types";

/**
 * First board, as a loadout: full meds, no reservoirs. Swarms arrive along the near edge. p1
 * (leaky) is one move-and-engulf from s1, an early easy kill. The sealed mold p2 starts at spore
 * size, so turn 1 can already telegraph a spore and s3 must choose: engulf it now (cancels the
 * spore, loads and slows s3, and starts the carried kill rolls), spend the antifungal charge on
 * it, or kill p4, the strep next to it, and deal with a spore. p3 is a big strep two turns away
 * that fans out if left. Tuned with the bots in battle/balance.test.ts.
 */
export function firstBoardLoadout(seed: number, medLevel = 1): Loadout {
  return {
    schema: 1,
    scenario: "first-board",
    handPlaced: true,
    seed,
    medLevel,
    exposures: [
      { kind: "strep", size: 2, at: { x: 1, y: 2 } },
      { kind: "aspergillus", size: 3, at: { x: 5, y: 2 } },
      { kind: "strep", size: 3, at: { x: 3, y: 0 } },
      { kind: "strep", size: 2, at: { x: 6, y: 4 } },
    ],
    load: 0,
    reservoirs: [],
    doctorVisit: false,
    energy: 0,
  };
}

/**
 * The T1-T6 board: one leaky and one sealed germ, the mold below spore size. Small enough to
 * teach engulf and load in a turn or two; rule tests use it as their fixture, so its swarms start
 * on fixed tiles (s1 1,6  s2 3,6  s3 5,6) with no placement stage.
 */
export function duelLoadout(seed: number, medLevel = 1): Loadout {
  const b = firstBoardLoadout(seed, medLevel);
  return {
    ...b,
    fixedStarts: true,
    scenario: "duel",
    exposures: [b.exposures[0], { ...b.exposures[1], size: 2 }],
  };
}

/**
 * What a risky week's lake and yard bring when both land: a strep (killable), a staph (a sealed
 * bacterium: round, but engulfing only contains it) and a mold, all inside a charge's size limit.
 */
export function lakeWeekLoadout(seed: number, medLevel = 1): Loadout {
  return {
    ...firstBoardLoadout(seed, medLevel),
    scenario: "lake-week",
    exposures: [
      { kind: "strep", size: 2, at: { x: 1, y: 2 } },
      { kind: "staph", size: 2, at: { x: 3, y: 0 } },
      { kind: "aspergillus", size: 2, at: { x: 5, y: 2 } },
    ],
  };
}

/**
 * A patrol skirmish, its threats drawn from the seed as a campaign draws them from the week. Not
 * hand-placed: varied germ placement draws its tiles again, as in a campaign.
 */
export function skirmishLoadout(seed: number, medLevel = 1): Loadout {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { handPlaced, ...board } = firstBoardLoadout(seed, medLevel);
  return {
    ...board,
    scenario: "skirmish",
    kind: "skirmish",
    ...battleWaves(
      patrolThreats(rngFromSeed(seed), PARAMS.battle.skirmish.threats),
      PARAMS.battle.skirmish.waves,
    ),
  };
}

/**
 * What week 2's trip brings when it lands, plus a woodworking mold: a Burkholderia (a sealed
 * bacterium), a staph and an Aspergillus, for seeing the new germ in a fight without playing the
 * week (`?mode=battle&scenario=trip-week`).
 */
export function tripWeekLoadout(seed: number, medLevel = 1): Loadout {
  return {
    ...firstBoardLoadout(seed, medLevel),
    scenario: "trip-week",
    exposures: [
      { kind: "burkholderia", size: 2, at: { x: 1, y: 2 } },
      { kind: "burkholderia", size: 2, at: { x: 3, y: 0 } },
      { kind: "aspergillus", size: 2, at: { x: 5, y: 2 } },
    ],
  };
}

/**
 * The tutorial's one seed, shared by both parts so the dice line up: on turn 1 the mold grows
 * with no medication (part A) and stalls with it (part B), and in A it telegraphs a spore on turn
 * 2. Pinned by tutorial.test.ts.
 */
export const TUTORIAL_SEED = 54;

/**
 * Arc 1, part A, "before the diagnosis": no medication, no charges, three turns. A swarm placed
 * on the vessel at (5,1) can engulf the strep on turn 1 (an easy kill), the mold (p1, size 2)
 * next to it grows to a big germ and spores, and a second mold arrives at (0,3), across the
 * board, as the clock runs out. The mold sits by the strep so it heats the tissue even for a
 * careful player (#99): careful play ends A at about 15, a do-nothing player at 12.
 * Residual kill chance is 0 here (the loadout wins over the variant's), so no mold can ever be
 * finished: p1 is always on the board, inside a swarm or walled off at the end, whatever is
 * played. Three turns, not four: two germs on the board drain 10 or
 * more tissue over four turns even if left alone, and three keeps a do-nothing player at 12 or
 * more (tutorial.test.ts).
 */
export function tutorialALoadout(seed: number): Loadout {
  return {
    ...tutorialBoard(seed),
    scenario: "tutorial-a",
    medLevel: 0,
    residualKillChance: 0,
    maxTurns: 3,
  };
}

/**
 * The board both tutorial parts share: same germs, same arrival, same seed. Every other rule is
 * regular play's, placement included (#99), except the carried rules (#112), which Arc 1 leaves
 * off. The germs and the door are hand-placed, but follow
 * varied placement's rule: at least two steps from every vessel.
 */
function tutorialBoard(seed: number): Loadout {
  return {
    handPlaced: true,
    carriedOff: true,
    schema: 1,
    scenario: "tutorial",
    seed,
    medLevel: 1,
    exposures: [
      { kind: "aspergillus", size: 2, at: { x: 6, y: 2 } },
      { kind: "strep", size: 1, at: { x: 6, y: 0 } },
    ],
    arrivals: [{ turn: 3, kind: "aspergillus", size: 2, door: { x: 0, y: 3 } }],
    load: 0,
    reservoirs: [],
    doctorVisit: false,
    energy: 0,
  };
}

/**
 * Arc 1, part B, "after the diagnosis": part A's board and seed at full medication (the glow, one
 * antibacterial and two antifungal charges), the normal six turns. The mold that grew in A stalls
 * on turn 1; an antifungal charge finishes it, and the second finishes the arrival.
 */
export function tutorialBLoadout(seed: number): Loadout {
  return { ...tutorialBoard(seed), scenario: "tutorial-b" };
}

/** Each named scenario's loadout, for the debug panel to start from. */
export const SCENARIO_LOADOUTS = {
  "first-board": firstBoardLoadout,
  duel: duelLoadout,
  "lake-week": lakeWeekLoadout,
  skirmish: skirmishLoadout,
  "trip-week": tripWeekLoadout,
  "tutorial-a": tutorialALoadout,
  "tutorial-b": tutorialBLoadout,
} as const satisfies Record<
  string,
  (seed: number, medLevel?: number) => Loadout
>;

export type ScenarioName = keyof typeof SCENARIO_LOADOUTS;

/** Each named scenario's opening battle, first telegraph rolled. */
export const SCENARIOS = Object.fromEntries(
  Object.entries(SCENARIO_LOADOUTS).map(([name, loadout]) => [
    name,
    (seed: number) => battleFromLoadout(loadout(seed)),
  ]),
) as Record<ScenarioName, (seed: number) => BattleState>;

export const SCENARIO_NAMES = Object.keys(SCENARIOS) as ScenarioName[];

/** The seed a scenario starts from when the URL names none. */
export function defaultSeedFor(name: ScenarioName): number {
  return name === "tutorial-a" || name === "tutorial-b"
    ? TUTORIAL_SEED
    : PARAMS.defaultSeed;
}

export const DEFAULT_SCENARIO: ScenarioName = "first-board";

export function isScenarioName(name: string): name is ScenarioName {
  return Object.hasOwn(SCENARIO_LOADOUTS, name);
}

/**
 * Load by name (e.g. from a URL parameter), with the first telegraph already rolled.
 * Returns null for an unknown name.
 */
export function loadScenario(
  name: string,
  seed: number = PARAMS.defaultSeed,
): BattleState | null {
  return isScenarioName(name) ? SCENARIOS[name](seed) : null;
}
