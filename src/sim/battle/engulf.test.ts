import { describe, expect, it } from "vitest";
import { sameCoord } from "../board";
import { rngFromSeed, rngInt, rngNext, type RngState } from "../rng";
import { duelBoard } from "./testSupport";
import type {
  BattleState,
  Contained,
  Coord,
  Intent,
  Order,
  SimEvent,
  Swarm,
} from "../types";
import { validateBattle } from "../validate";
import { telegraph } from "./intents";
import { battleStatus } from "./outcome";
import {
  engulfPreview,
  engulfTargets,
  moveOptions,
  moveRange,
  orderProblems,
  validateOrders,
  withOrder,
} from "./orders";
import { inflammationPreview, resolveTurn } from "./resolve";

// Duel board: s1 1,6  s2 3,6  s3 5,6; p1 strep (leaky) size 2 at 1,2; p2 aspergillus (sealed)
// size 2 at 5,2.

function load(seed = 1, residualKillChance?: number): BattleState {
  const b = duelBoard(seed);
  return residualKillChance === undefined ? b : { ...b, residualKillChance };
}

const engulf = (
  swarmId: string,
  germId: string,
  from: Coord | null,
): Extract<Order, { type: "engulf" }> => ({
  type: "engulf",
  swarmId,
  germId,
  from,
});

const MOLD: Contained = { kind: "aspergillus", size: 1 };

const withSwarm = (
  battle: BattleState,
  id: string,
  patch: Partial<Swarm>,
): BattleState => ({
  ...battle,
  swarms: battle.swarms.map((s) => (s.id === id ? { ...s, ...patch } : s)),
});

/** Event types without the end-of-turn inflammation tick. */
const acts = (events: readonly SimEvent[]) =>
  events
    .map((e) => e.type)
    .filter((t) => t !== "InflammationChanged" && t !== "TissueDamaged");

const reasons = (battle: BattleState, orders: Order[]) =>
  validateOrders(battle, orders).map((c) => c.reason);

/** p1 spreads to 0,2; p2 spores to 2,2. */
function threatening(residual = 0): BattleState {
  const intents: Intent[] = [
    { type: "spread", germId: "p1", to: { x: 0, y: 2 }, size: 1, cost: 0 },
    {
      type: "spore",
      germId: "p2",
      to: { x: 2, y: 2 },
      size: 1,
      cost: 1,
    },
  ];
  const base = load(1, residual);
  return {
    ...base,
    germs: base.germs.map((p) => (p.id === "p2" ? { ...p, size: 3 } : p)),
    intents,
  };
}

describe("engulf resolution", () => {
  it("kills a leaky germ outright after the from move, whatever its size", () => {
    const base = load();
    const battle: BattleState = {
      ...base,
      germs: base.germs.map((p) => (p.id === "p1" ? { ...p, size: 4 } : p)),
    };
    const { state, events } = resolveTurn(battle, [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(events.slice(0, 3)).toEqual([
      {
        type: "SwarmMoved",
        swarmId: "s1",
        path: [
          { x: 1, y: 6 },
          { x: 1, y: 5 },
          { x: 1, y: 4 },
          { x: 1, y: 3 },
        ],
      },
      { type: "Engulfed", swarmId: "s1", germId: "p1", wall: "leaky" },
      { type: "Killed", germId: "p1", at: { x: 1, y: 2 }, cause: "engulf" },
    ]);
    expect(events.some((e) => e.type === "ResidualKill")).toBe(false);
    expect(state.germs.map((p) => p.id)).toEqual(["p2"]);
    expect(state.swarms[0]).toMatchObject({ at: { x: 1, y: 3 }, load: [] });
    expect(state.rng.resolution).toEqual(battle.rng.resolution);
    expect(validateBattle(state)).toEqual([]);
  });

  it("loads a sealed germ at 0% residual and slows the swarm", () => {
    const battle = load(1, 0);
    const { state, events } = resolveTurn(battle, [
      engulf("s3", "p2", { x: 5, y: 3 }),
    ]);
    expect(events.slice(1, 4)).toEqual([
      { type: "Engulfed", swarmId: "s3", germId: "p2", wall: "sealed" },
      { type: "ResidualKill", swarmId: "s3", chance: 0, success: false },
      {
        type: "Loaded",
        swarmId: "s3",
        load: [{ kind: "aspergillus", size: 2 }],
      },
    ]);
    const s3 = state.swarms[2];
    expect(s3.load).toEqual([{ kind: "aspergillus", size: 2 }]);
    expect(moveRange(state, s3)).toBe(2);
    expect(state.germs.map((p) => p.id)).not.toContain("p2");
    // The roll is always made, so the stream moves even at 0%.
    expect(state.rng.resolution).toEqual(rngNext(battle.rng.resolution).rng);
    expect(validateBattle(state)).toEqual([]);
  });

  it("kills a sealed germ at 100% residual", () => {
    const { state, events } = resolveTurn(load(1, 1), [
      engulf("s3", "p2", { x: 5, y: 3 }),
    ]);
    expect(events.slice(1, 4)).toEqual([
      { type: "Engulfed", swarmId: "s3", germId: "p2", wall: "sealed" },
      { type: "ResidualKill", swarmId: "s3", chance: 1, success: true },
      { type: "Killed", germId: "p2", at: { x: 5, y: 2 }, cause: "engulf" },
    ]);
    expect(state.swarms[2].load).toEqual([]);
    expect(events.some((e) => e.type === "Loaded")).toBe(false);
  });

  it("rolls a mid chance from the resolution stream, deterministically per seed", () => {
    const outcomes = new Set<boolean>();
    for (let seed = 1; seed <= 200; seed++) {
      const battle = load(seed, 0.5);
      const orders = [engulf("s3", "p2", { x: 5, y: 3 })];
      const result = resolveTurn(battle, orders);
      expect(resolveTurn(battle, orders)).toEqual(result);
      const roll = result.events.find((e) => e.type === "ResidualKill");
      const expected = rngNext(battle.rng.resolution).value < 0.5;
      expect(roll).toMatchObject({ chance: 0.5, success: expected });
      expect(result.state.swarms[2].load).toHaveLength(expected ? 0 : 1);
      outcomes.add(expected);
      // The roll never touches enemy behaviour: the next telegraph is the same at any chance.
      for (const chance of [0, 1]) {
        const other = resolveTurn(
          { ...battle, residualKillChance: chance },
          orders,
        );
        expect(other.state.intents).toEqual(result.state.intents);
        expect(other.state.rng.intents).toEqual(result.state.rng.intents);
      }
    }
    expect([...outcomes].sort()).toEqual([false, true]);
  });

  it("resolves engulfs in swarm order, one roll each", () => {
    const base = load(1, 0);
    const battle: BattleState = {
      ...base,
      germs: [
        ...base.germs,
        {
          id: "p3",
          kind: "aspergillus",
          size: 1,
          at: { x: 3, y: 5 },
          hidden: false,
        },
      ],
      intents: [],
    };
    const { state, events } = resolveTurn(battle, [
      engulf("s3", "p2", { x: 5, y: 3 }),
      engulf("s2", "p3", null),
    ]);
    expect(
      events.filter((e) => e.type === "Engulfed").map((e) => e.swarmId),
    ).toEqual(["s2", "s3"]);
    expect(state.rng.resolution).toEqual(
      rngNext(rngNext(battle.rng.resolution).rng).rng,
    );
  });

  it("cancels the engulfed germ's intent, in the preview and at resolve", () => {
    const battle = threatening();
    const orders = [
      engulf("s1", "p1", { x: 1, y: 3 }),
      engulf("s3", "p2", { x: 5, y: 3 }),
    ];
    expect(telegraph(battle).map((m) => m.cancelledBy)).toEqual([null, null]);
    expect(telegraph(battle, orders).map((m) => m.cancelledBy)).toEqual([
      "s1",
      "s3",
    ]);
    // A partial order set cancels only its own target.
    expect(
      telegraph(battle, orders.slice(0, 1)).map((m) => m.cancelledBy),
    ).toEqual(["s1", null]);
    const { state, events } = resolveTurn(battle, orders);
    expect(events.some((e) => e.type === "Spread" || e.type === "Spored")).toBe(
      false,
    );
    expect(state.germs).toEqual([]);
    expect(state.nextId).toBe(battle.nextId);
    // Without the engulfs both actions land.
    expect(acts(resolveTurn(battle, []).events)).toEqual(["Spread", "Spored"]);
  });

  it("keeps other germs' intents running", () => {
    const battle = threatening();
    const { events } = resolveTurn(battle, [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(acts(events)).toEqual([
      "SwarmMoved",
      "Engulfed",
      "Killed",
      "Spored",
    ]);
  });
});

describe("engulf validation", () => {
  it("accepts in-place and treats from = own tile as in place", () => {
    const battle = withSwarm(load(), "s1", { at: { x: 1, y: 3 } });
    expect(reasons(battle, [engulf("s1", "p1", null)])).toEqual([null]);
    const [check] = validateOrders(battle, [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(check).toMatchObject({ reason: null, path: null });
    const { events } = resolveTurn(battle, [engulf("s1", "p1", null)]);
    expect(events[0].type).toBe("Engulfed");
  });

  it("rejects non-adjacent targets, bad from moves, hidden and missing germs, busy swarms", () => {
    const base = load();
    const battle: BattleState = {
      ...withSwarm(base, "s2", { busyTurns: 1 }),
      germs: [
        ...base.germs,
        { id: "p9", kind: "strep", size: 1, at: { x: 3, y: 5 }, hidden: true },
      ],
    };
    expect(
      reasons(battle, [
        engulf("s1", "p1", null),
        engulf("s3", "p2", { x: 5, y: 2 }),
      ]),
    ).toEqual(["Streptococcus is not next to 1,6", "5,2 is blocked"]);
    expect(reasons(battle, [engulf("s1", "p1", { x: 0, y: 2 })])).toEqual([
      "0,2 is 5 steps away, max 3",
    ]);
    expect(reasons(battle, [engulf("s1", "p1", { x: 1, y: 4 })])).toEqual([
      "Streptococcus is not next to 1,4",
    ]);
    expect(reasons(battle, [engulf("s1", "p9", null)])).toEqual(["no germ p9"]);
    expect(reasons(battle, [engulf("s1", "p7", null)])).toEqual(["no germ p7"]);
    expect(reasons(battle, [engulf("s2", "p1", null)])).toEqual([
      "Swarm 2 is busy",
    ]);
  });

  it("gives a target to the earlier engulf only, and a from tile counts as a destination", () => {
    const battle = withSwarm(load(), "s2", { at: { x: 2, y: 4 } });
    expect(
      reasons(battle, [
        engulf("s1", "p1", { x: 1, y: 3 }),
        engulf("s2", "p1", { x: 2, y: 2 }),
      ]),
    ).toEqual([null, "Swarm 1 is already engulfing Streptococcus"]);
    expect(
      reasons(battle, [
        engulf("s1", "p1", { x: 1, y: 3 }),
        { type: "move", swarmId: "s2", to: { x: 1, y: 3 } },
      ]),
    ).toEqual([null, "Swarm 1 is already moving to 1,3"]);
    // One engulf per swarm.
    expect(
      reasons(battle, [
        engulf("s2", "p1", { x: 2, y: 2 }),
        engulf("s2", "p1", null),
      ]),
    ).toEqual([null, "two orders for Swarm 2"]);
  });

  it("refuses a sealed engulf at the load cap but still allows a leaky one", () => {
    const base = load();
    const battle = withSwarm(
      withSwarm({ ...base, meds: { ...base.meds, level: 0, glow: 0 } }, "s3", {
        at: { x: 5, y: 3 },
        load: [MOLD, MOLD],
      }),
      "s1",
      { at: { x: 1, y: 4 }, load: [MOLD, MOLD] },
    );
    expect(reasons(battle, [engulf("s3", "p2", null)])).toEqual([
      "Swarm 3 is full (2/2)",
    ]);
    expect(engulfTargets(battle, "s3")).toEqual([]);
    const { state, events } = resolveTurn(battle, [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(events.map((e) => e.type).slice(0, 3)).toEqual([
      "SwarmMoved",
      "Engulfed",
      "Killed",
    ]);
    expect(state.swarms[0].load).toHaveLength(2);
  });

  it("leaves the state unchanged when any order is rejected", () => {
    const battle = load();
    const before = JSON.parse(JSON.stringify(battle)) as BattleState;
    const orders = [
      engulf("s3", "p2", { x: 5, y: 3 }),
      engulf("s1", "p2", null),
    ];
    expect(orderProblems(battle, orders)).toEqual([
      "Swarm 3 is already engulfing Aspergillus",
    ]);
    expect(() => resolveTurn(battle, orders)).toThrow(
      "invalid orders: Swarm 3 is already engulfing Aspergillus",
    );
    expect(battle).toEqual(before);
  });
});

describe("load slows the swarm", () => {
  it("drops move range by one per contained germ, never below 1, and 0 while busy", () => {
    const battle = load();
    const s = battle.swarms[0];
    expect(moveRange(battle, s)).toBe(3);
    expect(moveRange(battle, { ...s, load: [MOLD] })).toBe(2);
    expect(moveRange(battle, { ...s, load: [MOLD, MOLD] })).toBe(1);
    expect(moveRange(battle, { ...s, load: [MOLD, MOLD, MOLD, MOLD] })).toBe(1);
    expect(moveRange(battle, { ...s, load: [MOLD], busyTurns: 1 })).toBe(0);
  });

  it("limits moves, move options and engulf approaches", () => {
    const battle = withSwarm(load(), "s1", { load: [MOLD] });
    expect(Math.max(...moveOptions(battle, "s1").map((r) => r.steps))).toBe(2);
    expect(
      reasons(battle, [{ type: "move", swarmId: "s1", to: { x: 1, y: 3 } }]),
    ).toEqual(["1,3 is 3 steps away, max 2"]);
    expect(engulfTargets(battle, "s1")).toEqual([]);
  });

  it("applies the turn after loading", () => {
    const battle = load(1, 0);
    const { state } = resolveTurn(battle, [engulf("s3", "p2", { x: 5, y: 3 })]);
    expect(
      reasons(state, [{ type: "move", swarmId: "s3", to: { x: 5, y: 6 } }]),
    ).toEqual(["5,6 is 3 steps away, max 2"]);
  });
});

describe("engulfTargets and engulfPreview", () => {
  it("lists reachable targets with the nearest from tile", () => {
    const battle = load();
    expect(engulfTargets(battle, "s1")).toEqual([
      {
        germId: "p1",
        wall: "leaky",
        outcome: "kills",
        fight: null,
        from: { x: 1, y: 3 },
        froms: [{ x: 1, y: 3 }],
      },
    ]);
    expect(engulfTargets(battle, "s2")).toEqual([]);
    expect(engulfTargets(battle, "s3")).toMatchObject([
      {
        germId: "p2",
        wall: "sealed",
        outcome: "residualRoll",
        from: { x: 5, y: 3 },
      },
    ]);
    const near = withSwarm(battle, "s1", { at: { x: 1, y: 3 } });
    const [t] = engulfTargets(near, "s1");
    expect(t.from).toBeNull();
    expect(t.froms[0]).toBeNull();
    expect(t.froms).toContainEqual({ x: 2, y: 2 });
    for (const from of t.froms) {
      expect(reasons(near, [engulf("s1", "p1", from)])).toEqual([null]);
    }
  });

  it("hides targets and tiles taken by other swarms' pending orders", () => {
    const battle = withSwarm(load(), "s2", { at: { x: 2, y: 4 } });
    const orders = [engulf("s1", "p1", { x: 1, y: 3 })];
    expect(engulfTargets(battle, "s2").map((t) => t.germId)).toEqual(["p1"]);
    expect(engulfTargets(battle, "s2", orders)).toEqual([]);
    // s1's own pending order does not hide its target.
    expect(engulfTargets(battle, "s1", orders)).toHaveLength(1);
  });

  it("previews kill, roll and load outcomes with odds, load and move range", () => {
    const battle = load();
    expect(
      engulfPreview(battle, [], engulf("s1", "p1", { x: 1, y: 3 })),
    ).toEqual({
      reason: null,
      germId: "p1",
      wall: "leaky",
      outcome: "kills",
      fight: null,
      pair: [],
      fightHeat: 0,
      killChance: 1,
      sizeAfter: null,
      path: [
        { x: 1, y: 6 },
        { x: 1, y: 5 },
        { x: 1, y: 4 },
        { x: 1, y: 3 },
      ],
      busyTurns: 0,
      loadIfLoaded: [],
      moveRangeIfLoaded: 3,
      moveRangeIfKilled: 3,
    });
    expect(
      engulfPreview(battle, [], engulf("s3", "p2", { x: 5, y: 3 })),
    ).toMatchObject({
      reason: null,
      outcome: "residualRoll",
      killChance: 0.1,
      loadIfLoaded: [{ kind: "aspergillus", size: 2 }],
      moveRangeIfLoaded: 2,
      moveRangeIfKilled: 3,
    });
    expect(
      engulfPreview(
        { ...battle, residualKillChance: 0 },
        [],
        engulf("s3", "p2", null),
      ),
    ).toMatchObject({
      outcome: "loads",
      reason: "Aspergillus is not next to 5,6",
    });
    expect(
      engulfPreview(
        { ...battle, residualKillChance: 1 },
        [],
        engulf("s3", "p2", null),
      ),
    ).toMatchObject({ outcome: "kills" });
    // Checked after the other pending orders, replacing this swarm's own.
    const pending = [engulf("s3", "p2", { x: 5, y: 3 })];
    expect(
      engulfPreview(battle, pending, engulf("s1", "p2", null))?.reason,
    ).toBe("Swarm 3 is already engulfing Aspergillus");
    expect(
      engulfPreview(battle, pending, engulf("s3", "p2", { x: 4, y: 2 }))
        ?.reason,
    ).toBe("4,2 is 5 steps away, max 3");
    expect(engulfPreview(battle, [], engulf("s1", "p7", null))).toBeNull();
  });
});

describe("random legal orders with engulfs", () => {
  it("preview matches resolve and state stays valid", () => {
    let rng: RngState = rngFromSeed(7);
    const pick = <T>(xs: readonly T[]): T => {
      const r = rngInt(rng, xs.length);
      rng = r.rng;
      return xs[r.value];
    };
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      let battle = load(seed, 0.5);
      while (!battleStatus(battle).over) {
        let orders: Order[] = [];
        for (const s of battle.swarms) {
          const targets = engulfTargets(battle, s.id, orders);
          const moves = moveOptions(battle, s.id, orders);
          const choice = pick<Order | null>([
            null,
            ...targets.map((x) => engulf(s.id, x.germId, pick(x.froms))),
            ...targets.map((x) => engulf(s.id, x.germId, x.from)),
            ...moves.map((m): Order => ({
              type: "move",
              swarmId: s.id,
              to: m.at,
            })),
            ...(s.load.length > 0 && s.busyTurns === 0
              ? [{ type: "wallOff", swarmId: s.id } as Order]
              : []),
          ]);
          orders = withOrder(orders, choice ?? { type: "hold", swarmId: s.id });
        }
        expect(orderProblems(battle, orders)).toEqual([]);
        const marks = telegraph(battle, orders);
        const { state, events } = resolveTurn(battle, orders);
        expect(validateBattle(state)).toEqual([]);
        for (const e of events) seen.add(e.type);
        for (const m of marks) {
          const after = state.germs.find((p) => p.id === m.germId);
          if (m.cancelledBy) {
            expect(after).toBeUndefined();
            expect(
              events.some(
                (e) =>
                  e.type === "Engulfed" &&
                  e.germId === m.germId &&
                  e.swarmId === m.cancelledBy,
              ),
            ).toBe(true);
            if (m.to) {
              const to = m.to;
              expect(
                events.some(
                  (e) =>
                    (e.type === "Spread" || e.type === "Spored") &&
                    sameCoord(e.to, to),
                ),
              ).toBe(false);
            }
          } else {
            expect(after?.size).toBe(m.sizeAfter);
          }
        }
        battle = state;
      }
    }
    expect([...seen]).toEqual(
      expect.arrayContaining([
        "Engulfed",
        "Killed",
        "Loaded",
        "ResidualKill",
        "Walled",
        "InflammationChanged",
      ]),
    );
  });
});

describe("validateBattle load rules", () => {
  it("flags an over-cap load, a leaky load and an out-of-range residual chance", () => {
    const battle = {
      ...withSwarm(load(), "s1", {
        load: [MOLD, MOLD, { kind: "strep", size: 1 }],
      }),
      residualKillChance: 1.5,
    };
    expect(validateBattle(battle)).toEqual([
      "s1 load 3 is over cap 2",
      "s1 holds leaky strep",
      "residualKillChance 1.5 is outside 0..1",
    ]);
  });
});

describe("inflammationPreview keeps the kill roll hidden (#82)", () => {
  const reseeded = (battle: BattleState) =>
    [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({
      ...battle,
      rng: { ...battle.rng, resolution: rngFromSeed(seed) },
    }));
  /** The worst case alone: every swallowed sealed germ kept. */
  const worst = (p: ReturnType<typeof inflammationPreview>) => ({
    rising: p.rising,
    falling: p.falling,
    tissueDamage: p.tissueDamage,
    slowed: p.slowed,
  });
  const S3_ENGULF = [engulf("s3", "p2", { x: 5, y: 3 })];

  it("previews a sealed engulf the same whatever the roll, the germ kept", () => {
    const previews = reseeded(load(1, 0.5)).map((b) =>
      inflammationPreview(b, S3_ENGULF),
    );
    for (const p of previews) expect(p).toEqual(previews[0]);
    // Kept: the loaded swarm's tile gets loadRise, as if every roll missed.
    expect(worst(previews[0])).toEqual(
      worst(inflammationPreview(load(1, 0), S3_ENGULF)),
    );
  });

  it("previews a swarm's load the same whatever the roll, the load kept", () => {
    const carrying = withSwarm(load(1, 0.5), "s3", { load: [MOLD] });
    const previews = reseeded(carrying).map((b) => inflammationPreview(b));
    for (const p of previews) expect(p).toEqual(previews[0]);
    expect(worst(previews[0])).toEqual(
      worst(inflammationPreview({ ...carrying, residualKillChance: 0 })),
    );
  });
});

describe("inflammationPreview says which heat hangs on a kill roll", () => {
  const S3_ENGULF = [engulf("s3", "p2", { x: 5, y: 3 })];

  it("marks a tile heated only by a swallowed sealed germ as maybe", () => {
    const pv = inflammationPreview(load(1, 0.5), S3_ENGULF);
    expect(pv.rising.map((t) => t.at)).toContainEqual({ x: 5, y: 3 });
    expect(pv.maybeRising).toEqual([{ x: 5, y: 3 }]);
    expect(pv.leastTissueDamage).toBeLessThanOrEqual(pv.tissueDamage);
  });

  it("marks nothing maybe when no roll can kill the germ", () => {
    const pv = inflammationPreview(load(1, 0), S3_ENGULF);
    expect(pv.maybeRising).toEqual([]);
    expect(pv.maybeSlowed).toEqual([]);
    expect(pv.leastTissueDamage).toBe(pv.tissueDamage);
  });

  it("marks nothing maybe for a leaky germ, which always dies", () => {
    const pv = inflammationPreview(load(1, 0.5), [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(pv.maybeRising).toEqual([]);
  });

  it("marks a swarm's load as maybe: it gets its kill roll again", () => {
    const carrying = withSwarm(load(1, 0.5), "s3", { load: [MOLD] });
    expect(inflammationPreview(carrying).maybeRising).toEqual([{ x: 5, y: 6 }]);
  });

  it("keeps a tile sure when it heats up anyway, the load or not", () => {
    // s2 beside s3: crowding heats s3's tile whatever happens to its load.
    const crowded = withSwarm(
      withSwarm(load(1, 0.5), "s3", { load: [MOLD] }),
      "s2",
      { at: { x: 4, y: 6 } },
    );
    const pv = inflammationPreview(crowded);
    expect(pv.rising.map((t) => t.at)).toContainEqual({ x: 5, y: 6 });
    expect(pv.maybeRising).toEqual([]);
  });
});
