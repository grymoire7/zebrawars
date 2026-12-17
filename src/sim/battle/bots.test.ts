import { describe, expect, it } from "vitest";
import { firstBoardLoadout } from "../scenarios";
import { rngFromSeed } from "../rng";
import type { Loadout } from "../life/loadout";
import type { BattleOutcome, BattleState, Coord } from "../types";
import {
  BOTS,
  type Bot,
  CHARGE_BOTS,
  nearestPlacement,
  planFromBots,
  playBattle,
  type TurnPlanner,
} from "./bots";
import { placementProblems } from "./placement";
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

describe("placing the swarms (#94)", () => {
  const at = (x: number, y: number): Coord => ({ x, y });
  // The dice vessels (1,1 5,1 3,3 1,5 5,5), with germs hand-placed off them.
  function placing(germs: Loadout["exposures"], over: Partial<Loadout> = {}) {
    return battleFromLoadout({
      schema: 1,
      scenario: "placement",
      seed: 3,
      medLevel: 0,
      exposures: germs,
      load: 0,
      reservoirs: [],
      doctorVisit: false,
      energy: 0,
      residualKillChance: 0,
      newRules: true,
      handPlaced: true,
      ...over,
    });
  }

  it("takes the vessels nearest the germs", () => {
    // Steps to the nearest germ: 5,1 / 1,5 / 5,5 are 2 away; 1,1 and 3,3 are 4.
    const b = placing([
      { kind: "strep", size: 1, at: at(4, 0) },
      { kind: "strep", size: 1, at: at(0, 4) },
      { kind: "strep", size: 1, at: at(6, 6) },
    ]);
    expect(nearestPlacement(b)).toEqual([at(5, 1), at(1, 5), at(5, 5)]);
  });

  it("skips a vessel a germ stands on", () => {
    // 5,5 is 2 steps from the strep at 6,6; 5,1, 3,3 and 1,5 tie at 4 and go in vessel order.
    const b = placing([
      { kind: "strep", size: 1, at: at(1, 1) },
      { kind: "strep", size: 1, at: at(6, 6) },
    ]);
    expect(nearestPlacement(b)).toEqual([at(5, 5), at(5, 1), at(3, 3)]);
  });

  it("is never fooled by a hidden germ", () => {
    // A hidden strep beside 1,5 pulls nothing: only the visible one at 6,6 counts, so 5,5 (2
    // steps) leads and 5,1, 3,3 and 1,5 tie at 6, in vessel order.
    const b = placing([{ kind: "strep", size: 1, at: at(6, 6) }], {
      reservoirs: [{ kind: "strep", size: 1, hidden: true, at: at(0, 5) }],
    });
    expect(nearestPlacement(b)).toEqual([at(5, 5), at(5, 1), at(3, 3)]);
  });

  it.each(Object.keys(BOTS))(
    "%s places the swarms and plays a battle with #87's rules to its end",
    (name) => {
      for (const seed of SEEDS) {
        const start = battleFromLoadout({
          ...firstBoardLoadout(seed),
          newRules: true,
        });
        expect(start.placing).toBe(true);
        expect(placementProblems(start, nearestPlacement(start))).toEqual([]);
        const { outcome } = playBattle(
          BOTS[name],
          start,
          seed,
          CHARGE_BOTS.eager,
        );
        expect(outcome.turnsPlayed, `seed ${seed}`).toBeGreaterThan(0);
      }
    },
  );
});

describe("the careful player and big germs (#94)", () => {
  const at = (x: number, y: number): Coord => ({ x, y });
  const MOLD = {
    id: "p1",
    kind: "aspergillus" as const,
    size: 3,
    at: at(3, 2),
    hidden: false,
  };
  // Big germs on, move range 3. s1 stands below a big sealed mold at 3,2; no telegraph, so only
  // the engulfs matter.
  function nextToBigMold(
    s2: Coord,
    { s1Load = 0, strep = null as Coord | null } = {},
  ): BattleState {
    const base = battleFromLoadout(firstBoardLoadout(1));
    return {
      ...base,
      settings: { ...base.settings, bigGermSize: 3, fightHeat: 1 },
      swarms: [
        {
          id: "s1",
          at: at(3, 3),
          load: Array.from({ length: s1Load }, () => ({
            kind: "strep" as const,
            size: 1,
          })),
          busyTurns: 0,
        },
        { id: "s2", at: s2, load: [], busyTurns: 0 },
      ],
      germs: [
        MOLD,
        ...(strep
          ? [
              {
                id: "p2",
                kind: "strep" as const,
                size: 1,
                at: strep,
                hidden: false,
              },
            ]
          : []),
      ],
      arrivals: [],
      intents: [],
    };
  }
  const careful = (battle: BattleState) =>
    planFromBots(BOTS.careful, CHARGE_BOTS.eager).planTurn(battle, {
      state: rngFromSeed(1),
    }).orders;
  const engulfsOn = (battle: BattleState, germId: string) =>
    careful(battle)
      .filter((o) => o.type === "engulf" && o.germId === germId)
      .map((o) => o.swarmId);

  it("pairs on a big germ when a second free swarm can reach it this turn", () => {
    // s2 at 5,4 is 3 steps from 4,2, beside the mold; the small strep at 6,5 is out of s1's reach,
    // so s2 could take it instead. It joins the pair.
    const battle = nextToBigMold(at(5, 4), { strep: at(6, 5) });
    expect(engulfsOn(battle, "p1")).toEqual(["s1", "s2"]);
  });

  it("never turns a loaded swarm's bite on a big sealed germ into a pair", () => {
    // s1 carries a strep, so it takes no sealed germ whole: it bites. s2 could reach the mold
    // (as in the pair above) but does not join, which would load the mold into s1.
    const battle = nextToBigMold(at(5, 4), { s1Load: 1 });
    expect(engulfsOn(battle, "p1")).toEqual(["s1"]);
  });

  it("bites a big germ when no second free swarm can reach it", () => {
    // s2 at 0,6 is 6 steps from the mold's nearest side; s1 carries a strep but has a free load
    // slot.
    const battle = nextToBigMold(at(0, 6), { s1Load: 1 });
    expect(engulfsOn(battle, "p1")).toEqual(["s1"]);
  });
});
