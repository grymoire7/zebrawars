import { describe, expect, it } from "vitest";

// Only src/sim/skirmish.ts decides what the skirmish game means. The app and the ui ask its
// helpers (canReplay, hasBattleToShow, showsTissue) instead of comparing the game themselves.
const sources = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(["/src/app/**/*.ts", "/src/ui/**/*.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ).filter(([path]) => !path.endsWith(".test.ts")),
);

describe("the skirmish game", () => {
  it("scans the app and ui sources", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  it("is never compared outside the skirmish module", () => {
    const offenders = Object.entries(sources)
      .filter(([, text]) => /\bgame\s*[!=]==?\s*"(skin|lung)"/.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
