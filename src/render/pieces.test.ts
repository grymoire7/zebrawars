import { describe, expect, it } from "vitest";
import {
  BEAD_OUTLINE,
  DOT_CAP,
  NEUTROPHIL_FLATTEN,
  dotHalfExtent,
  dotRadius,
  dotSlots,
} from "./pieces";

/** Half a tile, less a margin so a cell never reaches the gap between cells. */
const TILE_REACH = 0.4;

describe("dotSlots", () => {
  it("draws up to eight cells", () => {
    expect(DOT_CAP).toBe(8);
    expect(dotSlots(DOT_CAP + 4)).toHaveLength(8);
  });

  it("returns min(n, DOT_CAP) positions", () => {
    for (let n = 0; n <= 12; n++)
      expect(dotSlots(n).length).toBe(Math.min(n, DOT_CAP));
  });

  it("draws a lone dot at full size and smaller ones when they share a tile", () => {
    expect(dotRadius(0)).toBe(0.11);
    expect(dotRadius(1)).toBe(0.11);
    for (let n = 2; n <= 12; n++) {
      expect(dotRadius(n)).toBeGreaterThan(0);
      expect(dotRadius(n)).toBeLessThan(0.11);
      expect(dotRadius(n)).toBeLessThanOrEqual(dotRadius(n - 1));
    }
  });

  it("measures a dot by the wider of the flattened cell and the outlined bead", () => {
    for (let n = 0; n <= 12; n++)
      expect(dotHalfExtent(n)).toBeCloseTo(
        Math.max(
          NEUTROPHIL_FLATTEN[0] * dotRadius(n),
          dotRadius(n) + BEAD_OUTLINE,
        ),
        12,
      );
  });

  it("keeps every drawn cell inside its tile", () => {
    for (let n = 1; n <= 12; n++)
      for (const p of dotSlots(n))
        expect(Math.hypot(p.x, p.z) + dotHalfExtent(n)).toBeLessThanOrEqual(
          TILE_REACH,
        );
  });

  it("never lets two drawn cells touch", () => {
    for (let n = 2; n <= 12; n++) {
      const s = dotSlots(n);
      for (let i = 0; i < s.length; i++)
        for (let j = i + 1; j < s.length; j++)
          expect(
            Math.hypot(s[i]!.x - s[j]!.x, s[i]!.z - s[j]!.z),
          ).toBeGreaterThanOrEqual(2 * dotHalfExtent(n));
    }
  });

  it("never moves earlier positions as n grows", () => {
    for (let n = 0; n <= 12; n++)
      for (let k = 0; k <= n; k++)
        expect(dotSlots(n).slice(0, k)).toEqual(dotSlots(k));
  });
});
