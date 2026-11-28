import { describe, expect, it } from "vitest";
import { DOT_CAP, dotSlots } from "./pieces";

describe("dotSlots", () => {
  it("draws up to eight cells", () => {
    expect(DOT_CAP).toBe(8);
    expect(dotSlots(DOT_CAP + 4)).toHaveLength(8);
  });

  it("returns min(n, DOT_CAP) positions", () => {
    for (let n = 0; n <= 12; n++)
      expect(dotSlots(n).length).toBe(Math.min(n, DOT_CAP));
  });

  it("keeps every position within 0.34 of the tile centre", () => {
    for (const p of dotSlots(12))
      expect(Math.hypot(p.x, p.z)).toBeLessThan(0.34);
  });

  it("keeps positions at least 0.12 apart", () => {
    for (let n = 0; n <= 12; n++) {
      const s = dotSlots(n);
      for (let i = 0; i < s.length; i++)
        for (let j = i + 1; j < s.length; j++)
          expect(
            Math.hypot(s[i]!.x - s[j]!.x, s[i]!.z - s[j]!.z),
          ).toBeGreaterThanOrEqual(0.12);
    }
  });

  it("never moves earlier positions as n grows", () => {
    for (let n = 0; n <= 12; n++)
      for (let k = 0; k <= n; k++)
        expect(dotSlots(n).slice(0, k)).toEqual(dotSlots(k));
  });
});
