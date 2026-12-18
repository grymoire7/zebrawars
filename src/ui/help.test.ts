import { describe, expect, it } from "vitest";
import { battleSettings } from "../sim/params";
import { RULES_87_OFF } from "../sim/battle/testSupport";
import {
  ARC_HELP_TEXT,
  BATTLE_LINES,
  battleHelpLines,
  bigGermHelp,
  DIGEST_HELP,
  type HelpLines,
  placementHelp,
} from "./help";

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

describe("battle help for #87's rules", () => {
  const titles = (lines: HelpLines) => lines.map(([title]) => title);

  it("is the usual help with #87's rules off", () => {
    const off = { ...battleSettings("full"), ...RULES_87_OFF };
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
