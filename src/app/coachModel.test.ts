import { describe, expect, it } from "vitest";
import { germName } from "../sim/germNames";
import { nearestPlacement } from "../sim/battle/bots";
import { placeSwarms } from "../sim/battle/placement";
import { resolveTurn } from "../sim/battle/resolve";
import { loadScenario, TUTORIAL_SEED } from "../sim/scenarios";
import type { BattleState, Order, SimEvent } from "../sim/types";
import {
  advanceCoach,
  COACH_CATALOGUE,
  COACH_COPY,
  coachMark,
  coachMode,
  dismissCoach,
  restartCoach,
  setCoachOn,
  START_COACH,
  startFight,
  type CoachInput,
  type CoachMarkId,
  type CoachState,
} from "./coachModel";
import { CHARGE_BUTTON, orderTargets, type OrderUi } from "./controller";

// Arc 1's two boards: part A has no medication, part B has the glow and charges.
const A = () => loadScenario("tutorial-a", TUTORIAL_SEED) as BattleState;
const B = () => loadScenario("tutorial-b", TUTORIAL_SEED) as BattleState;

/** An Arc 2 full battle at turn 1, its swarms placed on the nearest vessels. */
const arc2 = () => {
  const b = loadScenario("first-board") as BattleState;
  return placeSwarms(b, nearestPlacement(b)).state;
};

const NO_UI: OrderUi = {
  orders: [],
  selected: null,
  charge: null,
  chargeOrder: null,
};

const input = (
  battle: BattleState,
  ui: Partial<OrderUi> = {},
  over: Partial<CoachInput> = {},
): CoachInput => ({
  battle,
  ui: { ...NO_UI, ...ui },
  mode: "planning",
  events: [],
  pointer: "tap",
  wallOffOffered: true,
  ...over,
});

const idOf = (s: CoachState, i: CoachInput) => coachMark(s, i)?.id ?? null;
const textOf = (s: CoachState, i: CoachInput) => coachMark(s, i)?.text ?? null;

/** A state in which these marks are finished. */
const seenState = (...seen: CoachMarkId[]): CoachState => ({
  ...START_COACH,
  seen,
});

/** The basics, all seen: what a player who finished part A has. */
const BASICS: CoachMarkId[] = [
  "pickSwarm",
  "giveOrder",
  "playTurn",
  "telegraph",
  "shell",
  "tryShell",
];

/** The orders that engulf the strep with s1 in the tutorial board. */
const engulfStrep = (b: BattleState): Order => {
  const t = orderTargets(b, { ...NO_UI, selected: "s1" })[0]!;
  return {
    type: "engulf",
    swarmId: "s1",
    germId: t.germId,
    from: t.from,
  };
};

/** Turn 1 played for real: s1 swallows the strep. */
const afterTurn1 = (start: BattleState) =>
  resolveTurn(start, [engulfStrep(start)]);

/** The board after `turns` turns with no orders. */
const after = (start: BattleState, turns: number) => {
  let b = start;
  for (let t = 0; t < turns; t++) b = resolveTurn(b, []).state;
  return b;
};

const SEALED_ENGULF: SimEvent = {
  type: "Engulfed",
  swarmId: "s2",
  germId: "p1",
  wall: "sealed",
};
const LEAKY_ENGULF: SimEvent = {
  type: "Engulfed",
  swarmId: "s1",
  germId: "p2",
  wall: "leaky",
};

describe("the catalogue", () => {
  it("has one entry per mechanic", () => {
    const ids = COACH_CATALOGUE.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("pickSwarm", () => {
  it("shows when the first fight starts, with Tap or Click as asked", () => {
    expect(textOf(START_COACH, input(A()))).toBe(COACH_COPY.pickSwarm("Tap"));
    expect(textOf(START_COACH, input(A(), {}, { pointer: "click" }))).toBe(
      COACH_COPY.pickSwarm("Click"),
    );
  });
  it("is done once a swarm is selected, and stays done", () => {
    const sel = input(A(), { selected: "s1" });
    let s = advanceCoach(START_COACH, input(A()));
    expect(s.shownOn.pickSwarm).toBe(1);
    s = advanceCoach(s, sel);
    expect(s.seen).toContain("pickSwarm");
    expect(idOf(s, input(A()))).not.toBe("pickSwarm");
  });
});

describe("giveOrder", () => {
  const s = seenState("pickSwarm");
  it("names the germ in reach when the picked swarm can swallow one", () => {
    const i = input(A(), { selected: "s1" });
    expect(textOf(s, i)).toBe(COACH_COPY.swallow("Tap", germName("strep")));
  });
  it("points at the bright tiles when no germ is in reach", () => {
    const i = input(A(), { selected: "s3" });
    expect(textOf(s, i)).toBe(COACH_COPY.brightTiles("Tap"));
  });
  it("does not show with no selection, or once the swarm has an order", () => {
    expect(idOf(s, input(A()))).toBeNull();
    const b = A();
    const i = input(b, { selected: "s1", orders: [engulfStrep(b)] });
    expect(idOf(s, i)).not.toBe("giveOrder");
  });
  it("is done by a queued order, whichever text it showed", () => {
    const b = A();
    let st = advanceCoach(s, input(b, { selected: "s3" }));
    expect(st.shownOn.giveOrder).toBe(1);
    st = advanceCoach(
      st,
      input(b, {
        selected: "s3",
        orders: [{ type: "move", swarmId: "s3", to: { x: 5, y: 5 } }],
      }),
    );
    expect(st.seen).toContain("giveOrder");
    expect(idOf(st, input(b, { selected: "s1" }))).toBeNull();
  });
});

describe("playTurn", () => {
  const s = seenState("pickSwarm", "giveOrder");
  it("shows when an order is queued, pointing at Play Turn", () => {
    const b = A();
    const m = coachMark(s, input(b, { orders: [engulfStrep(b)] }));
    expect(m).toEqual({
      id: "playTurn",
      text: COACH_COPY.playTurn,
      target: "endTurn",
    });
  });
  it("does not show with no order", () => {
    expect(idOf(s, input(A()))).toBeNull();
  });
  it("is done when the turn ends", () => {
    const b = A();
    let st = advanceCoach(s, input(b, { orders: [engulfStrep(b)] }));
    expect(st.shownOn.playTurn).toBe(1);
    st = advanceCoach(st, input(afterTurn1(b).state));
    expect(st.seen).toContain("playTurn");
  });
  it("is satisfied by ending turn 1 with no orders", () => {
    const st = advanceCoach(seenState("pickSwarm"), input(after(A(), 1)));
    expect(st.seen).toContain("playTurn");
  });
});

describe("telegraph", () => {
  const s = seenState("pickSwarm", "giveOrder", "playTurn", "heat");
  it("shows on turn 2 planning, with a prefix when a germ was killed", () => {
    const r = afterTurn1(A());
    expect(r.state.turn).toBe(2);
    const i = input(r.state, {}, { events: r.events });
    expect(textOf(s, i)).toBe(COACH_COPY.telegraph(true));
  });
  it("has no prefix when nothing was killed", () => {
    const r = resolveTurn(A(), []);
    const i = input(r.state, {}, { events: r.events });
    expect(textOf(s, i)).toBe(COACH_COPY.telegraph(false));
    expect(COACH_COPY.telegraph(true)).not.toBe(COACH_COPY.telegraph(false));
  });
  it("does not show on turn 1, or after an order or Got it", () => {
    expect(idOf(s, input(A()))).toBeNull();
    const r = afterTurn1(A());
    let st = advanceCoach(s, input(r.state, {}, { events: r.events }));
    expect(st.shownOn.telegraph).toBe(2);
    expect(idOf(dismissCoach(st, "telegraph"), input(r.state))).toBeNull();
    st = advanceCoach(
      st,
      input(r.state, { orders: [{ type: "hold", swarmId: "s2" }] }),
    );
    expect(st.seen).toContain("telegraph");
  });
});

describe("shell", () => {
  const s = seenState("pickSwarm", "giveOrder", "playTurn");
  it("shows after a playback in which a shelled germ was swallowed, ahead of telegraph", () => {
    const r = afterTurn1(A());
    const i = input(r.state, {}, { events: [LEAKY_ENGULF, SEALED_ENGULF] });
    expect(coachMark(s, i)).toMatchObject({
      id: "shell",
      text: COACH_COPY.shell,
    });
  });
  it("does not show when only a germ without a shell was swallowed", () => {
    const r = afterTurn1(A());
    expect(idOf(s, input(r.state, {}, { events: [LEAKY_ENGULF] }))).toBe(
      "telegraph",
    );
  });
  it("is done by Got it or an order, then telegraph follows", () => {
    const r = afterTurn1(A());
    const i = input(r.state, {}, { events: [SEALED_ENGULF] });
    expect(idOf(dismissCoach(s, "shell"), i)).toBe("telegraph");
  });
});

describe("tryShell", () => {
  const s = seenState(
    "pickSwarm",
    "giveOrder",
    "playTurn",
    "telegraph",
    "heat",
  );
  const turn3 = () => after(A(), 2);
  it("shows at the start of turn 3 if nothing shelled was swallowed", () => {
    expect(turn3().turn).toBe(3);
    expect(textOf(s, input(turn3()))).toBe(
      COACH_COPY.tryShell(germName("aspergillus")),
    );
  });
  it("does not show before turn 3", () => {
    expect(idOf(s, input(after(A(), 1)))).toBeNull();
  });
  it("does not show once a shelled germ was swallowed, and is done by that", () => {
    expect(idOf(s, input(turn3(), {}, { events: [SEALED_ENGULF] }))).toBe(
      "shell",
    );
    expect(idOf({ ...s, swallowed: true }, input(turn3()))).not.toBe(
      "tryShell",
    );
    let st = advanceCoach(s, input(turn3()));
    expect(st.shownOn.tryShell).toBe(3);
    st = advanceCoach(st, input(turn3(), {}, { events: [SEALED_ENGULF] }));
    expect(st.seen).toContain("tryShell");
    expect(st.swallowed).toBe(true);
  });
  it("remembers a swallow from an earlier playback", () => {
    const st = advanceCoach(
      START_COACH,
      input(turn3(), {}, { events: [SEALED_ENGULF] }),
    );
    expect(st.swallowed).toBe(true);
    const seen = seenState(
      "pickSwarm",
      "giveOrder",
      "playTurn",
      "telegraph",
      "shell",
    );
    expect(idOf(seen, input(turn3()))).toBe("tryShell");
    expect(idOf({ ...seen, swallowed: true }, input(turn3()))).not.toBe(
      "tryShell",
    );
  });
});

describe("medication", () => {
  const s = seenState(...BASICS);
  it("shows when a fight has the medication glow", () => {
    expect(textOf(s, input(B()))).toBe(COACH_COPY.medication);
  });
  it("does not show without medication", () => {
    expect(A().meds.glow).toBe(0);
    expect(idOf(s, input(after(A(), 2)))).not.toBe("medication");
  });
  it("is done by a selection, and not shown again", () => {
    let st = advanceCoach(s, input(B()));
    st = advanceCoach(st, input(B(), { selected: "s1" }));
    expect(st.seen).toContain("medication");
  });
  it("is done by Got it", () => {
    expect(idOf(dismissCoach(s, "medication"), input(B()))).toBe("charge");
  });
});

describe("charge", () => {
  const s = seenState(...BASICS, "medication");
  it("shows once medication is done and a charge is available, pointing at the chip", () => {
    expect(coachMark(s, input(B()))).toEqual({
      id: "charge",
      text: COACH_COPY.charge("Tap", CHARGE_BUTTON.antifungal),
      target: "antifungal",
    });
  });
  it("does not show with no charges", () => {
    const b = B();
    const none = {
      ...b,
      meds: {
        ...b.meds,
        charges: { antibacterial: 0, antifungal: 0, strong: 0 },
      },
    };
    expect(idOf(s, input(none))).toBe("stall");
  });
  it("waits for medication", () => {
    expect(idOf(seenState(...BASICS), input(B()))).toBe("medication");
  });
  it("is done by picking any charge, the antibacterial too", () => {
    let st = advanceCoach(s, input(B()));
    expect(st.shownOn.charge).toBe(1);
    st = advanceCoach(st, input(B(), { charge: "antibacterial" }));
    expect(st.seen).toContain("charge");
  });
});

describe("placeCharge", () => {
  const s = seenState(...BASICS, "medication", "charge");
  it("shows when the antifungal is picked, naming the germ it can finish", () => {
    expect(textOf(s, input(B(), { charge: "antifungal" }))).toBe(
      COACH_COPY.placeCharge("Tap", germName("aspergillus")),
    );
  });
  it("does not show for the antibacterial or with no charge picked", () => {
    expect(idOf(s, input(B(), { charge: "antibacterial" }))).not.toBe(
      "placeCharge",
    );
    expect(idOf(s, input(B()))).not.toBe("placeCharge");
  });
  it("is done by a queued charge order", () => {
    const b = B();
    let st = advanceCoach(s, input(b, { charge: "antifungal" }));
    expect(st.shownOn.placeCharge).toBe(1);
    st = advanceCoach(
      st,
      input(b, {
        chargeOrder: {
          type: "charge",
          charge: "antifungal",
          target: "germ",
          germId: "p1",
        },
      }),
    );
    expect(st.seen).toContain("placeCharge");
  });
});

describe("stall", () => {
  const s = seenState(...BASICS, "medication", "charge", "placeCharge");
  it("shows in the first planning phase with a stall mark", () => {
    expect(B().intents.some((x) => x.type === "stall")).toBe(true);
    expect(textOf(s, input(B()))).toBe(COACH_COPY.stall);
  });
  it("does not show with no stall mark", () => {
    const b = {
      ...B(),
      intents: B().intents.filter((x) => x.type !== "stall"),
    };
    expect(idOf(s, input(b))).toBeNull();
  });
  it("is done by Got it or the next turn", () => {
    const b = B();
    let st = advanceCoach(s, input(b));
    expect(st.shownOn.stall).toBe(1);
    expect(idOf(dismissCoach(st, "stall"), input(b))).toBeNull();
    st = advanceCoach(st, input({ ...b, turn: 2 }));
    expect(st.seen).toContain("stall");
  });
});

describe("incoming", () => {
  const s = seenState(...BASICS, "medication", "charge", "stall", "heat");
  const turn3 = () => after(B(), 2);
  it("shows in the first planning phase with an incoming ring", () => {
    expect(textOf(s, input(turn3()))).toBe(COACH_COPY.incoming);
  });
  it("does not show with no ring", () => {
    expect(idOf(s, input(after(B(), 1)))).toBeNull();
  });
  it("shows on a board without medication too", () => {
    expect(idOf(s, input(after(A(), 2)))).toBe("incoming");
  });
  it("is done by Got it or the next turn", () => {
    let st = advanceCoach(s, input(turn3()));
    expect(st.shownOn.incoming).toBe(3);
    st = advanceCoach(st, input({ ...turn3(), turn: 4 }));
    expect(st.seen).toContain("incoming");
  });
});

describe("shellMedicine", () => {
  const s = seenState(
    ...BASICS,
    "medication",
    "charge",
    "stall",
    "incoming",
    "heat",
  );
  it("shows after a playback in which a shelled germ was swallowed with medication", () => {
    const r = resolveTurn(B(), []);
    expect(textOf(s, input(r.state, {}, { events: [SEALED_ENGULF] }))).toBe(
      COACH_COPY.shellMedicine,
    );
  });
  it("does not show for a germ without a shell, or without medication", () => {
    const r = resolveTurn(B(), []);
    expect(idOf(s, input(r.state, {}, { events: [LEAKY_ENGULF] }))).toBeNull();
    expect(
      idOf(s, input(after(A(), 1), {}, { events: [SEALED_ENGULF] })),
    ).toBeNull();
  });
  it("follows the shell mark when neither has been seen", () => {
    const r = resolveTurn(B(), []);
    const i = input(r.state, {}, { events: [SEALED_ENGULF] });
    const st = seenState(
      "pickSwarm",
      "giveOrder",
      "playTurn",
      "telegraph",
      "medication",
      "charge",
      "stall",
      "incoming",
    );
    expect(idOf(st, i)).toBe("shell");
    expect(idOf(dismissCoach(st, "shell"), i)).toBe("shellMedicine");
  });
  it("is done by Got it or an order", () => {
    const r = resolveTurn(B(), []);
    const i = input(r.state, {}, { events: [SEALED_ENGULF] });
    let st = advanceCoach(s, i);
    expect(st.shownOn.shellMedicine).toBe(2);
    st = advanceCoach(st, {
      ...i,
      ui: { ...NO_UI, orders: [{ type: "hold", swarmId: "s1" }] },
    });
    expect(st.seen).toContain("shellMedicine");
    expect(idOf(dismissCoach(s, "shellMedicine"), i)).toBeNull();
  });
});

/** Every mark but these, seen: so only these can show. */
const allSeenBut = (...unseen: CoachMarkId[]): CoachState =>
  seenState(
    ...COACH_CATALOGUE.map((m) => m.id).filter((id) => !unseen.includes(id)),
  );

/** The board with no heat on any tile. */
const cool = (b: BattleState): BattleState => ({
  ...b,
  board: {
    ...b.board,
    tiles: b.board.tiles.map((t) => ({ ...t, inflammation: 0 })),
  },
});

/** The board with s1 carrying a shelled mold it cannot finish. */
const loadedS1 = (b: BattleState, busyTurns = 0): BattleState => ({
  ...b,
  swarms: b.swarms.map((s) =>
    s.id === "s1"
      ? { ...s, load: [{ kind: "aspergillus", size: 2 }], busyTurns }
      : s,
  ),
});

describe("wallOff", () => {
  const s = allSeenBut("wallOff");
  it("shows when a loaded swarm is picked, pointing at Wall off", () => {
    expect(coachMark(s, input(loadedS1(B()), { selected: "s1" }))).toEqual({
      id: "wallOff",
      text: COACH_COPY.wallOff("Tap"),
      target: "wallOff",
    });
    expect(
      textOf(s, input(loadedS1(B()), { selected: "s1" }, { pointer: "click" })),
    ).toBe(COACH_COPY.wallOff("Click"));
  });
  it("does not show where the battle bar offers no Wall off", () => {
    expect(
      idOf(
        s,
        input(loadedS1(B()), { selected: "s1" }, { wallOffOffered: false }),
      ),
    ).toBeNull();
  });
  it("does not show for an empty, busy or unpicked swarm", () => {
    expect(idOf(s, input(B(), { selected: "s1" }))).toBeNull();
    expect(idOf(s, input(loadedS1(B(), 1), { selected: "s1" }))).toBeNull();
    expect(idOf(s, input(loadedS1(B())))).toBeNull();
  });
  it("is done by an order for the swarm", () => {
    const b = loadedS1(B());
    let st = advanceCoach(s, input(b, { selected: "s1" }));
    expect(st.shownOn.wallOff).toBe(1);
    st = advanceCoach(
      st,
      input(b, {
        selected: "s1",
        orders: [{ type: "wallOff", swarmId: "s1" }],
      }),
    );
    expect(st.seen).toContain("wallOff");
  });
});

describe("heat", () => {
  const s = allSeenBut("heat");
  const hot = (b: BattleState): BattleState => {
    const c = cool(b);
    const tiles = [...c.board.tiles];
    tiles[0] = { inflammation: 1 };
    return { ...c, board: { ...c.board, tiles } };
  };
  it("shows when a tile is hot", () => {
    expect(textOf(s, input(hot(B())))).toBe(COACH_COPY.heat);
    expect(idOf(s, input(hot(A())))).toBe("heat");
  });
  it("does not show with no heat on the board", () => {
    expect(idOf(s, input(cool(B())))).toBeNull();
  });
  it("comes after the marks a new player needs first", () => {
    expect(idOf(START_COACH, input(hot(A())))).toBe("pickSwarm");
  });
  it("is done by Got it or the next turn", () => {
    const b = hot(B());
    let st = advanceCoach(s, input(b));
    expect(st.shownOn.heat).toBe(1);
    st = advanceCoach(st, input({ ...b, turn: 2 }));
    expect(st.seen).toContain("heat");
    expect(idOf(dismissCoach(s, "heat"), input(b))).toBeNull();
  });
});

describe("hiddenGerm", () => {
  const s = allSeenBut("hiddenGerm");
  const REVEALED: SimEvent = {
    type: "Revealed",
    germId: "p9",
    at: { x: 2, y: 2 },
    kind: "staph",
    size: 1,
    swarmId: "s2",
  };
  it("shows right after a playback in which a hidden germ came into view", () => {
    expect(textOf(s, input(B(), {}, { events: [REVEALED] }))).toBe(
      COACH_COPY.hiddenGerm,
    );
  });
  it("does not show without one", () => {
    expect(idOf(s, input(B(), {}, { events: [LEAKY_ENGULF] }))).toBeNull();
  });
  it("is done by Got it or an order", () => {
    const i = input(B(), {}, { events: [REVEALED] });
    let st = advanceCoach(s, i);
    expect(st.shownOn.hiddenGerm).toBe(1);
    st = advanceCoach(st, {
      ...i,
      ui: { ...NO_UI, orders: [{ type: "hold", swarmId: "s1" }] },
    });
    expect(st.seen).toContain("hiddenGerm");
    expect(idOf(dismissCoach(s, "hiddenGerm"), i)).toBeNull();
  });
});

describe("the retire rule", () => {
  it("retires a mark after two turns on screen, and it never comes back", () => {
    let b = A();
    let st = advanceCoach(START_COACH, input(b));
    expect(idOf(st, input(b))).toBe("pickSwarm");
    b = resolveTurn(b, []).state; // turn 2: one turn on screen so far
    st = advanceCoach(st, input(b));
    expect(st.seen).not.toContain("pickSwarm");
    b = resolveTurn(b, []).state; // turn 3: two turns have passed
    st = advanceCoach(st, input(b));
    expect(st.seen).toContain("pickSwarm");
    expect(idOf(st, input(b))).not.toBe("pickSwarm");
  });
  it("counts a restarted fight's turns afresh", () => {
    const st = advanceCoach(
      { ...START_COACH, shownOn: { pickSwarm: 3 } },
      input(A()),
    );
    expect(st.shownOn.pickSwarm).toBe(1);
    expect(st.seen).not.toContain("pickSwarm");
  });
});

describe("startFight", () => {
  it("a mark left showing in one fight is not retired early in the next", () => {
    // pickSwarm showed on turn 1 of a fight the player left at turn 2.
    let st = advanceCoach(START_COACH, input(A()));
    expect(st.shownOn.pickSwarm).toBe(1);
    st = startFight(st);
    // The next fight reaches turn 3 before the mark is first in line again: it shows, not retires.
    const b = after(B(), 2);
    st = advanceCoach(st, input(b));
    expect(st.seen).not.toContain("pickSwarm");
    expect(idOf(st, input(b))).toBe("pickSwarm");
  });
  it("keeps the seen marks", () => {
    const st = startFight(seenState("pickSwarm"));
    expect(st.seen).toEqual(["pickSwarm"]);
  });
});

describe("the coach's switch", () => {
  it("is on by default", () => {
    expect(START_COACH.on).toBe(true);
  });
  it("shows no mark while it is off, and the same mark once it is back on", () => {
    const off = setCoachOn(START_COACH, false);
    expect(idOf(off, input(A()))).toBeNull();
    expect(advanceCoach(off, input(A())).shownOn).toEqual({});
    expect(idOf(setCoachOn(off, true), input(A()))).toBe("pickSwarm");
  });
  it("does not retire a mark while it is off: turned back on later, the mark shows", () => {
    // pickSwarm showed on turn 1, then the coach went off for two turns.
    let st = advanceCoach(START_COACH, input(A()));
    expect(st.shownOn.pickSwarm).toBe(1);
    st = setCoachOn(st, false);
    const later = after(A(), 2);
    st = advanceCoach(st, input(later));
    expect(st.seen).not.toContain("pickSwarm");
    st = advanceCoach(setCoachOn(st, true), input(later));
    expect(st.seen).not.toContain("pickSwarm");
    expect(idOf(st, input(later))).toBe("pickSwarm");
  });
  it("keeps the seen marks when turned off and on", () => {
    const st = setCoachOn(setCoachOn(seenState("pickSwarm"), false), true);
    expect(st.seen).toEqual(["pickSwarm"]);
  });
});

describe("restartCoach", () => {
  it("lets every mark show again, and turns the coach on", () => {
    const st = restartCoach();
    expect(st).toEqual(START_COACH);
    expect(st.on).toBe(true);
    expect(idOf(st, input(A()))).toBe("pickSwarm");
  });
});

describe("one coach for the session", () => {
  it("a mark seen in one fight does not show in the next, or when a fight starts over", () => {
    let st = advanceCoach(START_COACH, input(A()));
    st = advanceCoach(st, input(A(), { selected: "s1" }));
    expect(st.seen).toContain("pickSwarm");
    // Starting part A over, then part B, then an Arc 2 fight: the coach state carries on.
    for (const next of [A(), B(), arc2()])
      expect(idOf(st, input(next))).not.toBe("pickSwarm");
  });
  it("keeps finished marks finished across a restart", () => {
    const st = seenState("pickSwarm", "giveOrder", "playTurn");
    expect(idOf(st, input(A()))).toBeNull();
  });
  it("a first part B fight (part A skipped) starts with the basics", () => {
    expect(idOf(START_COACH, input(B()))).toBe("pickSwarm");
    expect(idOf(seenState("pickSwarm"), input(B(), { selected: "s1" }))).toBe(
      "giveOrder",
    );
  });
  it("a first Arc 2 fight starts with the basics, then the medication", () => {
    const b = arc2();
    expect(b.turn).toBe(1);
    expect(idOf(START_COACH, input(b))).toBe("pickSwarm");
    expect(idOf(seenState(...BASICS), input(b))).toBe("medication");
  });
});

describe("no mark while placing, while the turn plays or when the fight is over", () => {
  it("is none while placing, in playback and over", () => {
    for (const mode of ["placing", "playback", "over"] as const) {
      expect(coachMark(START_COACH, input(A(), {}, { mode }))).toBeNull();
      expect(coachMark(START_COACH, input(B(), {}, { mode }))).toBeNull();
    }
  });
  it("is back when planning resumes", () => {
    expect(idOf(START_COACH, input(A()))).toBe("pickSwarm");
  });
  it("records nothing while hidden", () => {
    const st = advanceCoach(START_COACH, input(A(), {}, { mode: "playback" }));
    expect(st.shownOn).toEqual({});
  });
});

describe("the real tutorial boards", () => {
  it("part A turn 1 opens on picking, then the strep, then Play Turn after the order", () => {
    const b = A();
    let st = advanceCoach(START_COACH, input(b));
    expect(coachMark(st, input(b))?.id).toBe("pickSwarm");
    const sel = input(b, { selected: "s1" });
    st = advanceCoach(st, sel);
    expect(coachMark(st, sel)).toMatchObject({
      id: "giveOrder",
      text: COACH_COPY.swallow("Tap", germName("strep")),
    });
    const ordered = input(b, { selected: "s1", orders: [engulfStrep(b)] });
    st = advanceCoach(st, ordered);
    expect(coachMark(st, ordered)?.id).toBe("playTurn");
    const next = afterTurn1(b);
    const t2 = input(next.state, {}, { events: next.events });
    st = advanceCoach(st, t2);
    expect(coachMark(st, t2)?.text).toBe(COACH_COPY.telegraph(true));
  });
  it("part B turn 1, after part A, opens on the medication, then the charge, its target and the stall", () => {
    const b = B();
    expect(b.intents.some((x) => x.type === "stall" && x.germId === "p1")).toBe(
      true,
    );
    let st = advanceCoach(seenState(...BASICS), input(b));
    expect(coachMark(st, input(b))?.id).toBe("medication");
    st = dismissCoach(st, "medication");
    expect(coachMark(st, input(b))?.id).toBe("charge");
    const picked = input(b, { charge: "antifungal" });
    st = advanceCoach(st, picked);
    expect(coachMark(st, picked)?.id).toBe("placeCharge");
    const queued = input(b, {
      chargeOrder: {
        type: "charge",
        charge: "antifungal",
        target: "germ",
        germId: "p1",
      },
    });
    st = advanceCoach(st, queued);
    expect(coachMark(st, queued)?.id).toBe("stall");
  });
});

describe("coachMode", () => {
  it("is planning only when not placing, not playing and not over", () => {
    expect(coachMode(false, false, false)).toBe("planning");
    expect(coachMode(true, false, false)).toBe("playback");
    expect(coachMode(false, true, false)).toBe("over");
    expect(coachMode(true, true, false)).toBe("playback");
    expect(coachMode(false, false, true)).toBe("placing");
  });
});

describe("COACH_COPY, Zoreo's lines", () => {
  // Every line with its longest arguments: the longest germ names, every charge button, both verbs.
  const lines = (["Tap", "Click"] as const).flatMap((v) => [
    COACH_COPY.pickSwarm(v),
    COACH_COPY.brightTiles(v),
    COACH_COPY.swallow(v, germName("aspergillus")),
    COACH_COPY.playTurn,
    COACH_COPY.shell,
    COACH_COPY.telegraph(true),
    COACH_COPY.telegraph(false),
    COACH_COPY.tryShell(germName("aspergillus")),
    COACH_COPY.medication,
    ...Object.values(CHARGE_BUTTON).map((b) => COACH_COPY.charge(v, b)),
    COACH_COPY.placeCharge(v, germName("aspergillus")),
    COACH_COPY.stall,
    COACH_COPY.incoming,
    COACH_COPY.shellMedicine,
  ]);

  it("fits the bubble beside Zoreo on a phone: 90 characters at most", () => {
    for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(90);
  });

  it('says "disease", never "character"', () => {
    for (const line of lines) expect(line).not.toMatch(/character/i);
  });
});
