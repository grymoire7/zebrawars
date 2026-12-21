import { describe, expect, it } from "vitest";
import { battleFromLoadout } from "../sim/battle/setup";
import { PLACE_FIRST, turnProblems } from "../sim/battle/resolve";
import {
  DEFAULT_OPTIONS,
  loadoutFor,
  parseLoadoutParams,
  writeLoadoutParams,
} from "./loadoutOptions";

describe("parseLoadoutParams", () => {
  it("uses the defaults when nothing is given", () => {
    expect(parseLoadoutParams(new URLSearchParams(""))).toEqual(
      DEFAULT_OPTIONS,
    );
  });

  it("reads med, doctor and residual, clamping to 0..1", () => {
    const o = parseLoadoutParams(
      new URLSearchParams("med=0.6&doctor=1&residual=3"),
    );
    expect(o).toEqual({
      med: 0.6,
      doctor: true,
      residual: 1,
    });
  });

  it("falls back on junk", () => {
    const o = parseLoadoutParams(new URLSearchParams("med=abc&doctor=no"));
    expect(o).toEqual(DEFAULT_OPTIONS);
  });
});

describe("writeLoadoutParams", () => {
  it("round-trips and leaves defaults out of the URL", () => {
    const url = new URL("http://x/?scenario=duel&seed=4");
    const o = { med: 0.3, doctor: true, residual: 0.5 };
    writeLoadoutParams(url, o);
    expect(parseLoadoutParams(url.searchParams)).toEqual(o);
    writeLoadoutParams(url, DEFAULT_OPTIONS);
    expect(url.search).toBe("?scenario=duel&seed=4");
  });
});

describe("loadoutFor", () => {
  it("builds the battle the levers describe", () => {
    const b = battleFromLoadout(
      loadoutFor("first-board", 1, {
        med: 0.5,
        doctor: true,
        residual: 0.4,
      }),
    );
    expect(b.meds.level).toBe(0.5);
    expect(b.meds.charges.strong).toBeGreaterThan(0);
    expect(b.residualKillChance).toBe(0.4);
    expect(b.scenario).toBe("first-board");
  });

  it("matches the plain scenario at the defaults", () => {
    const plain = battleFromLoadout(loadoutFor("duel", 7, DEFAULT_OPTIONS));
    expect(plain.meds.level).toBe(1);
    expect(plain.meds.charges.strong).toBe(0);
  });

  it("builds both battle kinds with #87's rules", () => {
    const o = DEFAULT_OPTIONS;
    const full = battleFromLoadout(loadoutFor("first-board", 1, o));
    const skirmish = battleFromLoadout(loadoutFor("skirmish", 1, o));
    expect(full.settings.moveRange).toBe(2);
    expect(skirmish).toMatchObject({ maxTurns: 5, settings: { moveRange: 2 } });
    // Both open with the swarms off the board, waiting to be placed.
    expect([full.swarms, skirmish.swarms]).toEqual([[], []]);
    expect(turnProblems(full, [])).toEqual([PLACE_FIRST]);
  });

  it("opens the tutorial fights with placement, the germs on the tiles the story needs", () => {
    const o = DEFAULT_OPTIONS;
    for (const name of ["tutorial-a", "tutorial-b"] as const) {
      const b = battleFromLoadout(loadoutFor(name, 54, o));
      expect(b.swarms).toEqual([]);
      expect(turnProblems(b, [])).toEqual([PLACE_FIRST]);
      expect(b.settings.vessels).toEqual(
        battleFromLoadout(loadoutFor("first-board", 54, o)).settings.vessels,
      );
      // Its germs and its second mold keep their hand-placed tiles.
      expect(b.germs.map((p) => p.at)).toEqual([
        { x: 6, y: 2 },
        { x: 6, y: 0 },
      ]);
      expect(b.arrivals.map((a) => a.door)).toEqual([{ x: 0, y: 3 }]);
    }
  });

  it("keeps a residual chance the scenario fixes (tutorial-a) and fills in the rest", () => {
    const o = { ...DEFAULT_OPTIONS, residual: 0.25 };
    expect(battleFromLoadout(loadoutFor("tutorial-a", 54, o))).toMatchObject({
      residualKillChance: 0,
      maxTurns: 3,
    });
    expect(
      battleFromLoadout(loadoutFor("tutorial-b", 54, o)).residualKillChance,
    ).toBe(0.25);
  });
});
