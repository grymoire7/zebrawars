import { describe, expect, it } from "vitest";
import { battleSettings } from "../sim/params";
import { RULES_112_OFF, RULES_87_OFF } from "../sim/battle/testSupport";
import {
  ARC_HELP_TEXT,
  BATTLE_LINES,
  battleHelpLines,
  bigGermHelp,
  DIGEST_HELP,
  granulomaHelp,
  type HelpLines,
  ORDERS_HELP,
  ORDERS_HELP_NO_WALL,
  placementHelp,
  WALL_OFF_HELP,
} from "./help";

describe("arc help text", () => {
  it("does not claim every arc has weeks, since Arc 1 is two short fights", () => {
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

  it("agrees with Arc 1's intro that it is two short fights", () => {
    expect(ARC_HELP_TEXT).toMatch(/Arc 1 is one story in two short fights/);
  });
});

describe("battle help", () => {
  it("explains the digest turn right after engulfing and walling off", () => {
    const titles = BATTLE_LINES.map(([title]) => title);
    const at = titles.indexOf("Engulfing");
    expect(titles.slice(at, at + 3)).toEqual([
      "Engulfing",
      WALL_OFF_HELP[0],
      DIGEST_HELP[0],
    ]);
    expect(BATTLE_LINES).toContainEqual(DIGEST_HELP);
  });
});

describe("battle help for #87's rules", () => {
  const titles = (lines: HelpLines) => lines.map(([title]) => title);

  it("is the usual help with #87's rules off", () => {
    const off = {
      ...battleSettings("full"),
      ...RULES_87_OFF,
      ...RULES_112_OFF,
    };
    expect(battleHelpLines(off)).toEqual(BATTLE_LINES);
  });

  it("explains placement right after the aim when placement is on", () => {
    const settings = battleSettings("full");
    const lines = battleHelpLines(settings);
    const help = placementHelp(settings.moveRange);
    expect(titles(lines).slice(0, 3)).toEqual([
      BATTLE_LINES[0]![0],
      help[0],
      BATTLE_LINES[1]![0],
    ]);
    expect(lines).toContainEqual(help);
  });

  it("explains big germs right after the digest turn when big germs are on", () => {
    const settings = battleSettings("full");
    const lines = battleHelpLines(settings);
    const help = bigGermHelp(settings.bigGermSize!, settings.fightHeat);
    const at = titles(lines).indexOf(DIGEST_HELP[0]);
    expect(lines[at + 1]).toEqual(help);
  });

  it("leaves big germs out when they are off, even with placement on", () => {
    const settings = { ...battleSettings("full"), bigGermSize: null };
    const lines = battleHelpLines(settings);
    expect(titles(lines)).not.toContain(bigGermHelp(3, 1)[0]);
    expect(titles(lines)).toContain(placementHelp(settings.moveRange)[0]);
  });

  it("names the battle's move range", () => {
    expect(placementHelp(2)[1]).toMatch(/\b2 tiles\b/);
    expect(placementHelp(3)[1]).toMatch(/\b3 tiles\b/);
  });
});

describe("battle help for #112's rules", () => {
  const settings = battleSettings("full");

  it("explains granulomas in place of the wall-off order when only the body walls off", () => {
    const lines = battleHelpLines(settings);
    const help = granulomaHelp(settings.carried.autoWallAfter!);
    expect(lines).not.toContainEqual(WALL_OFF_HELP);
    expect(lines[lines.findIndex(([t]) => t === "Engulfing") + 1]).toEqual(
      help,
    );
    expect(help[1]).toMatch(/\b3 turns\b/);
  });

  it("drops wall off from the orders a swarm can take", () => {
    const lines = battleHelpLines(settings);
    expect(lines).toContainEqual(ORDERS_HELP_NO_WALL);
    expect(lines).not.toContainEqual(ORDERS_HELP);
  });

  it("leaves granulomas out when the body never walls off either", () => {
    const none = {
      ...settings,
      carried: { ...settings.carried, autoWallAfter: null },
    };
    const lines = battleHelpLines(none);
    expect(lines.map(([t]) => t)).not.toContain(granulomaHelp(3)[0]);
  });
});
