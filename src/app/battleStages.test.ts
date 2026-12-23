import { describe, expect, it } from "vitest";
import { firstBoardFixed } from "../sim/battle/testSupport";
import { battleFromLoadout } from "../sim/battle/setup";
import { firstBoardLoadout } from "../sim/scenarios";
import type { Loadout } from "../sim/life/loadout";
import { createBattleStages } from "./battleStages";
import { placedLine } from "./placementModel";
import { germCount } from "../sim/germNames";
import { TURN_COPY } from "./turnAnnouncement";

// first-board's vessels with the new rules (see placementController.test.ts).
const V = {
  a: { x: 1, y: 1 },
  c: { x: 3, y: 3 },
  d: { x: 1, y: 5 },
  e: { x: 5, y: 5 },
};

const make = (loadout: Loadout = firstBoardLoadout(1)) =>
  createBattleStages(
    () => battleFromLoadout(loadout),
    () => {},
    { reducedMotion: true },
  );

describe("the battle stages (#96)", () => {
  it("opens a placed fight in placement, with no battle controller yet", () => {
    const s = make();
    expect(s.stage()).toBe("placement");
    expect(s.placement()).not.toBeNull();
    expect(s.battle()).toBeNull();
    expect(s.active()).toBe(s.placement());
  });

  it("opens a fight without vessels in the battle stage", () => {
    const s = createBattleStages(
      () => firstBoardFixed(1),
      () => {},
    );
    expect(s.stage()).toBe("turns");
    expect(s.battle()?.state().turn).toBe(1);
  });

  it("hands the placed battle to the battle controller on Place, and turn 1 plays", () => {
    const s = make();
    s.placement()!.tap(V.a);
    s.placement()!.tap(V.c);
    expect(s.place()).toBe(false);
    expect(s.stage()).toBe("placement");
    s.placement()!.tap(V.e);
    expect(s.place()).toBe(true);
    expect(s.stage()).toBe("turns");
    expect(s.placement()).toBeNull();
    const b = s.battle()!;
    expect(s.active()).toBe(b);
    expect(b.mode()).toBe("plan");
    expect(b.state().turn).toBe(1);
    expect(b.state().swarms.map((w) => [w.id, w.at])).toEqual([
      ["s1", V.a],
      ["s2", V.c],
      ["s3", V.e],
    ]);
    b.endTurn();
    expect(b.state().turn).toBe(2);
  });

  it("keeps the pointer's tile across Place, for the info card", () => {
    const s = make();
    for (const at of [V.a, V.c, V.e]) s.placement()!.tap(at);
    const germ = { x: 1, y: 2 };
    s.placement()!.hover(germ);
    const card = s.placement()!.info();
    expect(card).not.toBeNull();
    s.place();
    expect(s.battle()!.hovered()).toEqual(germ);
    expect(s.battle()!.info()?.title).toBe(card!.title);
  });

  it("announces a hidden germ that Place finds beside a vessel, then each turn", () => {
    const s = make({
      ...firstBoardLoadout(1),
      reservoirs: [
        { kind: "staph", size: 2, hidden: true, at: { x: 1, y: 4 } },
      ],
    });
    const p = s.placement()!;
    p.tap(V.a);
    p.tap(V.c);
    p.tap(V.d);
    expect(s.announcement()).toBe(placedLine("s3", V.d));
    s.place();
    const b = s.battle()!;
    expect(b.state().germs.find((g) => g.kind === "staph")?.hidden).toBe(false);
    expect(b.playedEvents()).toMatchObject([
      { type: "Revealed", swarmId: "s3", at: { x: 1, y: 4 } },
    ]);
    expect(s.announcement()).toBe(TURN_COPY.found(germCount("staph", 1)));
    b.endTurn();
    expect(s.announcement().startsWith(TURN_COPY.turn(1))).toBe(true);
  });

  it("goes back to placement with every swarm off the board on reset", () => {
    const s = make();
    s.placement()!.tap(V.a);
    s.reset();
    expect(s.placement()!.displayState().swarms).toEqual([]);
    for (const at of [V.a, V.c, V.e]) s.placement()!.tap(at);
    s.place();
    s.battle()!.setSpeed(2);
    s.reset();
    expect(s.stage()).toBe("placement");
    expect(s.placement()!.displayState().swarms).toEqual([]);
    expect(s.announcement()).toBe("");
    for (const at of [V.a, V.c, V.e]) s.placement()!.tap(at);
    s.place();
    // The player's playback speed is kept across a restart.
    expect(s.battle()!.speed()).toBe(2);
  });
});

describe("what the screen reads from the stage that is on (#96)", () => {
  it("reads the placement, with the fight's parts empty, while the swarms are placed", () => {
    const s = make();
    s.placement()!.tap(V.a);
    const v = s.view();
    expect(v.placing).toBe(true);
    expect(v.unplaced).toBe(2);
    expect(v.vessels).toHaveLength(5);
    expect(v.canEndTurn).toBe(false);
    expect(v.charges).toEqual([]);
    expect(v.orders).toEqual([]);
    expect(v.playback).toBeNull();
    expect(v.over).toBe(false);
    for (const at of [V.c, V.e]) s.placement()!.tap(at);
    expect(s.view().canEndTurn).toBe(true);
  });

  it("reads the fight once the swarms are on the board", () => {
    const s = make();
    for (const at of [V.a, V.c, V.e]) s.placement()!.tap(at);
    s.place();
    const v = s.view();
    expect(v.placing).toBe(false);
    expect(v.unplaced).toBe(0);
    expect(v.vessels).toEqual([]);
    expect(v.canEndTurn).toBe(true);
    expect(v.charges.map((c) => c.charge)).toEqual(
      s
        .battle()!
        .charges()
        .map((c) => c.charge),
    );
    expect(v.charges.length).toBeGreaterThan(0);
  });
});
