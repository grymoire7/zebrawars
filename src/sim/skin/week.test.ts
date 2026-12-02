import { describe, expect, it } from "vitest";
import { SKIN_BOARDS } from "./boards";
import { skinTierFor, skinWeekFor } from "./week";

const input = (
  over: Partial<Parameters<typeof skinWeekFor>[0]> = {},
): Parameters<typeof skinWeekFor>[0] => ({
  seed: 5,
  cycle: 2,
  goal: { points: 0, target: 10 },
  lastBoardId: null,
  ...over,
});

const freeze = <T>(o: T): T => {
  if (o && typeof o === "object") {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};

describe("skinTierFor", () => {
  it("is claim at the target and above, press below", () => {
    expect(skinTierFor({ points: 9, target: 10 })).toBe("press");
    expect(skinTierFor({ points: 10, target: 10 })).toBe("claim");
    expect(skinTierFor({ points: 14, target: 10 })).toBe("claim");
  });
});

describe("skinWeekFor", () => {
  it("is deterministic and does not mutate its input", () => {
    const i = freeze(input({ seed: 7, cycle: 3 }));
    const before = JSON.parse(JSON.stringify(i));
    expect(skinWeekFor(i)).toEqual(skinWeekFor(i));
    expect(i).toEqual(before);
  });
  it("seeds by (seed + cycle * 7919) >>> 0", () => {
    expect(skinWeekFor(input({ seed: 5, cycle: 2 })).seed).toBe(
      (5 + 2 * 7919) >>> 0,
    );
    expect(skinWeekFor(input({ seed: 4294967295, cycle: 3 })).seed).toBe(
      (4294967295 + 3 * 7919) >>> 0,
    );
  });
  it("gives different game seeds to different run seeds in the same cycle", () => {
    expect(skinWeekFor(input({ seed: 5 })).seed).not.toBe(
      skinWeekFor(input({ seed: 6 })).seed,
    );
  });
  it("gives a different seed each cycle", () => {
    const seeds = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map(
        (n) => skinWeekFor(input({ cycle: n })).seed,
      ),
    );
    expect(seeds.size).toBe(8);
  });
  it("is the claim tier once the goal is met, press below it", () => {
    expect(skinWeekFor(input({ goal: { points: 10, target: 10 } })).tier).toBe(
      "claim",
    );
    expect(skinWeekFor(input({ goal: { points: 9, target: 10 } })).tier).toBe(
      "press",
    );
  });
  it("never repeats the last board", () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (let cycle = 1; cycle <= 8; cycle++) {
        const last = SKIN_BOARDS[(seed + cycle) % SKIN_BOARDS.length].id;
        expect(
          skinWeekFor(input({ seed, cycle, lastBoardId: last })).boardId,
        ).not.toBe(last);
      }
    }
  });
  it("picks a known board with no last board", () => {
    expect(SKIN_BOARDS.map((b) => b.id)).toContain(
      skinWeekFor(input({ seed: 3 })).boardId,
    );
  });
});
