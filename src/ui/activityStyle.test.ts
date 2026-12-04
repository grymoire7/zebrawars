import { describe, expect, it } from "vitest";
import { ACTIVITY_IDS } from "../sim/life/activities";
import { PALETTE, type PaletteName } from "../theme/palette";
import {
  ACTIVITY_FAMILY,
  ACTIVITY_ICON,
  activityAccent,
  activityTint,
} from "./activityStyle";

function luminance(color: string): number {
  const ch = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

function contrast(a: PaletteName, b: PaletteName): number {
  const [hi, lo] = [luminance(PALETTE[a]), luminance(PALETTE[b])].sort(
    (x, y) => y - x,
  );
  return (hi! + 0.05) / (lo! + 0.05);
}

const ids = [...ACTIVITY_IDS, "rest"];

describe("card styles", () => {
  for (const id of ids) {
    it(`${id} has a family, an icon and palette tokens`, () => {
      expect(ACTIVITY_FAMILY[id], "family").toBeDefined();
      expect(ACTIVITY_ICON[id], "icon").toBeTruthy();
      expect(PALETTE[activityAccent(id)], "accent").toBeDefined();
      expect(PALETTE[activityTint(id)], "tint").toBeDefined();
    });
    it(`${id} icon ink, text and accent meet contrast`, () => {
      expect(contrast("bg", activityAccent(id))).toBeGreaterThanOrEqual(4.5);
      expect(contrast("text", activityTint(id))).toBeGreaterThanOrEqual(4.5);
      expect(contrast("text-muted", activityTint(id))).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        contrast(activityAccent(id), activityTint(id)),
      ).toBeGreaterThanOrEqual(3);
    });
  }

  it("each card has its own icon", () => {
    const paths = ids.map((id) => ACTIVITY_ICON[id]);
    expect(new Set(paths).size).toBe(ids.length);
  });

  it("families have distinct accents", () => {
    const fams = [...new Set(Object.values(ACTIVITY_FAMILY))];
    const colors = fams.map((f) => PALETTE[`activity-${f}` as PaletteName]);
    expect(new Set(colors).size).toBe(fams.length);
  });
});
