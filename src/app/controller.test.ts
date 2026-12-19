import { describe, expect, it } from "vitest";
import {
  duelBoard,
  firstBoardFixed,
  RULES_87_OFF,
} from "../sim/battle/testSupport";
import { battleSettings } from "../sim/params";
import { battleFromLoadout } from "../sim/battle/setup";
import { placeSwarms } from "../sim/battle/placement";
import { firstBoardLoadout } from "../sim/scenarios";
import { engulfTargets } from "../sim/battle/orders";
import type { BattleState } from "../sim/types";
import {
  biteOddsText,
  bitLine,
  DIGEST_AHEAD_LINE,
  fightHeatLine,
  NEEDS_PAIR,
  pairedLine,
  pairOddsLine,
  playedOutLine,
  waitingForPairText,
  UNPLACED_LABEL,
} from "./info";
import { pickedUpLine, placedLine } from "./placementModel";
import {
  createController,
  describeEvent,
  logLines,
  moveRangeLine,
  oddsFor,
  pairProgress,
  chargeOrderCardFor,
  tapTile,
  toggleWallOff,
  type OrderUi,
} from "./controller";

const base = firstBoardFixed(1);
const loaded: BattleState = {
  ...base,
  swarms: base.swarms.map((s) =>
    s.id === "s3" ? { ...s, load: [{ kind: "aspergillus", size: 2 }] } : s,
  ),
};
const at = loaded.swarms[2]!.at;

describe("tapping the selected swarm's own tile", () => {
  const sel = (id: string, orders: OrderUi["orders"] = []): OrderUi => ({
    orders,
    selected: id,
    charge: null,
    chargeOrder: null,
  });

  it("clears a queued move, then deselects", () => {
    const s1 = base.swarms[0]!.at;
    let ui = sel("s1", [
      { type: "move", swarmId: "s1", to: { x: s1.x, y: s1.y - 1 } },
    ]);
    ui = tapTile(base, ui, s1);
    expect(ui.orders).toEqual([]);
    expect(ui.selected).toBe("s1");
    ui = tapTile(base, ui, s1);
    expect(ui.selected).toBeNull();
  });

  it("never queues a hold, even for a loaded swarm", () => {
    let ui = sel("s3");
    ui = tapTile(loaded, ui, at);
    expect(ui.orders).toEqual([]);
    expect(ui.selected).toBeNull();
  });

  it("clears a queued wall off too, which the W key sets", () => {
    let ui = toggleWallOff(loaded, sel("s3"), "s3");
    expect(ui.orders.map((o) => o.type)).toEqual(["wallOff"]);
    ui = tapTile(loaded, ui, at);
    expect(ui.orders).toEqual([]);
  });
});

describe("controller", () => {
  it("queues wall off for the selected swarm and previews the heat", () => {
    const c = createController(
      () => loaded,
      () => {},
    );
    c.select("s3");
    expect(c.wallCard()?.queued).toBe(false);
    c.wallOff();
    expect(c.orders().map((o) => o.type)).toEqual(["wallOff"]);
    expect(c.wallCard()?.queued).toBe(true);
    expect(c.forecast()?.rising.some((r) => r.at.x === at.x)).toBe(true);
    c.wallOff();
    expect(c.orders()).toEqual([]);
  });

  it("ends the battle after the last turn and locks ordering", () => {
    const c = createController(
      () => loaded,
      () => {},
      { reducedMotion: true },
    );
    for (let i = 0; i < 12 && !c.over(); i++) c.endTurn();
    expect(c.over()).toBe(true);
    expect(c.outcome()).not.toBeNull();
    expect(c.canEndTurn()).toBe(false);
    c.select("s1");
    expect(c.selected()).toBeNull();
  });
});

describe("charge orders", () => {
  const make = () =>
    createController(
      () => base,
      () => {},
      { reducedMotion: true },
    );

  it("picks a charge, queues a dose on a target tap and replaces it with another", () => {
    const c = make();
    expect(c.charges().map((x) => x.charge)).toEqual([
      "antibacterial",
      "antifungal",
    ]);
    c.pickCharge("antibacterial");
    const p1 = base.germs[0]!.at;
    expect(c.dose().targets).toContainEqual(p1);
    c.tap(p1);
    expect(c.chargeOrder()).toMatchObject({
      charge: "antibacterial",
      germId: "p1",
    });
    expect(c.dose().queued).toEqual(p1);
    c.pickCharge("antibacterial");
    c.tap(base.germs[3]!.at);
    expect(c.chargeOrder()).toMatchObject({
      charge: "antibacterial",
      germId: "p4",
    });
    c.clearChargeOrder();
    expect(c.chargeOrder()).toBeNull();
  });

  it("puts the charge back when the tap is not a target", () => {
    const c = make();
    c.pickCharge("antifungal");
    c.tap(base.swarms[0]!.at);
    expect(c.chargeOrder()).toBeNull();
    expect(c.charges().every((x) => !x.selected)).toBe(true);
    expect(c.selected()).toBe("s1");
  });

  it("resolves the dose with the turn and spends the charge", () => {
    const c = make();
    c.pickCharge("antibacterial");
    c.tap(base.germs[0]!.at);
    c.endTurn();
    expect(c.state().germs.some((p) => p.id === "p1")).toBe(false);
    expect(c.state().meds.charges.antibacterial).toBe(0);
    expect(c.chargeOrder()).toBeNull();
  });

  it("refuses an end turn whose dose is invalid and says why", () => {
    const c = make();
    c.pickCharge("antibacterial");
    c.tap(base.germs[0]!.at);
    c.select("s1");
    c.tap({ x: 1, y: 3 });
    c.tap(base.germs[0]!.at);
    c.endTurn();
    expect(c.problems().some((t) => t.includes("engulfing"))).toBe(true);
    expect(c.state().turn).toBe(1);
  });

  it("describes the card and the log lines", () => {
    const card = chargeOrderCardFor(
      base,
      [],
      {
        type: "charge",
        charge: "antibacterial",
        target: "germ",
        germId: "p1",
      },
      false,
    );
    expect(card?.text).toContain("Kills it, no dice.");
    expect(
      describeEvent({
        type: "ChargeUsed",
        charge: "antifungal",
        target: "germ",
        at: { x: 1, y: 1 },
        germId: "p2",
        swarmId: null,
      }),
    ).toContain("antifungal");
    expect(
      describeEvent({
        type: "Revealed",
        germId: "p5",
        at: { x: 1, y: 1 },
        kind: "strep",
        size: 2,
        swarmId: "s1",
      }),
    ).toContain("revealed");
  });
});

describe("engulf odds with the new rules", () => {
  it("words the move range from 2, less the load", () => {
    // s3 beside the sealed mold p2 (5,2), made size 2 so it is not a big germ: engulfing it would
    // load s3 and cut its range to 1.
    const b = placeSwarms(battleFromLoadout(firstBoardLoadout(1)), [
      { x: 1, y: 5 },
      { x: 3, y: 3 },
      { x: 5, y: 5 },
    ]).state;
    const beside: BattleState = {
      ...b,
      swarms: b.swarms.map((s) =>
        s.id === "s3" ? { ...s, at: { x: 5, y: 3 } } : s,
      ),
      germs: b.germs.map((p) => (p.id === "p2" ? { ...p, size: 2 } : p)),
    };
    expect(oddsFor(beside, [], "s3", "p2", null, false)?.text).toContain(
      moveRangeLine(2, 1),
    );
  });
});

describe("a bite in the engulf odds and the log (#92)", () => {
  // Duel: s3 at 5,6; p2 aspergillus at 5,2, made size 3, a big germ with big germs on.
  const duel = duelBoard(1);
  const big: BattleState = {
    ...duel,
    settings: {
      ...battleSettings("skirmish"),
      ...RULES_87_OFF,
      bigGermSize: 3,
    },
    germs: duel.germs.map((p) => (p.id === "p2" ? { ...p, size: 3 } : p)),
  };
  const odds = (b: BattleState) =>
    oddsFor(b, [], "s3", "p2", { x: 5, y: 3 }, false);

  it("words a lone engulf on a big germ as a bite", () => {
    const o = odds(big);
    expect(o?.text).toBe(biteOddsText(2, 3));
    expect(o?.text).toContain(NEEDS_PAIR(3));
    expect(NEEDS_PAIR(3)).toBe("needs a pair, or bite it down to size 2");
    expect(o?.killChance).toBe(0);
    expect(o?.text).not.toContain(DIGEST_AHEAD_LINE);
  });

  it("words a small germ as today", () => {
    const small = { ...big, settings: { ...big.settings, bigGermSize: null } };
    expect(odds(small)?.text).toMatch(/^Loads s3/);
  });

  it("logs and announces a bite", () => {
    expect(
      describeEvent({
        type: "Bitten",
        swarmId: "s3",
        germId: "p2",
        at: { x: 5, y: 2 },
        size: 2,
      }),
    ).toBe(bitLine("s3", "p2", 2));
  });
});

describe("a pair in the controller (#93)", () => {
  // Duel with s2 at 4,2 and s3 at 5,3, both beside p2 (aspergillus, sealed, at 5,2). Size 3 makes
  // it a big germ with big germs on; the residual kill chance is 0, so it always loads.
  const duel = duelBoard(1);
  const pairBoard = (size: number): BattleState => ({
    ...duel,
    settings: { ...battleSettings("full"), bigGermSize: 3, fightHeat: 1 },
    residualKillChance: 0,
    swarms: duel.swarms.map((s) =>
      s.id === "s2"
        ? { ...s, at: { x: 4, y: 2 } }
        : s.id === "s3"
          ? { ...s, at: { x: 5, y: 3 } }
          : s,
    ),
    germs: duel.germs.map((p) => (p.id === "p2" ? { ...p, size } : p)),
  });
  const p2 = { x: 5, y: 2 };
  const engulfP2 = (swarmId: string) => ({
    type: "engulf" as const,
    swarmId,
    germId: "p2",
    from: null,
  });
  /** Selects s2, taps p2, selects s3, taps p2. */
  const tapBoth = (b: BattleState) => {
    const none: OrderUi = {
      orders: [],
      selected: "s2",
      charge: null,
      chargeOrder: null,
    };
    let ui = tapTile(b, none, p2);
    ui = tapTile(b, ui, { x: 5, y: 3 });
    expect(ui.selected).toBe("s3");
    return tapTile(b, ui, p2).orders;
  };

  it("lets a second swarm order an engulf on a big germ", () => {
    expect(tapBoth(pairBoard(3))).toEqual([engulfP2("s2"), engulfP2("s3")]);
  });

  it("still lets only one swarm engulf a small germ", () => {
    expect(tapBoth(pairBoard(2))).toEqual([engulfP2("s2")]);
  });

  it("words joining a pair: who loads it, and the fight heat", () => {
    const o = oddsFor(pairBoard(3), [engulfP2("s2")], "s3", "p2", null, false);
    expect(o?.text).toMatch(new RegExp(`^${pairOddsLine(["s2"])} Loads s2`));
    expect(o?.text).toContain(fightHeatLine(1));
    expect(o?.valid).toBe(true);
  });

  it("words a lone queued engulf on a big germ as waiting for a pair", () => {
    const o = oddsFor(pairBoard(3), [engulfP2("s3")], "s3", "p2", null, true);
    expect(o?.text).toBe(waitingForPairText(2));
  });

  it("counts the swarms ordered onto each big germ, for its tag on the board", () => {
    const b = pairBoard(3);
    expect(pairProgress(b, [])).toEqual(new Map());
    expect(pairProgress(b, [engulfP2("s3")])).toEqual(new Map([["p2", 1]]));
    expect(pairProgress(b, [engulfP2("s2"), engulfP2("s3")])).toEqual(
      new Map([["p2", 2]]),
    );
    // A small germ's engulf is not a pair, so it gets no count.
    expect(pairProgress(pairBoard(2), [engulfP2("s3")])).toEqual(new Map());
  });

  it("logs and announces a pair fight", () => {
    expect(
      describeEvent({
        type: "Paired",
        germId: "p2",
        at: p2,
        swarmIds: ["s2", "s3"],
      }),
    ).toBe(pairedLine("p2", ["s2", "s3"]));
    expect(pairedLine("p2", ["s2", "s3"])).toBe(
      "s2 and s3 fought p2 as a pair",
    );
  });
});

describe("engulf odds and the digest turn", () => {
  const text = (b: BattleState) => {
    const t = engulfTargets(b, "s1")[0]!;
    return oddsFor(b, [], "s1", t.germId, t.from, false)?.text ?? "";
  };

  it("says a skirmish engulf keeps the swarm busy next turn", () => {
    const skirmish = {
      ...base,
      settings: { ...battleSettings("skirmish"), ...RULES_87_OFF },
    };
    expect(text(skirmish)).toContain(DIGEST_AHEAD_LINE);
    expect(text(base)).not.toContain(DIGEST_AHEAD_LINE);
  });
});

describe("placing the swarms (#89)", () => {
  // first-board with the new rules: germs at 1,2, 5,2, 3,0 and 6,4; vessels at 1,1, 5,1, 3,3, 1,5
  // and 5,5.
  const V = {
    a: { x: 1, y: 1 },
    b: { x: 5, y: 1 },
    c: { x: 3, y: 3 },
    d: { x: 1, y: 5 },
    e: { x: 5, y: 5 },
  };
  const make = () =>
    createController(
      () => battleFromLoadout(firstBoardLoadout(1)),
      () => {},
      { reducedMotion: true },
    );
  const placedAt = (c: ReturnType<typeof make>) =>
    c.displayState().swarms.map((s) => [s.id, s.at]);

  it("opens in placement with the vessels highlighted, no swarm and Play unavailable", () => {
    const c = make();
    expect(c.mode()).toBe("place");
    expect(c.vessels()).toEqual([V.a, V.b, V.c, V.d, V.e]);
    expect(c.displayState().swarms).toEqual([]);
    expect(c.canEndTurn()).toBe(false);
  });

  it("puts the next unplaced swarm on a tapped vessel", () => {
    const c = make();
    c.tap(V.d);
    c.tap(V.c);
    expect(placedAt(c)).toEqual([
      ["s1", V.d],
      ["s2", V.c],
    ]);
    expect(c.announcement()).toBe(placedLine("s2", V.c));
  });

  it("picks a placed swarm back up, selected, so the next vessel tap moves it", () => {
    const c = make();
    c.tap(V.d);
    c.tap(V.c);
    c.tap(V.d);
    expect(placedAt(c)).toEqual([["s2", V.c]]);
    expect(c.selected()).toBe("s1");
    expect(c.announcement()).toBe(pickedUpLine("s1", V.d));
    c.tap(V.e);
    expect(placedAt(c)).toEqual([
      ["s1", V.e],
      ["s2", V.c],
    ]);
  });

  it("puts the selected swarm on the vessel, ahead of the next unplaced one", () => {
    const c = make();
    c.select("s3");
    c.tap(V.a);
    expect(placedAt(c)).toEqual([["s3", V.a]]);
    expect(c.selected()).toBeNull();
    c.tap(V.b);
    expect(placedAt(c)).toEqual([
      ["s1", V.b],
      ["s3", V.a],
    ]);
  });

  it("keeps one swarm per vessel: a tap on a taken vessel picks its swarm up", () => {
    const c = make();
    c.tap(V.a);
    c.select("s2");
    c.tap(V.a);
    expect(placedAt(c)).toEqual([]);
    expect(c.selected()).toBe("s1");
  });

  it("places nothing on a tile that is not a free vessel", () => {
    const c = make();
    c.tap({ x: 2, y: 5 });
    c.tap({ x: 1, y: 2 });
    expect(placedAt(c)).toEqual([]);
  });

  it("offers Play only with all three placed, and Play starts turn 1 with them on the board", () => {
    const c = make();
    c.tap(V.a);
    c.tap(V.c);
    expect(c.canEndTurn()).toBe(false);
    c.endTurn();
    expect(c.mode()).toBe("place");
    c.tap(V.e);
    expect(c.canEndTurn()).toBe(true);
    c.endTurn();
    expect(c.mode()).toBe("plan");
    expect(c.state().turn).toBe(1);
    expect(c.state().swarms.map((s) => [s.id, s.at])).toEqual([
      ["s1", V.a],
      ["s2", V.c],
      ["s3", V.e],
    ]);
    expect(c.vessels()).toEqual([]);
    c.endTurn();
    expect(c.state().turn).toBe(2);
  });

  it("cycles the selection through every swarm, placed or not", () => {
    const c = make();
    c.cycle();
    c.cycle();
    expect(c.selected()).toBe("s2");
    expect(c.statuses().map((s) => s.label)).toEqual([
      UNPLACED_LABEL,
      UNPLACED_LABEL,
      UNPLACED_LABEL,
    ]);
  });

  it("announces a hidden germ that Play finds beside a vessel", () => {
    const c = createController(
      () =>
        battleFromLoadout({
          ...firstBoardLoadout(1),
          reservoirs: [
            { kind: "staph", size: 2, hidden: true, at: { x: 1, y: 4 } },
          ],
        }),
      () => {},
      { reducedMotion: true },
    );
    c.tap(V.a);
    c.tap(V.c);
    c.tap(V.d);
    expect(c.announcement()).toBe(placedLine("s3", V.d));
    c.endTurn();
    const found = c.state().germs.find((p) => p.kind === "staph");
    expect(found?.hidden).toBe(false);
    expect(c.announcement()).toBe(describeEvent(c.lastEvents()[0]!));
    expect(c.lastEvents()).toMatchObject([
      { type: "Revealed", swarmId: "s3", at: { x: 1, y: 4 } },
    ]);
  });

  it("puts every swarm back on reset", () => {
    const c = make();
    c.tap(V.a);
    c.reset();
    expect(placedAt(c)).toEqual([]);
    expect(c.mode()).toBe("place");
  });
});

describe("skipping ahead (#101)", () => {
  // first-board with its germs taken off and one strep due at the top door on turn 4.
  const empty: BattleState = {
    ...base,
    germs: [],
    intents: [],
    arrivals: [{ turn: 4, kind: "strep", size: 1, door: { x: 3, y: 0 } }],
  };
  const make = () =>
    createController(
      () => empty,
      () => {},
      { reducedMotion: true },
    );

  it("plays the waiting turns up to the arrival, drops queued orders and replays the last one", () => {
    const c = make();
    expect(c.canSkipAhead()).toBe(true);
    const s1 = base.swarms[0]!.at;
    c.select("s1");
    c.tap({ x: s1.x, y: s1.y - 1 });
    expect(c.orders()).toHaveLength(1);
    c.skipAhead();
    expect(c.state().turn).toBe(4);
    expect(c.state().swarms[0]!.at).toEqual(s1);
    expect(c.orders()).toEqual([]);
    expect(c.canSkipAhead()).toBe(false);
    expect(c.canReplay()).toBe(true);
    c.replay();
    expect(c.playback()?.before.turn).toBe(3);
  });

  it("shows every skipped turn's events in the log from the first render", () => {
    // s3 carries a mold: its carried kill roll is made on each of the three skipped turns.
    const carrying: BattleState = {
      ...empty,
      residualKillChance: 0,
      meds: { ...empty.meds, level: 0 },
      swarms: loaded.swarms,
    };
    let seen: string[] = [];
    const c = createController(
      () => carrying,
      (ctl) => {
        seen = ctl.lastEvents().map((e) => e.type);
      },
      { reducedMotion: true },
    );
    c.skipAhead();
    expect(seen.filter((t) => t === "ResidualKill")).toHaveLength(3);
  });

  it("stops at a turn the caller must see", () => {
    const c = make();
    c.skipAhead((s) => s.turn === 2);
    expect(c.state().turn).toBe(2);
    expect(c.canSkipAhead()).toBe(true);
  });
});

describe("playing out a swallowed-germ wait (#103)", () => {
  // first-board emptied, s3 carrying a mold that never dies: only the swallowed germ is left.
  const waiting: BattleState = {
    ...loaded,
    germs: [],
    intents: [],
    arrivals: [],
    residualKillChance: 0,
    meds: { ...loaded.meds, level: 0 },
  };
  const make = (start: BattleState) =>
    createController(
      () => start,
      () => {},
      { reducedMotion: true },
    );

  it("plays the remaining turns to the end and says so first in the log", () => {
    let first: string[] | null = null;
    const c = createController(
      () => waiting,
      (ctl) => {
        first ??= ctl.log();
      },
      { reducedMotion: true },
    );
    expect(c.canPlayOut()).toBe(true);
    c.playOut();
    expect(c.over()).toBe(true);
    const last = waiting.maxTurns;
    expect(c.log()[0]).toBe(playedOutLine(1, last));
    // The line is there from the first render, not a second one.
    expect(first![0]).toBe(playedOutLine(1, last));
    expect(c.log().filter((l) => l.includes("residual kill"))).toHaveLength(
      last,
    );
  });

  it("stops at a turn the caller must see", () => {
    const c = make(waiting);
    c.playOut((s) => s.turn === 3);
    expect(c.state().turn).toBe(3);
    expect(c.log()[0]).toBe(playedOutLine(1, 2));
    expect(c.canPlayOut()).toBe(true);
  });

  it("is not offered while an arrival is still due, and Skip ahead adds no line", () => {
    const c = make({
      ...waiting,
      arrivals: [{ turn: 4, kind: "strep", size: 1, door: { x: 3, y: 0 } }],
    });
    expect(c.canPlayOut()).toBe(false);
    c.skipAhead();
    expect(c.log()).toEqual(logLines(c.lastEvents()));
  });
});
