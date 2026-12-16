import { describe, expect, it } from "vitest";
import { firstBoardLoadout } from "../scenarios";
import { rngFromSeed } from "../rng";
import type { BattleOutcome, BattleState, Coord } from "../types";
import {
  BOTS,
  type Bot,
  CHARGE_BOTS,
  planFromBots,
  playBattle,
  type TurnPlanner,
} from "./bots";
import { battleFromLoadout } from "./setup";

const SEEDS = [1, 2, 3, 4, 5, 6];
const outcomeKey = (o: BattleOutcome) =>
  `${o.grade} ${o.tissue.health} ${o.turnsPlayed}`;

// Recorded from the per-swarm bots before the turn planner existed (eager charge bot, first
// board). Full battles are not meant to change with the skirmish work in #75.
const BEFORE_PLANNER: Record<number, Record<string, string>> = {
  1: {
    hold: "neededBackup 9 3, neededBackup 4 3, neededBackup 6 3, neededBackup 8 3, neededBackup 7 3, neededBackup 7 3",
    engulfAll:
      "cleared 17 3, neededBackup 7 6, cleared 19 3, cleared 17 3, neededBackup 7 6, cleared 18 3",
    sealedFirst:
      "cleared 17 3, neededBackup 9 5, cleared 17 3, cleared 17 3, neededBackup 9 5, cleared 17 3",
    leakyOnly:
      "neededBackup 10 4, neededBackup 8 4, neededBackup 10 4, cleared 12 4, neededBackup 9 4, neededBackup 6 5",
    wallAtOnce:
      "contained 16 3, contained 18 3, contained 18 3, contained 16 3, contained 18 3, contained 18 3",
    wallIdle:
      "cleared 17 3, contained 18 3, cleared 19 3, contained 16 3, contained 18 3, contained 18 3",
    wallWhenFull:
      "cleared 17 3, neededBackup 7 6, cleared 19 3, cleared 17 3, neededBackup 7 6, cleared 18 3",
    careful:
      "cleared 19 3, contained 18 4, cleared 19 3, cleared 19 3, contained 18 4, cleared 19 3",
    saveForCharge:
      "neededBackup 9 4, neededBackup 9 6, neededBackup 9 4, cleared 17 4, cleared 12 6, neededBackup 10 6",
    random:
      "neededBackup 7 4, neededBackup 9 3, neededBackup 1 3, neededBackup 5 4, neededBackup 7 3, neededBackup 7 3",
  },
  0.3: {
    hold: "neededBackup 0 3, neededBackup 0 3, neededBackup 0 3, neededBackup 0 3, neededBackup 3 3, neededBackup 2 3",
    engulfAll:
      "neededBackup 10 5, neededBackup 7 6, cleared 19 3, cleared 19 3, neededBackup 5 5, neededBackup 7 5",
    sealedFirst:
      "neededBackup 10 4, neededBackup 5 5, cleared 16 4, cleared 13 4, neededBackup 10 5, neededBackup 9 5",
    leakyOnly:
      "neededBackup 8 4, neededBackup 7 4, neededBackup 6 4, neededBackup 8 4, neededBackup 4 4, neededBackup 7 4",
    wallAtOnce:
      "contained 16 3, contained 18 3, contained 18 3, contained 18 3, contained 12 4, neededBackup 6 4",
    wallIdle:
      "contained 14 4, contained 15 4, contained 18 3, contained 18 3, contained 12 4, contained 11 4",
    wallWhenFull:
      "neededBackup 10 5, neededBackup 7 6, cleared 19 3, cleared 19 3, neededBackup 5 5, neededBackup 7 5",
    careful:
      "neededBackup 9 5, neededBackup 9 5, cleared 18 3, cleared 19 3, neededBackup 6 5, contained 11 4",
    saveForCharge:
      "neededBackup 9 5, neededBackup 9 5, cleared 18 3, cleared 19 3, neededBackup 6 5, contained 11 4",
    random:
      "neededBackup 3 3, neededBackup 1 3, neededBackup 9 2, neededBackup 6 3, neededBackup 7 3, neededBackup 5 3",
  },
};

describe("turn planners", () => {
  it.each([1, 0.3])(
    "every recorded per-swarm bot played as a planner keeps its first-board outcomes at medication level %s",
    (level) => {
      // Bots added after the planner (spacedAttack) have no recording from before it.
      const played = Object.fromEntries(
        Object.keys(BEFORE_PLANNER[level]).map((name) => [
          name,
          SEEDS.map((seed) =>
            outcomeKey(
              playBattle(
                planFromBots(BOTS[name], CHARGE_BOTS.eager),
                battleFromLoadout(firstBoardLoadout(seed, level)),
                seed,
              ).outcome,
            ),
          ).join(", "),
        ]),
      );
      expect(played).toEqual(BEFORE_PLANNER[level]);
    },
  );

  it("an illegal planned turn is an error, never quietly dropped", () => {
    const start = battleFromLoadout(firstBoardLoadout(1));
    const offBoard: TurnPlanner = {
      planTurn: (battle) => ({
        orders: [
          { type: "move", swarmId: battle.swarms[0].id, to: { x: -9, y: -9 } },
        ],
        charge: null,
      }),
    };
    expect(() => playBattle(offBoard, start, 1)).toThrow(/invalid orders/);
  });
});

describe("spacedAttack (spread out and attack)", () => {
  // Two swarms side by side on the start row and one strep far up the board, out of reach this
  // turn: both swarms walk toward it.
  function farStrep(): BattleState {
    const base = battleFromLoadout(firstBoardLoadout(1));
    return {
      ...base,
      swarms: [
        { id: "s1", at: { x: 1, y: 6 }, load: [], busyTurns: 0 },
        { id: "s2", at: { x: 2, y: 6 }, load: [], busyTurns: 0 },
      ],
      germs: [
        { id: "p1", kind: "strep", size: 1, at: { x: 1, y: 0 }, hidden: false },
      ],
      arrivals: [],
      intents: [],
    };
  }
  const touching = (a: Coord, b: Coord) =>
    Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
  const endOf = (bot: Bot, battle: BattleState) => {
    const { orders } = planFromBots(bot).planTurn(battle, {
      state: rngFromSeed(1),
    });
    const at = (id: string) => {
      const o = orders.find((q) => q.swarmId === id);
      if (o?.type === "move") return o.to;
      return battle.swarms.find((s) => s.id === id)?.at as Coord;
    };
    return { s1: at("s1"), s2: at("s2") };
  };

  it("keeps a walking swarm off the tiles around another swarm, where engulfAll crowds in", () => {
    const battle = farStrep();
    const crowd = endOf(BOTS.engulfAll, battle);
    expect(touching(crowd.s1, crowd.s2)).toBe(true);
    const spread = endOf(BOTS.spacedAttack, battle);
    expect(touching(spread.s1, spread.s2)).toBe(false);
    // Still walking toward the strep, not standing still.
    expect(spread.s2.y).toBeLessThan(6);
  });
});

describe("bots and bites", () => {
  // A full swarm (two germs carried) next to a big sealed mold, with big germs on: a bite loads
  // nothing, so the swarm needs no free load slot for it.
  function fullNextToBigMold(): BattleState {
    const base = battleFromLoadout(firstBoardLoadout(1));
    return {
      ...base,
      settings: { ...base.settings, bigGermSize: 3 },
      swarms: [
        {
          id: "s1",
          at: { x: 1, y: 6 },
          load: [
            { kind: "aspergillus", size: 2 },
            { kind: "aspergillus", size: 2 },
          ],
          busyTurns: 0,
        },
      ],
      germs: [
        {
          id: "p1",
          kind: "aspergillus",
          size: 3,
          at: { x: 1, y: 5 },
          hidden: false,
        },
      ],
      arrivals: [],
      intents: [],
    };
  }

  it("lets engulfAll bite a big sealed germ with a full swarm", () => {
    const { orders } = planFromBots(BOTS.engulfAll).planTurn(
      fullNextToBigMold(),
      { state: rngFromSeed(1) },
    );
    expect(orders).toEqual([
      { type: "engulf", swarmId: "s1", germId: "p1", from: null },
    ]);
  });
});
