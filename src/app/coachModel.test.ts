import { describe, expect, it } from "vitest";
import { germName } from "../sim/germNames";
import { BOTS, nearestPlacement, planFromBots } from "../sim/battle/bots";
import { battleStatus } from "../sim/battle/outcome";
import { placeSwarms } from "../sim/battle/placement";
import { TUTORIAL_PLACEMENT } from "../sim/battle/testSupport";
import { inflammationPreview, resolveTurn } from "../sim/battle/resolve";
import { GERM_KIND_IDS } from "../sim/germs";
import { PARAMS } from "../sim/params";
import { rngFromSeed } from "../sim/rng";
import { loadScenario, TUTORIAL_SEED } from "../sim/scenarios";
import type { BattleState, Order, SimEvent } from "../sim/types";
import {
  advanceCoach,
  canRepeat,
  closeMark,
  COACH_CATALOGUE,
  COACH_COPY,
  coachMark,
  coachMode,
  dismissCoach,
  repeatMark,
  restartCoach,
  setCoachOn,
  shownMark,
  START_COACH,
  startFight,
  type CoachInput,
  type CoachMarkId,
  type CoachState,
} from "./coachModel";
import { BATTLE_STATUS_COPY } from "./battleModel";
import { CHARGE_BUTTON, orderTargets, type OrderUi } from "./controller";
import { italicRuns, plainText } from "../ui/italics";

/**
 * Arc 1's two boards at turn 1, swarms placed: part A has no medication, part B has the glow and
 * charges.
 */
const placedTutorial = (part: "tutorial-a" | "tutorial-b") =>
  placeSwarms(
    loadScenario(part, TUTORIAL_SEED) as BattleState,
    TUTORIAL_PLACEMENT,
  ).state;
const A = () => placedTutorial("tutorial-a");
const B = () => placedTutorial("tutorial-b");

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
  unplaced: 0,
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
  const strep = b.germs.find((p) => p.kind === "strep")!.id;
  const t = orderTargets(b, { ...NO_UI, selected: "s1" }).find(
    (x) => x.germId === strep,
  )!;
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

describe("Arc 1's fights", () => {
  // Either part can be the first fight a player sees: part B is reachable on its own.
  it.each(["tutorial-a", "tutorial-b"] as const)(
    "%s opens with placement and the vessels mark, then picking once the swarms are in",
    (part) => {
      const start = loadScenario(part, TUTORIAL_SEED) as BattleState;
      expect(start.placing).toBe(true);
      const opening = input(
        start,
        {},
        { mode: "placing", unplaced: PARAMS.swarmCount },
      );
      expect(textOf(START_COACH, opening)).toBe(COACH_COPY.vessels("Tap"));
      const s = seenState("vessels", "placeSwarm", "pickUp", "placeButton");
      expect(textOf(s, input(placedTutorial(part)))).toBe(
        COACH_COPY.pickSwarm("Tap", { hello: false, explain: false }),
      );
    },
  );
  it("shows the big germ mark in part A after the telegraph and heat, once the mold has grown to big germ size", () => {
    const r = resolveTurn(A(), []);
    expect(r.state.germs.find((p) => p.id === "p1")?.size).toBe(
      r.state.settings.bigGermSize,
    );
    const i = input(r.state, {}, { events: r.events });
    const s = seenState("pickSwarm", "giveOrder", "playTurn");
    expect(idOf(s, i)).toBe("telegraph");
    expect(
      idOf(
        seenState("pickSwarm", "giveOrder", "playTurn", "telegraph", "heat"),
        i,
      ),
    ).toBe("bigGerm");
  });
  it("shows a new player the heat mark before the first fight ends, while a tile is hot (#120)", () => {
    const start = loadScenario("tutorial-a", TUTORIAL_SEED) as BattleState;
    let coach = startFight(START_COACH);
    const shown: { id: CoachMarkId; hot: boolean }[] = [];
    // The player closes no mark: each goes away only by what they do next.
    const see = (i: CoachInput) => {
      coach = advanceCoach(coach, i);
      const mark = coachMark(coach, i);
      if (mark) shown.push({ id: mark.id, hot: isHot(i.battle) });
    };
    for (let unplaced = PARAMS.swarmCount; unplaced >= 0; unplaced--)
      see(input(start, {}, { mode: "placing", unplaced }));
    let battle = A();
    let events: readonly SimEvent[] = [];
    const player = planFromBots(BOTS.careful!);
    const rng = { state: rngFromSeed(TUTORIAL_SEED) };
    while (!battleStatus(battle).over) {
      const over = { events, wallOffOffered: false };
      const { orders } = player.planTurn(battle, rng);
      see(input(battle, {}, over));
      orders.forEach((o, n) => {
        const before = orders.slice(0, n);
        see(input(battle, { orders: before, selected: o.swarmId }, over));
        see(input(battle, { orders: orders.slice(0, n + 1) }, over));
      });
      ({ state: battle, events } = resolveTurn(battle, orders));
    }
    const heat = shown.filter((m) => m.id === "heat");
    expect(heat.length).toBeGreaterThan(0);
    expect(heat.every((m) => m.hot)).toBe(true);
    const ids = shown.map((m) => m.id);
    const beforeHeat = ids.slice(0, ids.indexOf("heat"));
    expect(beforeHeat).toEqual(
      expect.arrayContaining([
        "vessels",
        "placeSwarm",
        "placeButton",
        "pickSwarm",
        "giveOrder",
        "playTurn",
        "telegraph",
        "shell",
      ]),
    );
  });
});

describe("pickSwarm", () => {
  it("shows when the first fight starts, with Tap or Click as asked", () => {
    expect(textOf(START_COACH, input(A()))).toBe(
      COACH_COPY.pickSwarm("Tap", { hello: true, explain: true }),
    );
    expect(textOf(START_COACH, input(A(), {}, { pointer: "click" }))).toBe(
      COACH_COPY.pickSwarm("Click", { hello: true, explain: true }),
    );
  });
  it("leaves out Zoreo's hello when he already said it while the swarms were placed", () => {
    expect(textOf(seenState("vessels", "placeSwarm"), input(arc2()))).toBe(
      COACH_COPY.pickSwarm("Tap", { hello: false, explain: false }),
    );
  });
  it("explains a swarm, with its picture, unless the placeSwarm mark already did", () => {
    const explains = (s: CoachState) =>
      textOf(s, input(arc2()))?.includes("[swarm]");
    expect(explains(START_COACH)).toBe(true);
    // The hello was said, but the fight went on before a swarm was explained.
    expect(explains(seenState("vessels"))).toBe(true);
    expect(explains(seenState("vessels", "placeSwarm"))).toBe(false);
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
    expect(textOf(s, i)).toBe(COACH_COPY.swallow("Tap", "strep"));
  });
  it("names, describes and pictures the germ, for every germ kind", () => {
    const lines = {
      strep:
        "Ooh, Streptococcus! That's a round bacterium with no shell. Tap it to swallow it.",
      staph:
        "Ooh, Staphylococcus! That's a round bacterium in a shell. Tap it to swallow it.",
      burkholderia:
        "Ooh, Burkholderia! That's a rod-shaped bacterium in a shell, found in soil and muddy water. Tap it to swallow it.",
      aspergillus:
        "Ooh, Aspergillus! That's a mold in a shell, found in soil and compost. Tap it to swallow it.",
    };
    expect(Object.keys(lines).sort()).toEqual([...GERM_KIND_IDS].sort());
    for (const kind of GERM_KIND_IDS) {
      const b = A();
      const germs = b.germs.map((g) => ({ ...g, kind }));
      const text = textOf(s, input({ ...b, germs }, { selected: "s1" }))!;
      expect(plainText(text)).toBe(lines[kind]);
      const runs = italicRuns(text);
      const picture = runs.findIndex((r) => r.icon);
      expect(runs[picture]!.icon).toBe(kind);
      expect(runs[picture - 1]).toEqual({ text: germName(kind), italic: true });
    }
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
        orders: [{ type: "move", swarmId: "s3", to: { x: 5, y: 4 } }],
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
  const s = seenState("pickSwarm", "giveOrder", "playTurn", "bigGerm", "heat");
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
  it("does not show when no germ on the board telegraphs anything (playtest, #99)", () => {
    const r = afterTurn1(A());
    const empty = { ...r.state, germs: [], intents: [] };
    expect(idOf(s, input(empty))).toBeNull();
  });
  it("shows on a later turn when turn 2 was skipped or had nothing to show", () => {
    const turn3 = after(A(), 2);
    expect(turn3.turn).toBe(3);
    expect(idOf(s, input(turn3))).toBe("telegraph");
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
    "bigGerm",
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
      "heat",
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
  it("does not show while a charge set on the stalled germ hides its pause sign (playtest, #99)", () => {
    const b = B();
    const stalled = b.intents.find((x) => x.type === "stall")!.germId;
    const i = input(b, {
      charge: "antifungal",
      chargeOrder: {
        type: "charge",
        charge: "antifungal",
        target: "germ",
        germId: stalled,
      },
    });
    expect(idOf(s, i)).not.toBe("stall");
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
  const s = seenState(
    ...BASICS,
    "medication",
    "charge",
    "stall",
    "bigGerm",
    "heat",
  );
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
    "bigGerm",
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
      "heat",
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

const isHot = (b: BattleState) => b.board.tiles.some((t) => t.inflammation > 0);

/** The board with no heat on any tile. */
const cool = (b: BattleState): BattleState => ({
  ...b,
  board: {
    ...b.board,
    tiles: b.board.tiles.map((t) => ({ ...t, inflammation: 0 })),
  },
});

/** The board with s1 carrying a shelled mold it cannot finish. */
/** s1 loaded, where the player may still order a wall-off (as before #112). */
const loadedS1 = (b: BattleState, busyTurns = 0): BattleState => ({
  ...b,
  settings: { ...b.settings, wallOffOrder: true },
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
  it("does not show where only the body walls off (#112)", () => {
    const b = loadedS1(B());
    const bodyOnly = { ...b, settings: { ...b.settings, wallOffOrder: false } };
    expect(idOf(s, input(bodyOnly, { selected: "s1" }))).toBeNull();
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
  it("comes right after the telegraph, ahead of the marks about single germs (#120)", () => {
    // Turn 2, after a shelled swallow and a germ growing: a mark from each side of heat is due.
    const r = resolveTurn(A(), []);
    const i = input(hot(r.state), {}, { events: [...r.events, SEALED_ENGULF] });
    let st = seenState("pickSwarm", "giveOrder", "playTurn");
    for (const id of ["shell", "telegraph", "heat", "bigGerm"] as const) {
      expect(idOf(st, i)).toBe(id);
      st = dismissCoach(st, id);
    }
  });
  it("names the Tissue meter by the meter's own label", () => {
    expect(COACH_COPY.heat).toContain(
      `your ${BATTLE_STATUS_COPY.tissue.label} meter`,
    );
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

describe("heatForecast", () => {
  const s = allSeenBut("heatForecast");
  // A loaded swarm holding heats its tile: the order shows a corner flame there.
  const HOLD_S1: Order = { type: "hold", swarmId: "s1" };
  const flaming = () => loadedS1(cool(B()));
  it("shows once a pending order puts a flame on a tile", () => {
    expect(
      inflammationPreview(flaming(), [HOLD_S1]).rising.length,
    ).toBeGreaterThan(0);
    expect(textOf(s, input(flaming(), { orders: [HOLD_S1] }))).toBe(
      COACH_COPY.heatForecast,
    );
  });
  it("does not show with no order, as no flame shows then", () => {
    expect(idOf(s, input(flaming()))).toBeNull();
  });
  it("does not show when the orders heat nothing", () => {
    // No germ and no load: nothing on the board can heat a tile this turn.
    const calm = { ...cool(B()), germs: [], intents: [], arrivals: [] };
    const orders: Order[] = [{ type: "hold", swarmId: "s3" }];
    expect(inflammationPreview(calm, orders).rising).toEqual([]);
    expect(idOf(s, input(calm, { orders }))).toBeNull();
  });
  it("shows for a flame on a door a group lands on, drawn over its incoming ring (retest, #99)", () => {
    // Part B turn 3 as played: no germ left, a mold due at the door this turn, one swarm moving.
    const b: BattleState = {
      ...cool(after(B(), 2)),
      germs: [],
      intents: [],
    };
    const door = b.arrivals.find((a) => a.turn === b.turn)!.door;
    const orders: Order[] = [
      { type: "move", swarmId: "s2", to: { x: 3, y: 2 } },
    ];
    expect(inflammationPreview(b, orders).rising.map((r) => r.at)).toEqual([
      door,
    ]);
    expect(idOf(s, input(b, { orders }))).toBe("heatForecast");
  });
  it("is done by Got it or the next turn", () => {
    const i = input(flaming(), { orders: [HOLD_S1] });
    let st = advanceCoach(s, i);
    expect(st.shownOn.heatForecast).toBe(1);
    st = advanceCoach(st, input({ ...flaming(), turn: 2 }));
    expect(st.seen).toContain("heatForecast");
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

/** Arc 2's big strep (p3, size 3), engulfed by `swarms` from either side. */
const onBigStrep = (...swarms: ("s1" | "s2")[]): Order[] =>
  swarms.map((swarmId) => ({
    type: "engulf",
    swarmId,
    germId: "p3",
    from: swarmId === "s1" ? { x: 2, y: 0 } : { x: 4, y: 0 },
  }));

/** Arc 2's board with every germ smaller than a big germ. */
const noBigGerms = (b: BattleState): BattleState => ({
  ...b,
  germs: b.germs.map((g) => ({ ...g, size: 1 })),
});

describe("bigGerm", () => {
  // Bite and pair unseen too: either one says what a big germ takes.
  const s = allSeenBut("bigGerm", "bite", "pair");
  it("shows when a big germ is on the board", () => {
    expect(textOf(s, input(arc2()))).toBe(COACH_COPY.bigGerm);
  });
  it("does not show without one, or when the battle has no big germs", () => {
    expect(idOf(s, input(noBigGerms(arc2())))).toBeNull();
    const b = arc2();
    const off = { ...b, settings: { ...b.settings, bigGermSize: null } };
    expect(idOf(s, input(off))).toBeNull();
  });
  it("is not needed once a bite or a pair has said what a big germ takes", () => {
    for (const told of ["bite", "pair"] as const)
      expect(idOf(dismissCoach(s, told), input(arc2()))).toBeNull();
  });
  it("comes after the telegraph on turn 2", () => {
    const b = { ...arc2(), turn: 2 };
    expect(idOf(allSeenBut("bigGerm", "telegraph"), input(b))).toBe(
      "telegraph",
    );
  });
  it("is done by Got it or the next turn", () => {
    let st = advanceCoach(s, input(arc2()));
    expect(st.shownOn.bigGerm).toBe(1);
    st = advanceCoach(st, input({ ...arc2(), turn: 2 }));
    expect(st.seen).toContain("bigGerm");
    expect(idOf(dismissCoach(s, "bigGerm"), input(arc2()))).toBeNull();
  });
});

describe("bite", () => {
  const s = allSeenBut("bite");
  it("shows when one swarm alone is ordered onto a big germ", () => {
    expect(textOf(s, input(arc2(), { orders: onBigStrep("s1") }))).toBe(
      COACH_COPY.bite,
    );
  });
  it("does not show for a pair, or for a swarm on a small germ", () => {
    expect(
      idOf(s, input(arc2(), { orders: onBigStrep("s1", "s2") })),
    ).toBeNull();
    const small = noBigGerms(arc2());
    expect(idOf(s, input(small, { orders: onBigStrep("s1") }))).toBeNull();
  });
  it("answers the order ahead of the big germ itself", () => {
    expect(
      idOf(
        allSeenBut("bite", "bigGerm"),
        input(arc2(), { orders: onBigStrep("s1") }),
      ),
    ).toBe("bite");
  });
  it("is done by a second swarm joining, or the next turn", () => {
    const st = advanceCoach(s, input(arc2(), { orders: onBigStrep("s1") }));
    expect(st.shownOn.bite).toBe(1);
    expect(
      advanceCoach(st, input(arc2(), { orders: onBigStrep("s1", "s2") })).seen,
    ).toContain("bite");
    expect(advanceCoach(st, input({ ...arc2(), turn: 2 })).seen).toContain(
      "bite",
    );
  });
});

describe("pair", () => {
  const s = allSeenBut("pair");
  it("shows when two swarms are ordered onto one germ, with its fight heat", () => {
    expect(textOf(s, input(arc2(), { orders: onBigStrep("s1", "s2") }))).toBe(
      COACH_COPY.pair(true),
    );
  });
  it("leaves the heat out where a pair fight adds none", () => {
    const b = arc2();
    const cool = { ...b, settings: { ...b.settings, fightHeat: 0 } };
    expect(textOf(s, input(cool, { orders: onBigStrep("s1", "s2") }))).toBe(
      COACH_COPY.pair(false),
    );
  });
  it("does not show for one swarm alone", () => {
    expect(idOf(s, input(arc2(), { orders: onBigStrep("s1") }))).toBeNull();
  });
  it("is done by Got it or the next turn", () => {
    const i = input(arc2(), { orders: onBigStrep("s1", "s2") });
    let st = advanceCoach(s, i);
    expect(st.shownOn.pair).toBe(1);
    st = advanceCoach(st, input({ ...arc2(), turn: 2 }));
    expect(st.seen).toContain("pair");
    expect(idOf(dismissCoach(s, "pair"), i)).toBeNull();
  });
});

/** Arc 2's board with s1 busy for a turn. */
const busyS1 = (reason: "digesting" | "walledOff"): BattleState => {
  const b = arc2();
  return {
    ...b,
    swarms: b.swarms.map((sw) =>
      sw.id === "s1" ? { ...sw, busyTurns: 1, busyReason: reason } : sw,
    ),
  };
};

/** An Arc 2 battle with s1 carrying a mold `carriedTurns` turns. */
const carryingS1 = (carriedTurns: number): BattleState => {
  const b = arc2();
  return {
    ...b,
    swarms: b.swarms.map((w) =>
      w.id === "s1"
        ? { ...w, load: [{ kind: "aspergillus", size: 2, carriedTurns }] }
        : w,
    ),
  };
};

describe("wallsOffSoon", () => {
  const s = allSeenBut("wallsOffSoon");
  it("shows while a load says walls off, and names the disease", () => {
    expect(textOf(s, input(carryingS1(2)))).toBe(COACH_COPY.wallsOffSoon);
    expect(COACH_COPY.wallsOffSoon).toMatch(/granuloma.*CGD/);
  });
  it("does not show a turn early", () => {
    expect(idOf(s, input(carryingS1(1)))).toBeNull();
  });
  it("is done by Got it or the next turn", () => {
    const b = carryingS1(2);
    let st = advanceCoach(s, input(b));
    expect(st.shownOn.wallsOffSoon).toBe(1);
    st = advanceCoach(st, input({ ...b, turn: 2 }));
    expect(st.seen).toContain("wallsOffSoon");
  });
});

describe("busySwarm", () => {
  const s = allSeenBut("busySwarm");
  it("says why a busy swarm waits: digesting, or resting after walling off", () => {
    expect(textOf(s, input(busyS1("digesting")))).toBe(
      COACH_COPY.busySwarm("digesting"),
    );
    expect(textOf(s, input(busyS1("walledOff")))).toBe(
      COACH_COPY.busySwarm("walledOff"),
    );
  });
  it("does not show while every swarm is free", () => {
    expect(idOf(s, input(arc2()))).toBeNull();
  });
  it("is done by Got it or the next turn", () => {
    const b = busyS1("digesting");
    let st = advanceCoach(s, input(b));
    expect(st.shownOn.busySwarm).toBe(1);
    st = advanceCoach(st, input({ ...b, turn: 2 }));
    expect(st.seen).toContain("busySwarm");
    expect(idOf(dismissCoach(s, "busySwarm"), input(b))).toBeNull();
  });
});

const GREW: SimEvent = { type: "Grew", germId: "p1", size: 3 };
const SPREAD: SimEvent = {
  type: "Spread",
  germId: "p1",
  newGermId: "p9",
  from: { x: 1, y: 2 },
  to: { x: 1, y: 3 },
  size: 1,
  parentSize: 2,
};
const SPORED: SimEvent = {
  type: "Spored",
  germId: "p2",
  newGermId: "p9",
  from: { x: 5, y: 2 },
  to: { x: 2, y: 4 },
  size: 1,
  parentSize: 2,
};

describe.each([
  ["grow", GREW, COACH_COPY.grow],
  ["spread", SPREAD, COACH_COPY.spread],
  ["spore", SPORED, COACH_COPY.spore(germName("aspergillus"))],
] as const)("%s", (id, event, text) => {
  const s = allSeenBut(id);
  it("shows right after a playback in which a germ did it", () => {
    expect(textOf(s, input(arc2(), {}, { events: [event] }))).toBe(text);
  });
  it("does not show without one", () => {
    expect(idOf(s, input(arc2(), {}, { events: [LEAKY_ENGULF] }))).toBeNull();
  });
  it("is done by Got it or the next turn", () => {
    const i = input(arc2(), {}, { events: [event] });
    let st = advanceCoach(s, i);
    expect(st.shownOn[id]).toBe(1);
    st = advanceCoach(st, input({ ...arc2(), turn: 2 }));
    expect(st.seen).toContain(id);
    expect(idOf(dismissCoach(s, id), i)).toBeNull();
  });
});

describe("the order a new player meets the germs getting worse in", () => {
  it("the telegraph first, then the growth it warned of", () => {
    const b = { ...arc2(), turn: 2 };
    const i = input(b, {}, { events: [GREW, SPREAD, SPORED] });
    const st = allSeenBut("telegraph", "grow", "spread", "spore");
    expect(idOf(st, i)).toBe("telegraph");
    expect(idOf(dismissCoach(st, "telegraph"), i)).toBe("grow");
    expect(idOf(allSeenBut("spread", "spore"), i)).toBe("spread");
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

describe("repeating the last mark", () => {
  /** pickSwarm shown on turn 1, then put away by a selection taken back: nothing shows. */
  const wentAway = () => {
    const b = A();
    let st = advanceCoach(seenState("giveOrder", "heatForecast"), input(b));
    expect(shownMark(st, input(b))?.id).toBe("pickSwarm");
    expect(canRepeat(st, input(b))).toBe(false); // it is still on screen
    st = advanceCoach(st, input(b, { selected: "s1" }));
    st = advanceCoach(st, input(b));
    expect(shownMark(st, input(b))).toBeNull();
    return { b, st };
  };
  const LAST = COACH_COPY.pickSwarm("Tap", { hello: true, explain: true });

  it("brings back the last mark's line, outlining no control", () => {
    const { b, st } = wentAway();
    expect(canRepeat(st, input(b))).toBe(true);
    const again = repeatMark(st, input(b));
    expect(shownMark(again, input(b))).toEqual({ id: "pickSwarm", text: LAST });
    expect(canRepeat(again, input(b))).toBe(false);

    // Play Turn's own mark outlines the button; repeated, it does not.
    const ordered = input(b, { selected: "s1", orders: [engulfStrep(b)] });
    let play = advanceCoach(
      seenState("pickSwarm", "giveOrder", "heatForecast"),
      ordered,
    );
    expect(shownMark(play, ordered)?.target).toBe("endTurn");
    play = repeatMark(closeMark(play, ordered), ordered);
    expect(shownMark(play, ordered)).toEqual({
      id: "playTurn",
      text: COACH_COPY.playTurn,
    });
  });
  it("brings back a mark the player closed", () => {
    const i = input(A());
    const st = closeMark(advanceCoach(START_COACH, i), i);
    expect(st.seen).toEqual(["pickSwarm"]);
    expect(shownMark(st, i)).toBeNull();
    expect(shownMark(repeatMark(st, i), i)?.text).toBe(LAST);
  });
  it("changes nothing about which marks are seen or when they retire", () => {
    // giveOrder shows, then the swarm is let go: the mark is off screen but not yet seen.
    const b = A();
    const picked = input(b, { selected: "s1" });
    let st = advanceCoach(seenState("pickSwarm"), picked);
    st = advanceCoach(st, input(b));
    const before = { seen: st.seen, shownOn: st.shownOn };
    st = advanceCoach(repeatMark(st, input(b)), input(b));
    expect(shownMark(st, input(b))?.id).toBe("giveOrder");
    st = advanceCoach(closeMark(st, input(b)), input(b));
    expect(shownMark(st, input(b))).toBeNull();
    expect({ seen: st.seen, shownOn: st.shownOn }).toEqual(before);
  });
  it("gives way to a new mark, and does not return when that one closes", () => {
    const { b, st } = wentAway();
    const ordered = input(b, { selected: "s1", orders: [engulfStrep(b)] });
    let next = advanceCoach(repeatMark(st, input(b)), ordered);
    expect(shownMark(next, ordered)?.id).toBe("playTurn");
    next = advanceCoach(closeMark(next, ordered), ordered);
    expect(shownMark(next, ordered)).toBeNull();
    expect(shownMark(repeatMark(next, ordered), ordered)?.id).toBe("playTurn");
  });
  it("closes when the turn plays", () => {
    const { b, st } = wentAway();
    const all = { ...st, seen: COACH_CATALOGUE.map((m) => m.id) };
    const open = repeatMark(all, input(b));
    const next = afterTurn1(b);
    const t2 = input(next.state, {}, { events: next.events });
    expect(shownMark(advanceCoach(open, t2), t2)).toBeNull();
    expect(canRepeat(advanceCoach(open, t2), t2)).toBe(true);
  });
  it("is not offered with coaching off, during playback, once the fight is over, or before a mark has shown in this fight", () => {
    const { b, st } = wentAway();
    expect(canRepeat(setCoachOn(st, false), input(b))).toBe(false);
    for (const mode of ["playback", "over"] as const) {
      const i = input(b, {}, { mode });
      expect(canRepeat(st, i)).toBe(false);
      expect(shownMark(repeatMark(st, i), i)).toBeNull();
    }
    expect(canRepeat(startFight(st), input(b))).toBe(false);
    expect(canRepeat(restartCoach(), input(b))).toBe(false);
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
  it("a first Arc 2 fight starts with the basics, then its big germs, then the medication", () => {
    const b = arc2();
    expect(b.turn).toBe(1);
    expect(idOf(START_COACH, input(b))).toBe("pickSwarm");
    expect(idOf(seenState(...BASICS), input(b))).toBe("bigGerm");
    expect(idOf(seenState(...BASICS, "bigGerm"), input(b))).toBe("medication");
  });
});

describe("no mark while the turn plays or when the fight is over", () => {
  it("is none in playback and over", () => {
    for (const mode of ["playback", "over"] as const) {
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

/** Arc 2's first board while its swarms are placed, with `placed` of them on vessels. */
const placing = (
  placed: number,
  ui: Partial<OrderUi> = {},
  over: Partial<CoachInput> = {},
): CoachInput =>
  input(loadScenario("first-board") as BattleState, ui, {
    mode: "placing",
    unplaced: PARAMS.swarmCount - placed,
    ...over,
  });

const PLACEMENT_MARKS: CoachMarkId[] = COACH_CATALOGUE.filter(
  (m) => m.when === "placing",
).map((m) => m.id);

describe("the placement marks", () => {
  it("opens on the vessels, with Tap or Click as asked", () => {
    expect(textOf(START_COACH, placing(0))).toBe(COACH_COPY.vessels("Tap"));
    expect(textOf(START_COACH, placing(0, {}, { pointer: "click" }))).toBe(
      COACH_COPY.vessels("Click"),
    );
  });
  it("shows no planning mark while placing, and no placement mark once the fight is on", () => {
    expect(idOf(seenState(...PLACEMENT_MARKS), placing(0))).toBeNull();
    expect(idOf(allSeenBut(...PLACEMENT_MARKS), input(arc2()))).toBeNull();
  });
  it("vessels is done once a swarm is on one", () => {
    let st = advanceCoach(START_COACH, placing(0));
    expect(st.shownOn.vessels).toBe(1);
    st = advanceCoach(st, placing(1));
    expect(st.seen).toContain("vessels");
  });
  it("placeSwarm shows with one swarm placed, and is done by the next one", () => {
    const s = seenState("vessels");
    expect(idOf(s, placing(0))).toBeNull();
    expect(textOf(s, placing(1))).toBe(COACH_COPY.placeSwarm);
    let st = advanceCoach(s, placing(1));
    st = advanceCoach(st, placing(2));
    expect(st.seen).toContain("placeSwarm");
  });
  it("pickUp shows while some swarms are placed and some are not", () => {
    const s = seenState("vessels", "placeSwarm");
    expect(idOf(s, placing(0))).toBeNull();
    expect(textOf(s, placing(1))).toBe(COACH_COPY.pickUp("Tap"));
    expect(idOf(s, placing(PARAMS.swarmCount - 1))).toBe("pickUp");
  });
  it("pickUp is done by picking a swarm back up, or by placing them all", () => {
    const s = seenState("vessels", "placeSwarm");
    const shown = advanceCoach(s, placing(2));
    expect(shown.shownOn.pickUp).toBe(1);
    expect(advanceCoach(shown, placing(1, { selected: "s2" })).seen).toContain(
      "pickUp",
    );
    expect(advanceCoach(shown, placing(PARAMS.swarmCount)).seen).toContain(
      "pickUp",
    );
  });
  it("placeButton shows once every swarm is placed, pointing at Place", () => {
    const s = seenState("vessels", "placeSwarm", "pickUp");
    expect(idOf(s, placing(PARAMS.swarmCount - 1))).toBeNull();
    expect(coachMark(s, placing(PARAMS.swarmCount))).toEqual({
      id: "placeButton",
      text: COACH_COPY.placeButton("Tap"),
      target: "endTurn",
    });
  });
  it("placeButton is done once the fight is on", () => {
    const s = seenState("vessels", "placeSwarm", "pickUp");
    let st = advanceCoach(s, placing(PARAMS.swarmCount));
    expect(st.shownOn.placeButton).toBe(1);
    st = advanceCoach(st, input(arc2()));
    expect(st.seen).toContain("placeButton");
  });
  it("walks a new player through placing, one swarm at a time, then on to picking", () => {
    let st = START_COACH;
    const shown: (CoachMarkId | null)[] = [];
    for (let placed = 0; placed <= PARAMS.swarmCount; placed++) {
      st = advanceCoach(st, placing(placed));
      shown.push(idOf(st, placing(placed)));
    }
    st = advanceCoach(st, input(arc2()));
    shown.push(idOf(st, input(arc2())));
    expect(shown).toEqual([
      "vessels",
      "placeSwarm",
      "pickUp",
      "placeButton",
      "pickSwarm",
    ]);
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
      text: COACH_COPY.swallow("Tap", "strep"),
    });
    const ordered = input(b, { selected: "s1", orders: [engulfStrep(b)] });
    st = advanceCoach(st, ordered);
    expect(coachMark(st, ordered)?.id).toBe("playTurn");
    const next = afterTurn1(b);
    const t2 = input(next.state, {}, { events: next.events });
    st = advanceCoach(st, t2);
    expect(coachMark(st, t2)?.text).toBe(COACH_COPY.telegraph(true));
  });
  it("part B turn 1, after part A, opens on the medication, then the charge and its target; the stall waits for a visible pause sign", () => {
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
    // The charge on p1 hides its pause sign, so the stall mark has nothing to point at.
    expect(coachMark(st, queued)?.id).not.toBe("stall");
    // Taken back, the sign shows again, and the stall mark with it.
    st = dismissCoach(dismissCoach(st, "charge"), "placeCharge");
    expect(coachMark(st, input(b))?.id).toBe("stall");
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
  /** What each germ is: the longest lines. */
  const germLines = (["Tap", "Click", "Choose"] as const).flatMap((v) =>
    GERM_KIND_IDS.map((kind) => COACH_COPY.swallow(v, kind)),
  );
  // Every line with its longest arguments: the longest germ names, every charge button, every verb.
  const otherLines = (["Tap", "Click", "Choose"] as const).flatMap((v) => [
    COACH_COPY.vessels(v),
    COACH_COPY.placeSwarm,
    COACH_COPY.pickUp(v),
    COACH_COPY.placeButton(v),
    ...[true, false].flatMap((hello) =>
      [true, false].map((explain) =>
        COACH_COPY.pickSwarm(v, { hello, explain }),
      ),
    ),
    COACH_COPY.brightTiles(v),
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
    COACH_COPY.bite,
    COACH_COPY.pair(true),
    COACH_COPY.pair(false),
    COACH_COPY.bigGerm,
    COACH_COPY.grow,
    COACH_COPY.spread,
    COACH_COPY.spore(germName("aspergillus")),
    COACH_COPY.busySwarm("digesting"),
    COACH_COPY.busySwarm("walledOff"),
    COACH_COPY.hiddenGerm,
    COACH_COPY.wallOff(v),
    COACH_COPY.heatForecast,
  ]);
  /** Lines that may run past 90 characters: what a germ is, what heat does (#120) and the body walling off. */
  const longLines = [...germLines, COACH_COPY.heat, COACH_COPY.wallsOffSoon];
  const lines = [...otherLines, ...longLines];

  /** A line's length on screen: a picture is about as wide as two characters. */
  const width = (line: string) =>
    plainText(line).length + 2 * italicRuns(line).filter((r) => r.icon).length;

  it("keeps to 90 characters at most, but for the few long lines", () => {
    for (const line of otherLines)
      expect(width(line), line).toBeLessThanOrEqual(90);
  });

  it("says Choose, not Tap or Click, when the last input was a key", () => {
    expect(textOf(START_COACH, input(A(), {}, { pointer: "key" }))).toBe(
      COACH_COPY.pickSwarm("Choose", { hello: true, explain: true }),
    );
    expect(COACH_COPY.placeCharge("Choose", "mold")).toContain("Now choose");
  });

  it("has no line longer than the Burkholderia, which e2e/coach.spec.ts fits in a phone's bubble", () => {
    const longest = width(COACH_COPY.swallow("Choose", "burkholderia"));
    for (const line of longLines)
      expect(width(line), line).toBeLessThanOrEqual(longest);
  });

  it("shows a picture beside the first mention of a swarm and a vessel, and only there", () => {
    const icons = (line: string) =>
      italicRuns(line).flatMap((r) => (r.icon ? [r.icon] : []));
    expect(icons(COACH_COPY.vessels("Tap"))).toEqual(["vessel"]);
    expect(icons(COACH_COPY.placeSwarm)).toEqual(["swarm"]);
    const pick = (explain: boolean) =>
      icons(COACH_COPY.pickSwarm("Tap", { hello: false, explain }));
    expect(pick(true)).toEqual(["swarm"]);
    expect(pick(false)).toEqual([]);
  });

  it("reads as whole sentences without the pictures", () => {
    for (const line of lines)
      expect(plainText(line)).not.toMatch(/[[\]]|\s{2}|\s[.,:!?]/);
  });

  it('says "disease", never "character"', () => {
    for (const line of lines) expect(line).not.toMatch(/character/i);
  });
});
