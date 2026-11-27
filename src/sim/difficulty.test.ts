import { describe, expect, it } from "vitest";
import { DIFFICULTIES, difficultyOf } from "./difficulty";
import { PARAMS } from "./params";

describe("difficulty", () => {
  it("has params for exactly the listed difficulties", () => {
    for (const id of Object.keys(PARAMS.difficulty))
      expect(DIFFICULTIES).toContain(id);
    expect(Object.keys(PARAMS.difficulty).sort()).toEqual(
      [...DIFFICULTIES].sort(),
    );
  });

  it("standard changes nothing", () => {
    expect(PARAMS.difficulty.standard).toEqual({
      startEnergyLess: 0,
      weekRecoveryLess: 0,
      fullTurnsLess: 0,
    });
  });

  it("harder takes something off and adds nothing", () => {
    const deltas = Object.values(PARAMS.difficulty.harder);
    expect(Math.max(...deltas)).toBeGreaterThanOrEqual(1);
    for (const d of deltas) expect(d).toBeGreaterThanOrEqual(0);
  });

  it("reads an absent difficulty as standard", () => {
    expect(difficultyOf({})).toBe("standard");
    expect(difficultyOf({ difficulty: "harder" })).toBe("harder");
  });
});
