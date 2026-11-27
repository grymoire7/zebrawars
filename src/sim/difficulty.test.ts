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

  it("harder takes at least one off each lever", () => {
    const h = PARAMS.difficulty.harder;
    expect(h.startEnergyLess).toBeGreaterThanOrEqual(1);
    expect(h.weekRecoveryLess).toBeGreaterThanOrEqual(1);
    expect(h.fullTurnsLess).toBeGreaterThanOrEqual(1);
  });

  it("reads an absent difficulty as standard", () => {
    expect(difficultyOf({})).toBe("standard");
    expect(difficultyOf({ difficulty: "harder" })).toBe("harder");
  });
});
