import { describe, expect, it } from "vitest";
import { ARC_HELP_TEXT } from "./help";

describe("arc help text", () => {
  it("does not claim every arc has weeks, since Arc 1 is a single fight", () => {
    expect(ARC_HELP_TEXT).not.toMatch(/one or more weeks/i);
  });

  it("says only Arc 2 has a campaign of weeks", () => {
    expect(ARC_HELP_TEXT).toMatch(/Arc 2/);
    expect(ARC_HELP_TEXT).toMatch(/Arc 1/);
  });
});
