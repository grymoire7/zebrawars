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
import { resolveTurn, skipAhead } from "../sim/battle/resolve";
import type { BattleState } from "../sim/types";
import {
  biteOddsText,
  DIGEST_AHEAD_LINE,
  fightHeatLine,
  NEEDS_PAIR,
  pairOddsLine,
  playedOutLine,
  waitingForPairText,
} from "./info";
import {
  createController,
  moveRangeLine,
  oddsFor,
  chargeOrderCardFor,
  tapTile,
  toggleWallOff,
  type OrderUi,
} from "./controller";
import { TURN_COPY, turnAnnouncement } from "./turnAnnouncement";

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

  it("clears a queued wall off too, which its button sets", () => {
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

  it("offers no wall off where the body walls off on its own (#112)", () => {
    const bodyOnly: BattleState = {
      ...loaded,
      settings: { ...loaded.settings, wallOffOrder: false },
    };
    const c = createController(
      () => bodyOnly,
      () => {},
    );
    c.select("s3");
    expect(c.wallCard()).toBeNull();
    c.wallOff();
    expect(c.orders()).toEqual([]);
  });

  it("picks a swarm by its number key, and ignores a number with no swarm", () => {
    const c = createController(
      () => loaded,
      () => {},
    );
    c.pickNumber(2);
    expect(c.selected()).toBe("s2");
    c.pickNumber(9);
    expect(c.selected()).toBe("s2");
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

  it("describes the card", () => {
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

describe("a bite in the engulf odds (#92)", () => {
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
    expect(odds(small)?.text).toMatch(/^Loads Swarm 3/);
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
    expect(o?.text).toMatch(
      new RegExp(`^${pairOddsLine(["s2"])} Loads Swarm 2`),
    );
    expect(o?.text).toContain(fightHeatLine(1));
    expect(o?.valid).toBe(true);
  });

  it("words a lone queued engulf on a big germ as waiting for a pair", () => {
    const o = oddsFor(pairBoard(3), [engulfP2("s3")], "s3", "p2", null, true);
    expect(o?.text).toBe(waitingForPairText(2));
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

describe("skipping ahead (#101)", () => {
  // first-board with its germs taken off and one strep due at the top door on turn 4.
  const empty: BattleState = {
    ...base,
    germs: [],
    intents: [],
    arrivals: [{ turn: 4, kind: "strep", size: 1, door: { x: 3, y: 0 } }],
  };
  // s3 carries a mold: its carried kill roll is made on each of the three skipped turns.
  const carrying: BattleState = {
    ...empty,
    residualKillChance: 0,
    meds: { ...empty.meds, level: 0 },
    swarms: loaded.swarms,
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

  it("announces every skipped turn at once, from the first render", () => {
    let first: string | null = null;
    const c = createController(
      () => carrying,
      (ctl) => {
        first ??= ctl.announcement();
      },
      { reducedMotion: true },
    );
    c.skipAhead();
    const all = skipAhead(carrying);
    expect(first).toBe(turnAnnouncement(carrying, all.events, 3));
    expect(first).toContain(TURN_COPY.turns(1, 3));
  });

  it("gives the coach only the played-back turn's events (#109)", () => {
    // Three skipped turns, three kill rolls; only the last turn was played back.
    const c = createController(
      () => carrying,
      () => {},
      { reducedMotion: true },
    );
    c.skipAhead();
    const played = c.playedEvents().map((e) => e.type);
    expect(played.filter((t) => t === "ResidualKill")).toHaveLength(1);
    expect(c.playedEvents()).toEqual(skipAhead(carrying).last.events);
  });

  it("gives the coach the turn's events for a turn played on its own (#109)", () => {
    const c = createController(
      () => carrying,
      () => {},
      { reducedMotion: true },
    );
    c.endTurn();
    const played = c.playedEvents().map((e) => e.type);
    expect(played.filter((t) => t === "ResidualKill")).toHaveLength(1);
    expect(c.playedEvents()).toEqual(resolveTurn(carrying).events);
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

  it("plays the remaining turns to the end and announces why", () => {
    let first: string | null = null;
    const c = createController(
      () => waiting,
      (ctl) => {
        first ??= ctl.announcement();
      },
      { reducedMotion: true },
    );
    expect(c.canPlayOut()).toBe(true);
    c.playOut();
    expect(c.over()).toBe(true);
    expect(c.announcement()).toMatch(playedOutLine(1, waiting.maxTurns));
    // The line is there from the first render, not a second one.
    expect(first).toBe(c.announcement());
  });

  it("still announces the turn before the wait, once", () => {
    // The screen plays the wait out as soon as that turn ends, before a reader can speak.
    const c = make(waiting);
    c.endTurn();
    const turn = c.announcement();
    c.playOut((s) => s.turn === 4);
    expect(c.announcement().startsWith(`${turn} ${playedOutLine(2, 3)}`)).toBe(
      true,
    );
    c.playOut();
    expect(c.announcement()).not.toContain(turn);
    expect(c.announcement()).not.toContain(playedOutLine(2, 3));
  });

  it("gives the coach only the last played-out turn's events (#109)", () => {
    const c = make(waiting);
    c.playOut();
    const played = c.playedEvents().map((e) => e.type);
    expect(played.filter((t) => t === "ResidualKill")).toHaveLength(1);
    expect(c.playedEvents()).toEqual(skipAhead(waiting).last.events);
  });

  it("stops at a turn the caller must see", () => {
    const c = make(waiting);
    c.playOut((s) => s.turn === 3);
    expect(c.state().turn).toBe(3);
    expect(c.announcement()).toContain(playedOutLine(1, 2));
    expect(c.canPlayOut()).toBe(true);
  });

  it("is not offered while an arrival is still due, and Skip ahead adds no line", () => {
    const c = make({
      ...waiting,
      arrivals: [{ turn: 4, kind: "strep", size: 1, door: { x: 3, y: 0 } }],
    });
    expect(c.canPlayOut()).toBe(false);
    c.skipAhead();
    expect(c.announcement().startsWith(TURN_COPY.turns(1, 3))).toBe(true);
  });
});

describe("the turn announcement (#116)", () => {
  it("says what a turn did once it has played, and again after a replay", () => {
    const c = createController(
      () => base,
      () => {},
      { announcement: "opening" },
    );
    expect(c.announcement()).toBe("opening");
    c.endTurn();
    expect(c.mode()).toBe("playback");
    expect(c.announcement()).toBe("");
    c.skip();
    const said = turnAnnouncement(base, resolveTurn(base).events);
    expect(c.announcement()).toBe(said);
    c.replay();
    expect(c.announcement()).toBe("");
    c.skip();
    expect(c.announcement()).toBe(said);
    c.reset();
    expect(c.announcement()).toBe("");
  });
});

describe("the useful tiles T steps through (#136)", () => {
  // Germs and swarms listed backwards, so only sorting puts them in reading order.
  const jumbled: BattleState = {
    ...base,
    germs: [...base.germs].reverse(),
    swarms: [...base.swarms].reverse(),
  };
  const make = (options: { reducedMotion?: boolean } = {}) =>
    createController(
      () => jumbled,
      () => {},
      options,
    );
  const tiles = (c: ReturnType<typeof make>) =>
    c.usefulTiles().map((t) => `${t.x},${t.y}`);

  it("with nothing selected: the swarms without an order, or all if each has one", () => {
    const c = make();
    expect(tiles(c)).toEqual(["1,6", "3,6", "5,6"]);
    const order = (id: string, x: number, y: number) => {
      c.select(id);
      c.tap({ x, y });
      c.select(null);
    };
    order("s2", 3, 5);
    expect(tiles(c)).toEqual(["1,6", "5,6"]);
    order("s1", 1, 5);
    order("s3", 5, 5);
    expect(c.orders()).toHaveLength(3);
    expect(tiles(c)).toEqual(["1,6", "3,6", "5,6"]);
  });

  it("with a swarm selected: the germs it can engulf, then the tiles it can move to", () => {
    const c = make();
    c.select("s3");
    expect(tiles(c)).toEqual([
      ...["5,2", "6,4"],
      ...["5,3", "4,4", "5,4", "3,5", "4,5", "5,5", "6,5", "2,6", "4,6", "6,6"],
    ]);
  });

  it("with a charge picked: its targets, even with a swarm selected", () => {
    const c = make();
    c.select("s3");
    c.pickCharge("antibacterial");
    expect(tiles(c)).toEqual(["1,2", "6,4"]);
  });

  it("is empty for a picked charge with no target", () => {
    const c = createController(
      () => ({ ...base, germs: base.germs.filter((g) => g.size > 2) }),
      () => {},
    );
    c.pickCharge("antibacterial");
    expect(c.noTargets()).toBe(true);
    expect(c.usefulTiles()).toEqual([]);
  });

  it("is empty while a turn plays, and once the fight is over", () => {
    const playing = make();
    playing.endTurn();
    expect(playing.mode()).toBe("playback");
    expect(playing.usefulTiles()).toEqual([]);
    const c = make({ reducedMotion: true });
    for (let i = 0; i < 12 && !c.over(); i++) c.endTurn();
    expect(c.over()).toBe(true);
    expect(c.usefulTiles()).toEqual([]);
  });
});
