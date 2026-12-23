import { describe, expect, it } from "vitest";
import { version } from "../../package.json";
import { TITLE, TITLE_BETA, titleFor } from "./arcModel";
import { IS_BETA, isBeta } from "./beta";

describe("beta", () => {
  it("is every release before 1.0.0", () => {
    for (const v of ["0.1.0", "0.7.0", "0.10.12", "1.0.0-rc.1"])
      expect(isBeta(v), v).toBe(true);
  });

  it("ends at 1.0.0", () => {
    for (const v of ["1.0.0", "1.0.1", "1.2.0", "2.0.0", "10.0.0"])
      expect(isBeta(v), v).toBe(false);
  });

  it("follows the version in package.json", () => {
    expect(IS_BETA).toBe(isBeta(version));
  });

  it("is said in the title only while it lasts", () => {
    expect(titleFor(true)).toBe(TITLE_BETA);
    expect(titleFor(false)).toBe(TITLE);
  });
});
