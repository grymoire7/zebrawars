import { describe, expect, it } from "vitest";
import { loadScenario } from "../scenarios";
import { battleSettings } from "../params";
import type { BattleKind, BattleState, Coord, Order } from "../types";
import { engulfPreview, engulfTargets, orderProblems } from "./orders";
import { telegraph } from "./intents";
import { inflammationPreview, resolveTurn } from "./resolve";
import { inflammationAt, type TileHeat } from "./inflammation";
import { validateBattle } from "../validate";

// Rule (#93): with big germs on (the battle settings' bigGermSize, 3), two or more swarms that
// engulf a big germ on the same turn make a pair fight. A leaky germ dies; a sealed one gets the
// kill roll and, if it survives, loads into the first swarm in swarm order. Each swarm beyond the
// first heats the germ's tile by fightHeat.
//
// Duel board, swarms moved next to the germs: p1 strep (leaky) at 1,2; p2 aspergillus (sealed) at
// 5,2. s2 stands at 4,2 (left of p2) and s3 at 5,3 (below it); s1 stays at 1,6. Intents are
// cleared so only the rule under test acts.

const at = (x: number, y: number): Coord => ({ x, y });

function board(
  sizes: { p1?: number; p2?: number } = {},
  { kind = "full" as BattleKind, big = true, fightHeat = 1 } = {},
): BattleState {
  const b = loadScenario("duel", 1) as BattleState;
  const settings = {
    ...battleSettings(kind),
    bigGermSize: big ? 3 : null,
    fightHeat,
  };
  const starts: Record<string, Coord> = { s2: at(4, 2), s3: at(5, 3) };
  return {
    ...b,
    kind,
    settings,
    maxTurns: settings.maxTurns,
    intents: [],
    residualKillChance: 0,
    meds: { ...b.meds, level: 0, glow: 0 },
    swarms: b.swarms.map((s) => ({ ...s, at: starts[s.id] ?? s.at })),
    germs: b.germs.map((p) => {
      const size = sizes[p.id as "p1" | "p2"];
      return size === undefined ? p : { ...p, size };
    }),
  };
}

const engulf = (
  swarmId: string,
  germId: string,
  from: Coord | null = null,
): Order => ({ type: "engulf", swarmId, germId, from });

// A full swarm carries two germs (PARAMS.loadCap), so it has no free load slot.
const FULL = [
  { kind: "aspergillus" as const, size: 2 },
  { kind: "aspergillus" as const, size: 2 },
];
const withFull = (battle: BattleState, id: string): BattleState => ({
  ...battle,
  swarms: battle.swarms.map((s) => (s.id === id ? { ...s, load: FULL } : s)),
});

/** Moves swarms to the given tiles. */
const standing = (
  battle: BattleState,
  tiles: Record<string, Coord>,
): BattleState => ({
  ...battle,
  swarms: battle.swarms.map((s) => ({ ...s, at: tiles[s.id] ?? s.at })),
});
// s2 above p1 (1,1) and s3 to its right (2,2), for a pair on the strep.
const ON_P1 = { s2: at(1, 1), s3: at(2, 2) };

describe("order checks for a pair", () => {
  it("allows two engulfs on a big germ", () => {
    expect(
      orderProblems(board({ p2: 3 }), [engulf("s2", "p2"), engulf("s3", "p2")]),
    ).toEqual([]);
  });

  it("refuses a second engulf on a small germ, as today", () => {
    expect(
      orderProblems(board({ p2: 2 }), [engulf("s2", "p2"), engulf("s3", "p2")]),
    ).toEqual(["Swarm 2 is already engulfing Aspergillus"]);
  });

  it("rejects a pair on a big sealed germ when its first swarm is full", () => {
    const battle = withFull(board({ p2: 3 }), "s2");
    expect(
      orderProblems(battle, [engulf("s2", "p2"), engulf("s3", "p2")]),
    ).toEqual(["Swarm 2 is full (2/2), so a pair can't load Aspergillus"]);
    // Listed the other way round, the order that makes the pair is still the one refused.
    expect(
      orderProblems(battle, [engulf("s3", "p2"), engulf("s2", "p2")]),
    ).toEqual(["Swarm 2 is full (2/2), so a pair can't load Aspergillus"]);
  });

  it("lets a full second swarm join a pair: only the first swarm loads", () => {
    const battle = withFull(board({ p2: 3 }), "s3");
    expect(
      orderProblems(battle, [engulf("s2", "p2"), engulf("s3", "p2")]),
    ).toEqual([]);
  });

  it("lets a full swarm lead a pair on a big leaky germ, which dies", () => {
    const battle = withFull(standing(board({ p1: 3 }), ON_P1), "s2");
    expect(
      orderProblems(battle, [engulf("s2", "p1"), engulf("s3", "p1")]),
    ).toEqual([]);
  });
});

describe("a pair fight", () => {
  it("kills a big leaky germ outright", () => {
    const battle = standing(board({ p1: 4 }), ON_P1);
    const { state, events } = resolveTurn(battle, [
      engulf("s2", "p1"),
      engulf("s3", "p1"),
    ]);
    expect(state.germs.map((p) => p.id)).toEqual(["p2"]);
    expect(events).toEqual([
      { type: "Paired", germId: "p1", at: at(1, 2), swarmIds: ["s2", "s3"] },
      { type: "Engulfed", swarmId: "s2", germId: "p1", wall: "leaky" },
      { type: "Killed", germId: "p1", at: at(1, 2), cause: "engulf" },
      ...events.slice(3),
    ]);
    expect(events.some((e) => e.type === "Bitten")).toBe(false);
    expect(state.swarms.map((s) => s.load)).toEqual([[], [], []]);
    expect(validateBattle(state)).toEqual([]);
  });

  it("gives a big sealed germ the kill roll, then loads it into the first swarm only", () => {
    const { state, events } = resolveTurn(board({ p2: 3 }), [
      engulf("s3", "p2"),
      engulf("s2", "p2"),
    ]);
    expect(state.germs.map((p) => p.id)).toEqual(["p1"]);
    const load = [{ kind: "aspergillus", size: 3 }];
    expect(events.slice(0, 4)).toEqual([
      { type: "Paired", germId: "p2", at: at(5, 2), swarmIds: ["s2", "s3"] },
      { type: "Engulfed", swarmId: "s2", germId: "p2", wall: "sealed" },
      { type: "ResidualKill", swarmId: "s2", chance: 0, success: false },
      { type: "Loaded", swarmId: "s2", load },
    ]);
    expect(state.swarms.map((s) => [s.id, s.load])).toEqual([
      ["s1", []],
      ["s2", load],
      ["s3", []],
    ]);
  });

  it("kills a big sealed germ when the kill roll succeeds, loading nothing", () => {
    const battle = { ...board({ p2: 3 }), residualKillChance: 1 };
    const { state, events } = resolveTurn(battle, [
      engulf("s2", "p2"),
      engulf("s3", "p2"),
    ]);
    expect(events).toContainEqual({
      type: "Killed",
      germId: "p2",
      at: at(5, 2),
      cause: "engulf",
    });
    expect(state.swarms.map((s) => s.load)).toEqual([[], [], []]);
  });

  it("falls back to a bite when the second swarm's move is cut short", () => {
    // s3 walks 5,5 -> 5,4 -> 5,3, but 5,4 is next to a hidden strep at 6,4: it stops there, out
    // of reach of p2, so s2 is alone at the fight.
    const base = standing(board({ p2: 3 }), { s3: at(5, 5) });
    const battle = {
      ...base,
      germs: [
        ...base.germs,
        {
          id: "p9",
          kind: "strep" as const,
          size: 1,
          at: at(6, 4),
          hidden: true,
        },
      ],
    };
    const { state, events } = resolveTurn(battle, [
      engulf("s2", "p2"),
      engulf("s3", "p2", at(5, 3)),
    ]);
    expect(state.swarms[2].at).toEqual(at(5, 4));
    expect(events).toContainEqual({
      type: "Bitten",
      swarmId: "s2",
      germId: "p2",
      at: at(5, 2),
      size: 2,
    });
    expect(events.some((e) => e.type === "Paired")).toBe(false);
    expect(state.germs.find((p) => p.id === "p2")?.size).toBe(2);
    expect(state.swarms.map((s) => s.load)).toEqual([[], [], []]);
  });
});

const tileAt = (heat: readonly TileHeat[], c: Coord) =>
  heat.find((h) => h.at.x === c.x && h.at.y === c.y);

describe("fight heat", () => {
  // The strep dies in the fight, so its tile gets no germ heat: only the fight heats it.
  it("heats the germ's tile by the setting for the one swarm beyond the first", () => {
    const battle = standing(board({ p1: 3 }), ON_P1);
    const orders = [engulf("s2", "p1"), engulf("s3", "p1")];
    expect(
      tileAt(inflammationPreview(battle, orders).rising, at(1, 2)),
    ).toEqual({ at: at(1, 2), before: 0, after: 1, causes: ["fight"] });
    expect(inflammationAt(resolveTurn(battle, orders).state, at(1, 2))).toBe(1);
  });

  it("adds the setting again for each further swarm", () => {
    const battle = standing(board({ p1: 3 }), {
      ...ON_P1,
      s1: at(0, 2),
    });
    const orders = [engulf("s1", "p1"), engulf("s2", "p1"), engulf("s3", "p1")];
    expect(
      tileAt(inflammationPreview(battle, orders).rising, at(1, 2)),
    ).toEqual({ at: at(1, 2), before: 0, after: 2, causes: ["fight"] });
    expect(inflammationAt(resolveTurn(battle, orders).state, at(1, 2))).toBe(2);
  });

  it("adds none for a lone engulf on a small germ", () => {
    const battle = standing(board({ p1: 2 }), ON_P1);
    const orders = [engulf("s2", "p1")];
    expect(tileAt(inflammationPreview(battle, orders).rising, at(1, 2))).toBe(
      undefined,
    );
  });
});

describe("the digest turn after a pair fight", () => {
  it("makes every swarm in the pair busy for it in a lung skirmish", () => {
    const battle = board({ p2: 3 }, { kind: "skirmish" });
    const { state } = resolveTurn(battle, [
      engulf("s2", "p2"),
      engulf("s3", "p2"),
    ]);
    expect(state.swarms.map((s) => [s.id, s.busyTurns, s.busyReason])).toEqual([
      ["s1", 0, undefined],
      ["s2", 1, "digesting"],
      ["s3", 1, "digesting"],
    ]);
  });
});

describe("the engulf targets list", () => {
  const marks = (battle: BattleState, swarmId: string, orders: Order[] = []) =>
    engulfTargets(battle, swarmId, orders).map((t) => [
      t.germId,
      t.fight,
      t.outcome,
    ]);

  it("marks a big germ nobody else engulfs as a bite", () => {
    expect(marks(board({ p2: 3 }), "s3")).toEqual([["p2", "bite", "bites"]]);
  });

  it("marks a big germ this swarm alone engulfs as a pair still waiting for a second swarm", () => {
    expect(marks(board({ p2: 3 }), "s3", [engulf("s3", "p2")])).toEqual([
      ["p2", "waitingForPair", "bites"],
    ]);
  });

  it("lists a big germ another swarm engulfs as a pair fight, with the pair's outcome", () => {
    expect(marks(board({ p2: 3 }), "s3", [engulf("s2", "p2")])).toEqual([
      ["p2", "pair", "loads"],
    ]);
  });

  it("leaves the mark off a small germ, and leaves out one another swarm engulfs", () => {
    expect(marks(board({ p2: 2 }), "s3")).toEqual([["p2", null, "loads"]]);
    expect(marks(board({ p2: 2 }), "s3", [engulf("s2", "p2")])).toEqual([]);
  });

  it("leaves out a pair the order check would refuse: its first swarm is full", () => {
    const battle = withFull(board({ p2: 3 }), "s2");
    expect(marks(battle, "s3", [engulf("s2", "p2")])).toEqual([]);
  });
});

describe("previewing a pair", () => {
  it("previews joining a pair: the first swarm loads, fight heat on the germ's tile", () => {
    const battle = board({ p2: 3 }, { kind: "skirmish" });
    const join = engulf("s3", "p2") as Extract<Order, { type: "engulf" }>;
    expect(engulfPreview(battle, [engulf("s2", "p2")], join)).toMatchObject({
      reason: null,
      outcome: "loads",
      fight: "pair",
      pair: ["s2", "s3"],
      fightHeat: 1,
      sizeAfter: null,
      busyTurns: 1,
      loadIfLoaded: [],
    });
    const lead = engulf("s2", "p2") as Extract<Order, { type: "engulf" }>;
    expect(
      engulfPreview(battle, [engulf("s3", "p2")], lead)?.loadIfLoaded,
    ).toEqual([{ kind: "aspergillus", size: 3 }]);
  });

  it("previews a lone queued engulf on a big germ as a bite waiting for a pair", () => {
    const order = engulf("s3", "p2") as Extract<Order, { type: "engulf" }>;
    expect(engulfPreview(board({ p2: 3 }), [order], order)).toMatchObject({
      outcome: "bites",
      fight: "waitingForPair",
      pair: [],
      fightHeat: 0,
      sizeAfter: 2,
    });
  });
});

describe("the telegraph with a pair", () => {
  it("cancels the big germ's intent, by the pair's first swarm", () => {
    const battle = {
      ...board({ p2: 3 }),
      intents: [
        {
          type: "spore" as const,
          germId: "p2",
          to: at(2, 2),
          size: 1,
          cost: 1,
        },
      ],
    };
    const [mark] = telegraph(battle, [engulf("s3", "p2"), engulf("s2", "p2")]);
    expect(mark).toMatchObject({
      germId: "p2",
      cancelledBy: "s2",
      cancelledByBite: null,
    });
  });
});
