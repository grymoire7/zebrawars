import { describe, expect, it } from "vitest";
import { ARC_HELP_TEXT, BATTLE_LINES, DIGEST_HELP } from "./help";

describe("arc help text", () => {
  it("does not claim every arc has weeks, since Arc 1 is a single fight", () => {
    expect(ARC_HELP_TEXT).not.toMatch(/one or more weeks/i);
  });

  it("does not promise a per-week summary, since a week ends on the outcome card", () => {
    expect(ARC_HELP_TEXT).not.toMatch(/summary/i);
  });

  it("keeps the Plan, Battle, Reflect tagline", () => {
    expect(ARC_HELP_TEXT).toMatch(/Plan, Battle, Reflect/);
  });

  it("says only Arc 2 has a campaign of weeks", () => {
    expect(ARC_HELP_TEXT).toMatch(/Arc 2/);
    expect(ARC_HELP_TEXT).toMatch(/Arc 1/);
  });
});

describe("battle help", () => {
  it("explains the digest turn right after engulfing and walling off", () => {
    const titles = BATTLE_LINES.map(([title]) => title);
    const at = titles.indexOf("Engulfing");
    expect(titles.slice(at, at + 3)).toEqual([
      "Engulfing",
      "Wall off",
      DIGEST_HELP[0],
    ]);
    expect(BATTLE_LINES).toContainEqual(DIGEST_HELP);
  });
});
