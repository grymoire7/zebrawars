import { afterEach, describe, expect, it } from "vitest";
import { MAX_LABEL_BOOST, setLabelBoost, sizeLabel } from "./labels";
import { vec3 } from "./viewTestKit";

/** A sprite stand-in: sizeLabel reads only the material's aspect and writes the scale. */
const sprite = (aspect: number) =>
  ({ material: { userData: { aspect } }, scale: vec3() }) as never as {
    scale: { x: number; y: number };
  };

afterEach(() => setLabelBoost(1000, 1000));

describe("sizeLabel", () => {
  it("lets the phone boost enlarge a label up to its width cap and no further", () => {
    setLabelBoost(360, 300); // a phone board: the boost is at its ceiling
    const s = sprite(3);
    sizeLabel(s as never, 0.2, 0.9);
    expect(s.scale.x).toBeCloseTo(0.9);
    expect(s.scale.y).toBeCloseTo(0.3);
  });

  it("keeps the full boost when the cap leaves room for it", () => {
    setLabelBoost(360, 300);
    const s = sprite(2);
    sizeLabel(s as never, 0.2, 2);
    expect(s.scale.y).toBeCloseTo(0.2 * MAX_LABEL_BOOST);
  });

  it("never shrinks a label below its unboosted height", () => {
    setLabelBoost(1280, 800); // a desktop board: no boost
    const s = sprite(4);
    sizeLabel(s as never, 0.36, 0.9);
    expect(s.scale.y).toBeCloseTo(0.36);
    expect(s.scale.x).toBeCloseTo(1.44);
  });
});
