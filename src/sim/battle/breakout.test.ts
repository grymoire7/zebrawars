import { describe, expect, it } from "vitest";
import { distance, sameCoord } from "../board";
import { CARRIED_OFF } from "../params";
import { duelBoard } from "./testSupport";
import type {
  BattleState,
  CarriedRules,
  LoadedGerm,
  Order,
  SimEvent,
  Swarm,
} from "../types";
import { foreseeTurn, resolveTurn } from "./resolve";
import { bodyWallsOffNow } from "./carried";

// The carried rules (#112): a swallowed sealed germ the swarm keeps carrying can break out, and
// the body walls a load off on its own once it has been carried long enough. Duel board: s1 1,6
// s2 3,6  s3 5,6; p1 strep at 1,2, p2 aspergillus at 5,2. Germ intents are cleared and kill rolls
// can't kill (residual 0, no meds), so only the rule under test acts.

const MOLD: LoadedGerm = { kind: "aspergillus", size: 2 };
const SURE: CarriedRules = {
  breakoutAfter: 1,
  breakoutChance: 1,
  autoWallAfter: null,
};

function quiet(
  carried: CarriedRules,
  patch: Partial<BattleState> = {},
): BattleState {
  const b = duelBoard(1);
  return {
    ...b,
    settings: { ...b.settings, carried },
    intents: [],
    residualKillChance: 0,
    meds: { ...b.meds, level: 0, glow: 0 },
    ...patch,
  };
}

const withSwarm = (
  battle: BattleState,
  id: string,
  patch: Partial<Swarm>,
): BattleState => ({
  ...battle,
  swarms: battle.swarms.map((s) => (s.id === id ? { ...s, ...patch } : s)),
});

const swarm = (b: BattleState, id: string) =>
  b.swarms.find((s) => s.id === id) as Swarm;
const types = (events: readonly SimEvent[]) => events.map((e) => e.type);

describe("breakout marks", () => {
  it("marks a germ carried through a turn to break out onto a tile next to its swarm", () => {
    const start = withSwarm(quiet(SURE), "s1", { load: [MOLD] });
    const { state } = resolveTurn(start);
    const [germ] = swarm(state, "s1").load;
    expect(germ.carriedTurns).toBe(1);
    expect(germ.breakout).toBeDefined();
    expect(distance(germ.breakout!, swarm(state, "s1").at)).toBe(1);
  });

  it("does not mark a germ swallowed this turn", () => {
    // s3 at 5,6 moves next to the mold at 5,2? Too far; swallow it from a load-free start instead.
    const start = withSwarm(quiet(SURE), "s3", { at: { x: 5, y: 3 } });
    const engulf: Order = {
      type: "engulf",
      swarmId: "s3",
      germId: "p2",
      from: null,
    };
    const { state } = resolveTurn(start, [engulf]);
    const [germ] = swarm(state, "s3").load;
    expect(germ).toBeDefined();
    expect(germ.breakout).toBeUndefined();
  });

  it("marks nothing and keeps the plain load with the rules off", () => {
    const start = withSwarm(quiet(CARRIED_OFF), "s1", { load: [MOLD] });
    const { state } = resolveTurn(start);
    expect(swarm(state, "s1").load).toEqual([MOLD]);
  });
});

/** s1 carrying the mold, marked to break out north onto 1,5. */
const marked = (patch: Partial<BattleState> = {}) =>
  withSwarm(quiet(SURE, patch), "s1", {
    load: [{ ...MOLD, carriedTurns: 1, breakout: { x: 1, y: 5 } }],
  });

describe("a breakout", () => {
  it("lands on its tile as a loose germ of its carried size and leaves the load", () => {
    const { state, events } = resolveTurn(marked());
    expect(swarm(state, "s1").load).toEqual([]);
    const out = state.germs.find((p) => sameCoord(p.at, { x: 1, y: 5 }));
    expect(out).toMatchObject({ kind: "aspergillus", size: 2, hidden: false });
    expect(events).toContainEqual({
      type: "BrokeOut",
      swarmId: "s1",
      germId: out!.id,
      kind: "aspergillus",
      size: 2,
      from: { x: 1, y: 6 },
      to: { x: 1, y: 5 },
    });
  });

  it("is sealed in by walling off, and the granuloma holds the plain germ", () => {
    const wall: Order = { type: "wallOff", swarmId: "s1" };
    const { state, events } = resolveTurn(marked(), [wall]);
    expect(types(events)).not.toContain("BrokeOut");
    expect(state.granulomas.at(-1)?.contents).toEqual([MOLD]);
  });

  it("is stopped by a charge on the load", () => {
    const { events } = resolveTurn(marked(), [], {
      type: "charge",
      charge: "antifungal",
      target: "load",
      swarmId: "s1",
    });
    expect(types(events)).not.toContain("BrokeOut");
  });

  it("is stopped by the carried kill roll, so medicine cuts breakouts", () => {
    const { events } = resolveTurn(marked({ residualKillChance: 1 }));
    expect(types(events)).not.toContain("BrokeOut");
  });

  it("is blocked by a swarm on its tile, and the germ stays loaded", () => {
    const onIt: Order = { type: "move", swarmId: "s2", to: { x: 1, y: 5 } };
    const { state, events } = resolveTurn(marked(), [onIt]);
    expect(events).toContainEqual({
      type: "BreakoutBlocked",
      swarmId: "s1",
      at: { x: 1, y: 5 },
      blockedBy: "s2",
    });
    expect(swarm(state, "s1").load).toMatchObject([
      { ...MOLD, carriedTurns: 2 },
    ]);
  });
});

const BODY: CarriedRules = {
  breakoutAfter: 1,
  breakoutChance: 0,
  autoWallAfter: 3,
};

describe("the body walls off", () => {
  it("walls a load off on its own once a germ in it has been carried long enough", () => {
    const start = withSwarm(quiet(BODY), "s1", {
      load: [{ ...MOLD, carriedTurns: 2 }],
    });
    const { state, events } = resolveTurn(start);
    const g = state.granulomas.at(-1);
    expect(g).toMatchObject({ at: { x: 1, y: 6 }, contents: [MOLD] });
    expect(events).toContainEqual({
      type: "Walled",
      swarmId: "s1",
      granulomaId: g!.id,
      at: { x: 1, y: 6 },
      byBody: true,
    });
    expect(swarm(state, "s1")).toMatchObject({
      load: [],
      busyReason: "walledOff",
    });
  });

  it("waits while the germ is younger", () => {
    const start = withSwarm(quiet(BODY), "s1", {
      load: [{ ...MOLD, carriedTurns: 1 }],
    });
    const { state } = resolveTurn(start);
    expect(swarm(state, "s1").load).toEqual([{ ...MOLD, carriedTurns: 2 }]);
    expect(state.granulomas).toEqual(start.granulomas);
  });

  it("walls the whole load, and seals a breakout due the same turn", () => {
    const start = withSwarm(quiet({ ...BODY, breakoutChance: 1 }), "s1", {
      load: [
        { ...MOLD, carriedTurns: 2, breakout: { x: 1, y: 5 } },
        { kind: "staph", size: 1 },
      ],
    });
    const { state, events } = resolveTurn(start);
    expect(types(events)).not.toContain("BrokeOut");
    expect(state.granulomas.at(-1)?.contents).toEqual([
      MOLD,
      { kind: "staph", size: 1 },
    ]);
  });

  it("says one turn ahead which swarm it walls off", () => {
    const due = withSwarm(quiet(BODY), "s1", {
      load: [{ ...MOLD, carriedTurns: 2 }],
    });
    const notYet = withSwarm(quiet(BODY), "s1", {
      load: [{ ...MOLD, carriedTurns: 1 }],
    });
    expect(bodyWallsOffNow(due, swarm(due, "s1"))).toBe(true);
    expect(bodyWallsOffNow(notYet, swarm(notYet, "s1"))).toBe(false);
    expect(bodyWallsOffNow(due, swarm(due, "s2"))).toBe(false);
    const off = { ...due, settings: { ...due.settings, carried: CARRIED_OFF } };
    expect(bodyWallsOffNow(off, swarm(off, "s1"))).toBe(false);
  });

  it("adds the load to a granuloma the swarm already stands on", () => {
    const start = withSwarm(
      quiet(BODY, {
        granulomas: [{ id: "g9", at: { x: 1, y: 6 }, contents: [MOLD] }],
      }),
      "s1",
      { load: [{ ...MOLD, carriedTurns: 2 }] },
    );
    const { state } = resolveTurn(start);
    expect(state.granulomas).toEqual([
      { id: "g9", at: { x: 1, y: 6 }, contents: [MOLD, MOLD] },
    ]);
  });
});

describe("foreseeing a breakout", () => {
  const at15 = (b: BattleState) =>
    b.germs.some((p) => sameCoord(p.at, { x: 1, y: 5 }));

  it("shows a marked germ breaking out, even where medicine might finish it", () => {
    expect(at15(foreseeTurn(marked({ residualKillChance: 0.9 })))).toBe(true);
  });

  it("shows walling off keeping it in", () => {
    expect(
      at15(foreseeTurn(marked(), [{ type: "wallOff", swarmId: "s1" }])),
    ).toBe(false);
  });
});
