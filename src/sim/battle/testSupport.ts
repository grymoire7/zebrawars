// Test-only helpers. Production code must never import this file.
import { CARRIED_OFF } from "../params";
import { firstBoardLoadout, loadScenario } from "../scenarios";
import type { BattleSettings, BattleState, Placement } from "../types";
import { nearestPlacement } from "./bots";
import { placeSwarms } from "./placement";
import { battleFromLoadout } from "./setup";

/**
 * #87's rules off, as every battle played before #98: no placement stage, germs on their own
 * tiles, move range 3, no big germs, no fight heat. Rule tests on the duel board lay these over a
 * kind's settings (battleSettings): its germs sit four rows from its swarms, laid out for range 3,
 * and tests of the plain engulf rule want no bites. Tests of #87's rules turn theirs back on.
 */
export const RULES_87_OFF = {
  vessels: null,
  germPlacement: { mode: "fixed" },
  moveRange: 3,
  bigGermSize: null,
  fightHeat: 0,
} as const satisfies Partial<BattleSettings>;

/**
 * #112's rules off, as before it: the player orders wall-offs and the body never walls off on its
 * own. Rule tests lay these over a kind's settings with RULES_87_OFF (rules87Off).
 */
export const RULES_112_OFF = {
  carried: CARRIED_OFF,
  wallOffOrder: true,
} as const satisfies Partial<BattleSettings>;

/**
 * A placement for the Arc 1 tutorial board: s1 on the vessel by the strep, s2 in the middle and
 * s3 on the far corner, out of reach of every germ.
 */
export const TUTORIAL_PLACEMENT: Placement = [
  { x: 5, y: 1 },
  { x: 3, y: 3 },
  { x: 1, y: 5 },
];

/**
 * The battle with #87's rules off (RULES_87_OFF), and #112's (RULES_112_OFF), which came after.
 * Build it with fixed starts.
 */
export const rules87Off = (battle: BattleState): BattleState => ({
  ...battle,
  settings: { ...battle.settings, ...RULES_87_OFF, ...RULES_112_OFF },
});

/**
 * The duel board as rule tests use it: fixed starts (s1 1,6  s2 3,6  s3 5,6), p1 strep at 1,2,
 * p2 aspergillus at 5,2, #87's rules off.
 */
export const duelBoard = (seed = 1): BattleState =>
  rules87Off(loadScenario("duel", seed) as BattleState);

/**
 * first-board as fixture tests use it: swarms on fixed starts (1,6  3,6  5,6), its germs on their
 * playtested tiles, #87's rules off.
 */
export const firstBoardFixed = (seed = 1, medLevel = 1): BattleState =>
  rules87Off(
    battleFromLoadout({
      ...firstBoardLoadout(seed, medLevel),
      fixedStarts: true,
    }),
  );

/**
 * A battle past its placement stage: the swarms on the vessels nearest the germs, as the bots
 * place them. Tests that play turns on a placed board (first-board, a campaign week) start here.
 */
export const placed = (battle: BattleState): BattleState =>
  battle.placing ? placeSwarms(battle, nearestPlacement(battle)).state : battle;
