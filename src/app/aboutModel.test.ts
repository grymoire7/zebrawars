import { describe, expect, it } from "vitest";
import { ABOUT_COPY, aboutCard } from "./aboutModel";

describe("aboutCard", () => {
  it("gives the version it is told, first", () => {
    expect(aboutCard("0.9.0", true).lines[0]).toContain("0.9.0");
  });

  it("explains the beta only while it lasts", () => {
    expect(aboutCard("0.9.0", true).lines).toContain(ABOUT_COPY.beta);
    expect(aboutCard("1.0.0", false).lines).not.toContain(ABOUT_COPY.beta);
  });

  it("says the beta is still being tested and that feedback helps", () => {
    expect(ABOUT_COPY.beta).toMatch(/test/);
    expect(ABOUT_COPY.beta).toMatch(/feedback/i);
  });
});
