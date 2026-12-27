import { describe, expect, it } from "vitest";
import { battleFromLoadout } from "../sim/battle/setup";
import { firstBoardLoadout } from "../sim/scenarios";
import { UNPLACED_LABEL } from "./info";
import { createPlacementController } from "./placementController";
import { pickedUpLine, placedLine } from "./placementModel";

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
    createPlacementController(
      battleFromLoadout(firstBoardLoadout(1)),
      () => {},
    );
  const placedAt = (c: ReturnType<typeof make>) =>
    c.displayState().swarms.map((s) => [s.id, s.at]);

  it("opens with the vessels highlighted, no swarm and Place unavailable", () => {
    const c = make();
    expect(c.vessels()).toEqual([V.a, V.b, V.c, V.d, V.e]);
    expect(c.displayState().swarms).toEqual([]);
    expect(c.canPlace()).toBe(false);
  });

  it("offers T the free vessels in reading order (#136)", () => {
    const battle = battleFromLoadout(firstBoardLoadout(1));
    // Listed backwards, with a germ on one of them.
    const c = createPlacementController(
      {
        ...battle,
        settings: { ...battle.settings, vessels: [V.e, V.d, V.c, V.b, V.a] },
        germs: battle.germs.map((g, i) => (i === 0 ? { ...g, at: V.c } : g)),
      },
      () => {},
    );
    expect(c.usefulTiles()).toEqual([V.a, V.b, V.d, V.e]);
    c.tap(V.b);
    expect(c.usefulTiles()).toEqual([V.a, V.d, V.e]);
    // Selecting a swarm changes nothing: it still has to go on a free vessel.
    c.select("s1");
    expect(c.usefulTiles()).toEqual([V.a, V.d, V.e]);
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

  it("offers Place only with all three placed, and Place puts them on the board for turn 1", () => {
    const c = make();
    c.tap(V.a);
    c.tap(V.c);
    expect(c.canPlace()).toBe(false);
    expect(c.place()).toBeNull();
    expect(c.problems()).not.toEqual([]);
    c.tap(V.e);
    expect(c.problems()).toEqual([]);
    expect(c.canPlace()).toBe(true);
    const placed = c.place();
    expect(placed?.state.turn).toBe(1);
    expect(placed?.state.placing).toBeUndefined();
    expect(placed?.state.swarms.map((s) => [s.id, s.at])).toEqual([
      ["s1", V.a],
      ["s2", V.c],
      ["s3", V.e],
    ]);
  });

  it("picks a swarm by its number key, placed or not", () => {
    const c = make();
    c.pickNumber(2);
    expect(c.selected()).toBe("s2");
    // There is no swarm 9: the selection stays.
    c.pickNumber(9);
    expect(c.selected()).toBe("s2");
    expect(c.statuses().map((s) => s.label)).toEqual([
      UNPLACED_LABEL,
      UNPLACED_LABEL,
      UNPLACED_LABEL,
    ]);
  });
});

describe("the placement lines", () => {
  it("name a swarm by its number, not its id", () => {
    const at = { x: 1, y: 5 };
    expect(placedLine("s1", at)).toBe("Swarm 1 placed on the vessel at 1,5.");
    expect(pickedUpLine("s3", at)).toBe(
      "Swarm 3 picked up from the vessel at 1,5.",
    );
  });
});
