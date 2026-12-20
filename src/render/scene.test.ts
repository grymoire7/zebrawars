import { describe, expect, it } from "vitest";
import { framedBoardBox } from "./scene";

const EXTENT = { width: 7, depth: 7 };

describe("framedBoardBox", () => {
  for (const [w, h] of [
    [800, 700],
    [360, 270],
    [360, 600],
  ] as const) {
    it(`keeps the whole board below a reserved top band at ${w}x${h}`, () => {
      const box = framedBoardBox(EXTENT, w, h, 90);
      expect(box.top).toBeGreaterThanOrEqual(90);
      expect(box.bottom).toBeLessThanOrEqual(h);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(w);
    });
  }

  it("with no band, the board sits higher on the canvas", () => {
    const top = (band: number) => framedBoardBox(EXTENT, 800, 500, band).top;
    expect(top(0)).toBeLessThan(top(120) - 50);
  });
});
