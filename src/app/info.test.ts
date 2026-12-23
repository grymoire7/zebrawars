import { describe, expect, it } from "vitest";
import {
  duelBoard,
  firstBoardFixed,
  RULES_87_OFF,
} from "../sim/battle/testSupport";
import { telegraph } from "../sim/battle/intents";
import { moveOptions } from "../sim/battle/orders";
import { battleFromLoadout } from "../sim/battle/setup";
import { placeSwarms } from "../sim/battle/placement";
import { battleSettings } from "../sim/params";
import { firstBoardLoadout } from "../sim/scenarios";
import type { BattleState, Order } from "../sim/types";
import {
  BIG_GERM_LINE,
  bigGermKeyText,
  biteCancelsLine,
  NEEDS_PAIR,
  busyLine,
  DIGEST_AHEAD_LINE,
  DIGESTING_LINE,
  loadLabelText,
  WALLS_OFF_LINE,
  WALLS_OFF_TAG,
  BUSY_HINT,
  busyHint,
  endTurnHint,
  waitingHint,
  entityAt,
  forecastLine,
  heatingText,
  heatKey,
  slowedText,
  infoFor,
  movesUpToLine,
  orderCount,
  swarmStatuses,
} from "./info";

const battle = firstBoardFixed(1);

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
    expect(card?.title).toBe("Swarm 1");
    expect(card?.lines).toContain(movesUpToLine(3));
  });

  it("gives the new rules' move range, as the move options do", () => {
    const b = placeSwarms(battleFromLoadout(firstBoardLoadout(1)), [
      { x: 1, y: 5 },
      { x: 3, y: 3 },
      { x: 5, y: 5 },
    ]).state;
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

  it("keys the faint flame only when some heat hangs on a kill roll (#82)", () => {
    expect(heatKey(battle, 2).forecastMaybe).toBe(false);
    const k = heatKey(battle, 0, 1);
    expect(k.forecast).toBe(false);
    expect(k.forecastMaybe).toBe(true);
  });
});

describe("forecastLine", () => {
  const tile = (x: number) => ({
    at: { x, y: 0 },
    before: 0,
    after: 1,
    causes: [],
  });
  const preview = {
    rising: [tile(0), tile(1)],
    falling: [],
    tissueDamage: 2,
    slowed: ["s1", "s3"],
    maybeRising: [],
    maybeSlowed: [],
    leastTissueDamage: 2,
  };

  it("is null when nothing heats up and no one is slowed", () => {
    expect(forecastLine({ ...preview, rising: [], slowed: [] })).toBeNull();
  });

  it("words sure heat plainly", () => {
    expect(forecastLine(preview)).toBe(
      `${heatingText(2, 0)}. ${slowedText(["s1", "s3"], [])}`,
    );
  });

  it("sets apart what hangs on a kill roll", () => {
    const pv = {
      ...preview,
      maybeRising: [{ x: 1, y: 0 }],
      maybeSlowed: ["s3"],
    };
    expect(forecastLine(pv)).toBe(
      `${heatingText(1, 1)}. ${slowedText(["s1"], ["s3"])}`,
    );
  });

  it("words maybe heat differently from sure heat", () => {
    expect(heatingText(1, 1)).not.toBe(heatingText(2, 0));
    expect(heatingText(0, 1)).not.toBe(heatingText(1, 0));
    expect(slowedText([], ["s3"])).not.toBe(slowedText(["s3"], []));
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
      sizeBefore: strep.size,
      sizeAfter: strep.size,
      childSize: 0,
      blockedBy: null,
      cancelledBy: null,
      cancelledByCharge: null,
      cancelledByBite: null,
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

describe("big germs and bites on the germ card", () => {
  const duel = duelBoard(1);
  // p2: aspergillus at 5,2, size 3, about to spore; s3 bites it from 5,3.
  const big = (bigGermSize: number | null): BattleState => ({
    ...duel,
    settings: { ...battleSettings("full"), ...RULES_87_OFF, bigGermSize },
    germs: duel.germs.map((p) => (p.id === "p2" ? { ...p, size: 3 } : p)),
    intents: [
      { type: "spore", germId: "p2", to: { x: 2, y: 2 }, size: 1, cost: 1 },
    ],
  });
  const bite: Order[] = [
    { type: "engulf", swarmId: "s3", germId: "p2", from: { x: 5, y: 3 } },
  ];
  const lines = (b: BattleState, orders: Order[] = []) =>
    infoFor(b, telegraph(b, orders), { kind: "germ", id: "p2" }, orders)
      ?.lines ?? [];

  it("marks a big germ as needing a pair, or biting down", () => {
    expect(lines(big(3))).toContain(BIG_GERM_LINE(3));
    expect(BIG_GERM_LINE(3)).toContain(NEEDS_PAIR(3));
  });

  it("says nothing of big germs when they are off", () => {
    expect(lines(big(null))).not.toContain(BIG_GERM_LINE(3));
  });

  it("explains big germs, pairs, bites and fight heat in the Key", () => {
    const text = bigGermKeyText(3, 1);
    expect(text).toContain("size 3 or more on its badge");
    expect(text).toContain(NEEDS_PAIR(3));
    expect(text).toContain("stop it spreading or sporing");
    expect(text).toContain(
      "Two swarms that engulf it on the same turn take it whole",
    );
    expect(text).toContain(
      "each swarm beyond the first heats its tile 1 more (fight heat)",
    );
  });

  it("leaves fight heat out of the Key when it is off", () => {
    expect(bigGermKeyText(3, 0)).not.toContain("fight heat");
  });

  it("grows a bitten germ from its bitten size", () => {
    const growing: BattleState = {
      ...big(3),
      intents: [{ type: "grow", germId: "p2", amount: 1 }],
    };
    expect(lines(growing, bite)).toContain("Next turn: grow from 2 to 3.");
  });

  it("says a bite cancels the spore", () => {
    expect(lines(big(3), bite)).toContain(
      `Next turn: ${biteCancelsLine("s3", "spore")}.`,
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

describe("busyHint", () => {
  const busy = (busyReason: "digesting" | "walledOff", busyTurns = 1) => ({
    ...battle,
    swarms: battle.swarms.map((s, i) =>
      i === 0 ? { ...s, busyTurns, busyReason } : s,
    ),
  });
  const id = battle.swarms[0]!.id;

  it("says why a selected busy swarm cannot move", () => {
    expect(busyHint(busy("digesting"), id)).toBe(BUSY_HINT(id, "digesting", 1));
    expect(BUSY_HINT("s1", "digesting", 1)).toBe(
      "(Swarm 1 is digesting: wait a turn)",
    );
    expect(BUSY_HINT("s2", "walledOff", 2)).toBe(
      "(Swarm 2 is walling off: wait 2 turns)",
    );
  });

  it("is quiet for a free swarm, another swarm or no selection", () => {
    expect(busyHint(battle, id)).toBe("");
    expect(busyHint(busy("digesting"), battle.swarms[1]!.id)).toBe("");
    expect(busyHint(busy("digesting"), null)).toBe("");
  });
});

describe("the body's wall-off on the swarm (#112)", () => {
  const carrying = (carriedTurns: number): BattleState => ({
    ...battle,
    settings: battleSettings("full"),
    swarms: battle.swarms.map((s, i) =>
      i === 0
        ? { ...s, load: [{ kind: "aspergillus", size: 2, carriedTurns }] }
        : s,
    ),
  });
  const lines = (b: BattleState) =>
    infoFor(b, [], { kind: "swarm", id: "s1" }, [])?.lines ?? [];

  it("tags the load label the turn before the body walls it off", () => {
    expect(loadLabelText(1, false)).toBe("load 1/2");
    expect(loadLabelText(1, true)).toBe(`load 1/2, ${WALLS_OFF_TAG}`);
  });

  it("says so on the swarm card, and not a turn early", () => {
    expect(lines(carrying(2))).toContain(WALLS_OFF_LINE);
    expect(lines(carrying(1))).not.toContain(WALLS_OFF_LINE);
  });
});
