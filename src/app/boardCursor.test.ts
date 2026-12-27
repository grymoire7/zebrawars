import { describe, expect, it } from "vitest";
import {
  arrowCursor,
  firstInReadingOrder,
  isArrow,
  openingTile,
  type ArrowKey,
} from "./boardCursor";

const board = { width: 7, height: 5 };
const from = (x: number, y: number, shown = true) => ({ at: { x, y }, shown });

describe("the board cursor", () => {
  it.each<[ArrowKey, { x: number; y: number }]>([
    ["ArrowUp", { x: 3, y: 1 }],
    ["ArrowDown", { x: 3, y: 3 }],
    ["ArrowLeft", { x: 2, y: 2 }],
    ["ArrowRight", { x: 4, y: 2 }],
  ])("%s moves it one tile", (key, at) => {
    expect(arrowCursor(from(3, 2), key, board)).toEqual({ at, shown: true });
  });

  it.each<[ArrowKey, number, number]>([
    ["ArrowUp", 3, 0],
    ["ArrowDown", 3, 4],
    ["ArrowLeft", 0, 2],
    ["ArrowRight", 6, 2],
  ])("%s stops at the edge", (key, x, y) => {
    expect(arrowCursor(from(x, y), key, board).at).toEqual({ x, y });
  });

  it("comes back where it was after the pointer hid it", () => {
    expect(arrowCursor(from(3, 2, false), "ArrowUp", board)).toEqual(
      from(3, 2),
    );
  });

  it("knows the arrow keys", () => {
    expect(isArrow("ArrowUp")).toBe(true);
    expect(isArrow("Enter")).toBe(false);
  });
});

describe("where the cursor starts", () => {
  const swarms = [
    { id: "s2", at: { x: 5, y: 1 } },
    { id: "s1", at: { x: 2, y: 4 } },
  ];

  it("is the first vessel while the swarms are placed", () => {
    const vessels = [
      { x: 1, y: 1 },
      { x: 5, y: 1 },
    ];
    expect(openingTile([], vessels)).toEqual({ x: 1, y: 1 });
  });

  it("is Swarm 1 without placement", () => {
    expect(openingTile(swarms, [])).toEqual({ x: 2, y: 4 });
  });
});

describe("reading order", () => {
  it("takes the highest row, then the leftmost tile", () => {
    expect(
      firstInReadingOrder([
        { x: 0, y: 3 },
        { x: 5, y: 1 },
        { x: 4, y: 1 },
      ]),
    ).toEqual({ x: 4, y: 1 });
  });

  it("is null with no tiles", () => {
    expect(firstInReadingOrder([])).toBeNull();
  });
});
