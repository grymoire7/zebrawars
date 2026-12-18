import { describe, expect, it } from "vitest";
import {
  duelLoadout,
  firstBoardLoadout,
  lakeWeekLoadout,
  skirmishLoadout,
  tripWeekLoadout,
} from "../scenarios";
import type { Loadout } from "../life/loadout";
import { rngFromSeed } from "../rng";
import type { BattleGrade, BattleState } from "../types";
import { BOTS, nearestPlacement, playBattle } from "./bots";
import { placeSwarms } from "./placement";
import { lookahead } from "./lookahead";
import { battleStatus } from "./outcome";
import { resolveTurn } from "./resolve";
import { battleFromLoadout } from "./setup";
import { placed } from "./testSupport";

const SEEDS = [1, 2, 3, 4, 5, 6];

// Two reservoirs carried in as hidden germs.
const HIDDEN: Loadout["reservoirs"] = [
  { kind: "strep", size: 2, hidden: true },
  { kind: "aspergillus", size: 2, hidden: true },
];
const DOOR = { x: 6, y: 2 };

const OPENINGS: Record<string, (seed: number) => Loadout> = {
  firstBoard: (seed) => firstBoardLoadout(seed),
  firstBoardLowMeds: (seed) => firstBoardLoadout(seed, 0.3),
  duel: (seed) => duelLoadout(seed),
  lakeWeek: (seed) => lakeWeekLoadout(seed),
  tripWeek: (seed) => tripWeekLoadout(seed),
  skirmish: (seed) => skirmishLoadout(seed),
  withHidden: (seed) => ({ ...firstBoardLoadout(seed), reservoirs: HIDDEN }),
  // Later groups due at a door with a hidden germ on it.
  hiddenOnDoor: (seed) => ({
    ...firstBoardLoadout(seed),
    reservoirs: [{ kind: "strep", size: 1, hidden: true, at: DOOR }],
    arrivals: [
      { turn: 2, kind: "strep", size: 2, door: DOOR },
      { turn: 3, kind: "strep", size: 2, door: DOOR },
    ],
  }),
};

const RANK: Record<BattleGrade, number> = {
  neededBackup: 0,
  contained: 1,
  cleared: 2,
};

describe("the lookahead player", () => {
  it.each(Object.keys(OPENINGS))(
    "never does worse than doing nothing on %s",
    (name) => {
      for (const seed of SEEDS) {
        const start = battleFromLoadout(OPENINGS[name](seed));
        const held = playBattle(BOTS.hold, start, seed).outcome;
        const played = playBattle(lookahead, start, seed).outcome;
        expect(RANK[played.grade], `seed ${seed}`).toBeGreaterThanOrEqual(
          RANK[held.grade],
        );
        expect(played.tissue.health, `seed ${seed}`).toBeGreaterThanOrEqual(
          held.tissue.health,
        );
      }
    },
  );

  it("chooses the same orders whatever the hidden kill roll will be", () => {
    // Engulfing a sealed germ, or carrying one, rolls on the resolution stream. Replan every turn
    // of real battles against other resolution streams: the chosen turn must not move. A higher
    // kill chance makes the roll matter more often.
    let compared = 0;
    for (const name of Object.keys(OPENINGS)) {
      for (const seed of SEEDS) {
        let battle = {
          ...placed(battleFromLoadout(OPENINGS[name](seed))),
          residualKillChance: 0.5,
        };
        const rng = { state: rngFromSeed(seed) };
        while (!battleStatus(battle).over) {
          const turn = lookahead.planTurn(battle, rng);
          for (const other of [11, 12, 13]) {
            const reroll: BattleState = {
              ...battle,
              rng: { ...battle.rng, resolution: rngFromSeed(other) },
            };
            expect(
              lookahead.planTurn(reroll, rng),
              `${name} seed ${seed} turn ${battle.turn}`,
            ).toEqual(turn);
            compared++;
          }
          battle = resolveTurn(battle, turn.orders, turn.charge).state;
        }
      }
    }
    expect(compared).toBeGreaterThan(100);
  });

  it("chooses the same orders whether or not a hidden germ it has not found is there", () => {
    let compared = 0;
    for (const name of Object.keys(OPENINGS)) {
      for (const seed of SEEDS) {
        const opening = OPENINGS[name](seed);
        let battle = placed(
          battleFromLoadout({
            ...opening,
            reservoirs: opening.reservoirs.length ? opening.reservoirs : HIDDEN,
          }),
        );
        const rng = { state: rngFromSeed(seed) };
        while (!battleStatus(battle).over) {
          const turn = lookahead.planTurn(battle, rng);
          if (battle.germs.some((g) => g.hidden)) {
            const unseen: BattleState = {
              ...battle,
              germs: battle.germs.filter((g) => !g.hidden),
            };
            expect(
              lookahead.planTurn(unseen, rng),
              `${name} seed ${seed} turn ${battle.turn}`,
            ).toEqual(turn);
            compared++;
          }
          battle = resolveTurn(battle, turn.orders, turn.charge).state;
        }
      }
    }
    expect(compared).toBeGreaterThan(20);
  });
});

describe("the lookahead player's placement (#94)", () => {
  const at = (x: number, y: number) => ({ x, y });
  // #87's rules (dice vessels 1,1 5,1 3,3 1,5 5,5, move range 2, big germs from size 3). A big
  // strep at 3,1 is 2 steps from 1,1, 5,1 and 3,3; a small one at 6,6 is 2 steps from 5,5 only.
  const start = () =>
    battleFromLoadout({
      schema: 1,
      scenario: "placement",
      seed: 3,
      medLevel: 0,
      exposures: [
        { kind: "strep", size: 3, at: at(3, 1) },
        { kind: "strep", size: 1, at: at(6, 6) },
      ],
      load: 0,
      reservoirs: [],
      doctorVisit: false,
      energy: 0,
      residualKillChance: 0,
      handPlaced: true,
    });

  it("picks the placement whose first turn goes best: a pair on the big strep and a swarm for the small one", () => {
    const b = start();
    // Nearest-the-germs puts all three on the big strep (the four vessels 2 steps away tie, in
    // the settings' order) and leaves the small one.
    expect(nearestPlacement(b)).toEqual([at(1, 1), at(5, 1), at(3, 3)]);
    const placement = lookahead.place?.(b) ?? [];
    expect(placement).toHaveLength(3);
    expect(placement).toContainEqual(at(5, 5));
    // Turn 1 then takes both germs: the pair kills the big strep, the third swarm the small one.
    const placed = placeSwarms(b, placement).state;
    const after = resolveTurn(
      placed,
      lookahead.planTurn(placed, { state: rngFromSeed(1) }).orders,
    ).state;
    expect(after.germs).toEqual([]);
  });
});
