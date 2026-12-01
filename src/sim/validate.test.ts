import { describe, expect, it } from "vitest";
import {
  createCampaign,
  resolveSkin,
  type Campaign,
  type CycleResult,
} from "./campaign";
import { CAMPAIGN_BOTS, playLifeWeek } from "./campaignBots";
import { skinSkirmish } from "./skirmish";
import { validateCampaign } from "./validate";

function skinWeek(seed: number): Campaign {
  const c = playLifeWeek(createCampaign({ seed }).state, {
    ...CAMPAIGN_BOTS.home(() => 0),
    doctor: "never",
  });
  return resolveSkin(c, "cleared", 7).state;
}

describe("validating a skirmish result", () => {
  it("accepts a skin skirmish with no battle behind it", () => {
    const c = skinWeek(7);
    expect(c.battle).toBeNull();
    expect(validateCampaign(c)).toEqual([]);
  });

  it("rejects a lung skirmish with no battle", () => {
    const c = skinWeek(7);
    const result = c.result as Extract<CycleResult, { kind: "skirmish" }>;
    const lung: Campaign = {
      ...c,
      result: {
        ...result,
        game: "lung",
        outcome: { ...result.outcome, game: "lung" },
      },
    };
    expect(validateCampaign(lung)).toContain("battleKind and battle disagree");
  });

  it("rejects a skin outcome that is not graded and scored as a skin skirmish", () => {
    const c = skinWeek(7);
    const result = c.result as Extract<CycleResult, { kind: "skirmish" }>;
    const bad = (outcome: typeof result.outcome) =>
      validateCampaign({ ...c, result: { ...result, outcome } });
    expect(bad(skinSkirmish("cleared", 7))).toEqual([]);
    expect(bad({ ...result.outcome, energy: 3 })).not.toEqual([]);
    expect(bad({ ...result.outcome, game: "lung" })).not.toEqual([]);
  });

  it("reports a battleKind that disagrees with the result kind", () => {
    const c = skinWeek(7);
    expect(validateCampaign({ ...c, battleKind: "full" })).toContain(
      "result and battleKind disagree",
    );
    // A full battle's result against a skirmish battleKind.
    const full = {
      ...c,
      result: {
        kind: "battle",
        battleKind: "full",
        reasons: [],
        outcome: {},
      } as unknown as CycleResult,
    };
    expect(validateCampaign(full)).toContain("result and battleKind disagree");
  });
});
