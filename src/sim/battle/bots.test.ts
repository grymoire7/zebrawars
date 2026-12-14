import { describe, expect, it } from "vitest";
import { firstBoardLoadout } from "../scenarios";
import type { BattleOutcome } from "../types";
import {
  BOTS,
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
    "every per-swarm bot played as a planner keeps its first-board outcomes at medication level %s",
    (level) => {
      const played = Object.fromEntries(
        Object.keys(BOTS).map((name) => [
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
