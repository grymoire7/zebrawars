import { describe, expect, it } from "vitest";
import { telegraph } from "../sim/battle/intents";
import { moveOptions } from "../sim/battle/orders";
import { battleFromLoadout } from "../sim/battle/setup";
import { placeSwarms } from "../sim/battle/placement";
import { battleSettings } from "../sim/params";
import { firstBoardLoadout, loadScenario } from "../sim/scenarios";
import type { BattleState, Order } from "../sim/types";
import {
  busyLine,
  DIGEST_AHEAD_LINE,
  DIGESTING_LINE,
  endTurnHint,
  waitingHint,
  entityAt,
  heatKey,
  infoFor,
  movesUpToLine,
  orderCount,
  swarmStatuses,
} from "./info";

const battle = loadScenario("first-board", 1) as BattleState;

describe("carried germ chance", () => {
  it("shows the chance this turn, with and without doses", () => {
    const carrying = (level: number): BattleState => ({
      ...battle,
      residualKillChance: 0.1,
      meds: { ...battle.meds, level, glow: level },
      swarms: battle.swarms.map((s, i) =>
        i === 0 ? { ...s, load: [{ kind: "staph", size: 1 }] } : s,
      ),
    });
    const line = (b: BattleState) =>
      infoFor(b, [], { kind: "swarm", id: b.swarms[0]!.id })?.lines.find((l) =>
        l.startsWith("Carrying"),
      );
    expect(line(carrying(1))).toContain("35% this turn");
    expect(line(carrying(0))).toContain("10% this turn");
    expect(line(battle)).toBeUndefined();
  });
});

describe("swarmStatuses", () => {
  it("marks swarms without an order and counts them", () => {
    const orders: Order[] = [{ type: "hold", swarmId: "s1" }];
    const st = swarmStatuses(battle, orders, "s2");
    expect(st.map((s) => s.status)).toEqual(
      battle.swarms.map((s) => (s.id === "s1" ? "hold" : "none")),
    );
    expect(st.find((s) => s.swarmId === "s2")?.selected).toBe(true);
    const n = orderCount(st);
    expect(n.ordered).toBe(1);
    expect(n.total).toBe(battle.swarms.length);
    expect(n.holding).toBe(battle.swarms.length - 1);
  });

  it("calls a busy swarm busy, not idle", () => {
    const busy = {
      ...battle,
      swarms: battle.swarms.map((s, i) =>
        i === 0 ? { ...s, busyTurns: 1 } : s,
      ),
    };
    const st = swarmStatuses(busy, [], null);
    expect(st[0]?.status).toBe("busy");
    expect(orderCount(st).holding).toBe(battle.swarms.length - 1);
  });
});

describe("endTurnHint", () => {
  it("is quiet when everyone has an order", () => {
    expect(endTurnHint(0)).toBe("");
    expect(endTurnHint(1)).toBe("(1 swarm will hold)");
    expect(endTurnHint(2)).toBe("(2 swarms will hold)");
  });
});

describe("waitingHint", () => {
  const empty = { ...battle, germs: [], arrivals: [] };
  const withLoad = {
    ...empty,
    swarms: [
      {
        ...battle.swarms[0],
        load: [{ kind: "staph" as const, size: 2 }],
      },
    ],
  };

  it("is quiet while a germ is on the board", () => {
    expect(waitingHint(battle)).toBe("");
  });

  it("names a swallowed germ when the board is clear", () => {
    expect(waitingHint(withLoad)).toBe("(waiting on a swallowed germ)");
  });

  it("names a germ still due to arrive", () => {
    const due = {
      ...empty,
      arrivals: [
        { turn: 3, kind: "strep" as const, size: 1, door: { x: 0, y: 0 } },
      ],
    };
    expect(waitingHint(due)).toBe("(a germ is still due to arrive)");
  });

  it("is quiet when nothing is left", () => {
    expect(waitingHint(empty)).toBe("");
  });
});

describe("infoFor", () => {
  const marks = telegraph(battle, []);
  it("describes a germ with size and next action", () => {
    const p = battle.germs[0]!;
    const card = infoFor(battle, marks, { kind: "germ", id: p.id });
    expect(card?.lines[0]).toBe(`Size ${p.size}`);
    expect(card?.lines[1]).toMatch(/^Next turn: /);
  });

  it("describes a swarm with load and move range", () => {
    const card = infoFor(battle, marks, { kind: "swarm", id: "s1" });
    expect(card?.title).toBe("Swarm s1");
    expect(card?.lines).toContain(movesUpToLine(3));
  });

  it("gives the new rules' move range, as the move options do", () => {
    const b = placeSwarms(
      battleFromLoadout({ ...firstBoardLoadout(1), newRules: true }),
      [
        { x: 1, y: 5 },
        { x: 3, y: 3 },
        { x: 5, y: 5 },
      ],
    ).state;
    const steps = moveOptions(b, "s1").map((r) => r.steps);
    expect(Math.max(...steps)).toBe(2);
    const card = infoFor(b, telegraph(b, []), { kind: "swarm", id: "s1" });
    expect(card?.lines).toContain(movesUpToLine(2));
  });

  it("returns null for a missing entity", () => {
    expect(infoFor(battle, marks, { kind: "swarm", id: "nope" })).toBeNull();
  });
});

describe("entityAt", () => {
  it("finds swarms and germs by tile", () => {
    expect(entityAt(battle, battle.swarms[0]!.at)).toEqual({
      kind: "swarm",
      id: battle.swarms[0]!.id,
    });
    expect(entityAt(battle, battle.germs[0]!.at)?.kind).toBe("germ");
    expect(entityAt(battle, { x: -1, y: -1 })).toBeNull();
  });
});

describe("heatKey", () => {
  it("lists only the levels on the board", () => {
    const k = heatKey(battle, 0);
    expect(k.forecast).toBe(false);
    for (const l of k.levels) expect([1, 2, 3]).toContain(l);
    expect(heatKey(battle, 2).forecast).toBe(true);
  });
});

describe("infoFor with medication", () => {
  const strep = battle.germs.find((p) => p.kind === "strep")!;
  const mark = (over: object) => [
    {
      germId: strep.id,
      type: "grow" as const,
      from: strep.at,
      to: null,
      sizeAfter: strep.size,
      childSize: 0,
      blockedBy: null,
      cancelledBy: null,
      cancelledByCharge: null,
      ...over,
    },
  ];

  it("says a stalled germ is held back by medication", () => {
    const card = infoFor(battle, mark({ type: "stall" }), {
      kind: "germ",
      id: strep.id,
    });
    expect(card?.lines.join(" ")).toContain("Held back by medication");
    expect(card?.lines.join(" ")).not.toContain("grow");
  });

  it("says a charge cancels the arrow", () => {
    const card = infoFor(
      battle,
      mark({
        type: "spread",
        to: { x: 0, y: 0 },
        cancelledByCharge: "antibacterial",
      }),
      { kind: "germ", id: strep.id },
    );
    expect(card?.lines.join(" ")).toContain(
      "antibacterial charge kills it first",
    );
  });
});

describe("the digest turn on the swarm card", () => {
  const lines = (b: BattleState, orders: Order[] = []) =>
    infoFor(b, [], { kind: "swarm", id: "s1" }, orders)?.lines ?? [];

  it("says a digesting swarm is busy, and why", () => {
    const digesting: BattleState = {
      ...battle,
      kind: "skirmish",
      swarms: battle.swarms.map((s, i) =>
        i === 0 ? { ...s, busyTurns: 1, busyReason: "digesting" } : s,
      ),
    };
    expect(swarmStatuses(digesting, [], null)[0]?.status).toBe("busy");
    expect(lines(digesting)).toContain(busyLine(1));
    expect(lines(digesting)).toContain(DIGESTING_LINE);
  });

  it("does not call a walled swarm digesting", () => {
    const walled: BattleState = {
      ...battle,
      swarms: battle.swarms.map((s, i) =>
        i === 0 ? { ...s, busyTurns: 1, busyReason: "walledOff" } : s,
      ),
    };
    expect(lines(walled)).not.toContain(DIGESTING_LINE);
  });

  it("warns before the turn ends that an engulf will keep the swarm busy, in a skirmish only", () => {
    const p = battle.germs[0]!;
    const orders: Order[] = [
      { type: "engulf", swarmId: "s1", germId: p.id, from: null },
    ];
    const skirmish: BattleState = {
      ...battle,
      kind: "skirmish",
      settings: battleSettings("skirmish"),
    };
    expect(lines(skirmish, orders)).toContain(DIGEST_AHEAD_LINE);
    expect(lines(battle, orders)).not.toContain(DIGEST_AHEAD_LINE);
    expect(lines(skirmish)).not.toContain(DIGEST_AHEAD_LINE);
  });
});
