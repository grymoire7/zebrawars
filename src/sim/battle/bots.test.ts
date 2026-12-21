import { describe, expect, it } from "vitest";
import { firstBoardLoadout } from "../scenarios";
import { rngFromSeed } from "../rng";
import type { Loadout } from "../life/loadout";
import type { BattleOutcome, BattleState, Coord, Swarm } from "../types";
import {
  BOTS,
  type Bot,
  CHARGE_BOTS,
  nearestPlacement,
  planFromBots,
  playBattle,
  type TurnPlanner,
} from "./bots";
import { battleSettings } from "../params";
import { placementProblems } from "./placement";
import { battleFromLoadout } from "./setup";
import { rules87Off, RULES_112_OFF, RULES_87_OFF } from "./testSupport";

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
                // Recorded before #87's rules, on fixed starts.
                rules87Off(
                  battleFromLoadout({
                    ...firstBoardLoadout(seed, level),
                    fixedStarts: true,
                  }),
                ),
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
    const base = rules87Off(battleFromLoadout(firstBoardLoadout(1)));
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
    const base = rules87Off(battleFromLoadout(firstBoardLoadout(1)));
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
    const base = rules87Off(battleFromLoadout(firstBoardLoadout(1)));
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

describe("the bots under placement (#95)", () => {
  const at = (x: number, y: number): Coord => ({ x, y });
  // A placed battle (#87's rules) or one with every #87 rule off (as before #98), with
  // hand-built swarms, germs and arrivals and no telegraph.
  const RULES_OFF = {
    ...battleSettings("full"),
    ...RULES_87_OFF,
    ...RULES_112_OFF,
  };
  function board(
    placement: boolean,
    swarms: BattleState["swarms"],
    germs: BattleState["germs"] = [],
    arrivals: BattleState["arrivals"] = [],
  ): BattleState {
    const base = battleFromLoadout(firstBoardLoadout(1));
    return {
      ...base,
      settings: placement ? battleSettings("full") : RULES_OFF,
      swarms,
      germs,
      arrivals,
      intents: [],
    };
  }
  const ordersOf = (bot: Bot, battle: BattleState) =>
    planFromBots(bot, CHARGE_BOTS.eager).planTurn(battle, {
      state: rngFromSeed(1),
    }).orders;
  const swarm = (id: string, c: Coord, over: Partial<Swarm> = {}): Swarm => ({
    id,
    at: c,
    load: [],
    busyTurns: 0,
    ...over,
  });
  const FULL_LOAD = [
    { kind: "aspergillus" as const, size: 2 },
    { kind: "aspergillus" as const, size: 2 },
  ];
  // Two swarms side by side in mid-board, nothing on the board, and a strep group due on turn 3
  // at a corner door (no mark yet): nothing to do, and the arrival keeps the fight open. Of the
  // tiles one step from 3,3, only 3,2 touches no tile around s2.
  const SIDE_BY_SIDE = [swarm("s1", at(3, 3)), swarm("s2", at(3, 4))];
  const LATER = [{ turn: 3, kind: "strep" as const, size: 1, door: at(0, 0) }];

  describe("the attack bot", () => {
    it("steps off a tile next to another swarm while it waits on an arrival", () => {
      expect(
        ordersOf(BOTS.engulfAll, board(true, SIDE_BY_SIDE, [], LATER)),
      ).toEqual([{ type: "move", swarmId: "s1", to: at(3, 2) }]);
    });

    it("waits where it stands with placement off, as before", () => {
      expect(
        ordersOf(BOTS.engulfAll, board(false, SIDE_BY_SIDE, [], LATER)),
      ).toEqual([]);
    });
  });

  describe("the thoughtful player: the heat rules", () => {
    it.each(["careful", "saveForCharge"])(
      "%s never walls off: a full swarm with nothing to do keeps moving instead",
      (name) => {
        const swarms = [swarm("s1", at(3, 3), { load: FULL_LOAD })];
        // The nearest tiles are one step away; 3,2 comes first in row order.
        expect(ordersOf(BOTS[name], board(true, swarms))).toEqual([
          { type: "move", swarmId: "s1", to: at(3, 2) },
        ]);
        // Placement off: it walls the load off, as before.
        expect(ordersOf(BOTS[name], board(false, swarms))).toEqual([
          { type: "wallOff", swarmId: "s1" },
        ]);
      },
    );

    it("bites a big germ with a full swarm, where it used to wall off", () => {
      const swarms = [swarm("s1", at(3, 3), { load: FULL_LOAD })];
      const mold = [
        {
          id: "p1",
          kind: "aspergillus" as const,
          size: 3,
          at: at(3, 2),
          hidden: false,
        },
      ];
      expect(ordersOf(BOTS.careful, board(true, swarms, mold))).toEqual([
        { type: "engulf", swarmId: "s1", germId: "p1", from: null },
      ]);
    });

    it("engulfs from a tile that touches no other swarm when the germ has one", () => {
      // s1 is busy at 2,3. s2 at 4,1 can reach the leaky strep at 3,3 from 3,2 or 4,3 (both 2
      // steps); 3,2 comes first but touches s1, so it takes 4,3.
      const swarms = [
        swarm("s1", at(2, 3), { busyTurns: 1 }),
        swarm("s2", at(4, 1)),
      ];
      const strep = [
        {
          id: "p1",
          kind: "strep" as const,
          size: 1,
          at: at(3, 3),
          hidden: false,
        },
      ];
      expect(ordersOf(BOTS.careful, board(true, swarms, strep))).toEqual([
        { type: "engulf", swarmId: "s2", germId: "p1", from: at(4, 3) },
      ]);
      // Placement off: the first approach tile, as before.
      expect(ordersOf(BOTS.careful, board(false, swarms, strep))).toEqual([
        { type: "engulf", swarmId: "s2", germId: "p1", from: at(3, 2) },
      ]);
    });

    it("steps off a tile next to another swarm when it has nothing to do", () => {
      expect(
        ordersOf(BOTS.careful, board(true, SIDE_BY_SIDE, [], LATER)),
      ).toEqual([{ type: "move", swarmId: "s1", to: at(3, 2) }]);
    });

    it("still blocks a group landing next to another swarm when no other landing tile is free", () => {
      // A strep group lands at 0,0 this turn, 2 steps from s2. The door touches busy s1 at 1,1,
      // but standing on it is the only way to block the group.
      const swarms = [
        swarm("s1", at(1, 1), { busyTurns: 1 }),
        swarm("s2", at(2, 0)),
      ];
      const now = [
        { turn: 1, kind: "strep" as const, size: 1, door: at(0, 0) },
      ];
      expect(ordersOf(BOTS.careful, board(true, swarms, [], now))).toEqual([
        { type: "move", swarmId: "s2", to: at(0, 0) },
      ]);
    });
  });

  describe("the thoughtful player: breakout marks (#112)", () => {
    const marked = (size: number) => [
      swarm("s1", at(3, 3), {
        load: [
          {
            kind: "aspergillus" as const,
            size,
            carriedTurns: 1,
            breakout: at(3, 2),
          },
        ],
      }),
    ];

    // Breakouts and the wall-off order are off by default (#112): turn both on.
    const withBreakouts = (b: BattleState): BattleState => ({
      ...b,
      settings: {
        ...b.settings,
        carried: { ...b.settings.carried, breakoutChance: 0.35 },
        wallOffOrder: true,
      },
    });

    it.each(["careful", "saveForCharge"])(
      "%s walls off a load marked to break out as a germ of size 2 or more",
      (name) => {
        expect(
          ordersOf(BOTS[name], withBreakouts(board(true, marked(2)))),
        ).toEqual([{ type: "wallOff", swarmId: "s1" }]);
      },
    );

    it("never orders a wall-off the settings refuse", () => {
      expect(ordersOf(BOTS.careful, board(true, marked(2)))).not.toContainEqual(
        { type: "wallOff", swarmId: "s1" },
      );
    });

    it("lets a size-1 germ break out rather than make a granuloma", () => {
      expect(
        ordersOf(BOTS.careful, withBreakouts(board(true, marked(1)))),
      ).not.toContainEqual({ type: "wallOff", swarmId: "s1" });
    });
  });

  describe("the thoughtful player: the door rule (an idle swarm walks toward the incoming mark)", () => {
    // s1 at 4,3 with nothing on the board; a strep group's door at 0,3, 4 steps away, out of
    // reach this turn (move range 2).
    const alone = [swarm("s1", at(4, 3))];
    const group = (turn: number) => [
      { turn, kind: "strep" as const, size: 1, door: at(0, 3) },
    ];

    it("walks toward a group whose mark is up (due this turn)", () => {
      expect(ordersOf(BOTS.careful, board(true, alone, [], group(1)))).toEqual([
        { type: "move", swarmId: "s1", to: at(2, 3) },
      ]);
    });

    it("holds for a group whose mark isn't up yet, as a player sees only the turn", () => {
      expect(ordersOf(BOTS.careful, board(true, alone, [], group(2)))).toEqual(
        [],
      );
    });

    it("holds with placement off, as before", () => {
      expect(ordersOf(BOTS.careful, board(false, alone, [], group(1)))).toEqual(
        [],
      );
    });
  });
});
