import { describe, expect, it } from "vitest";
import {
  createCampaign,
  endWeek,
  resolveSkin,
  startSkin,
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
  return resolveSkin(startSkin(c).state, "cleared", 7).state;
}

function inSkin(seed: number): Campaign {
  const c = playLifeWeek(createCampaign({ seed }).state, {
    ...CAMPAIGN_BOTS.home(() => 0),
    doctor: "never",
  });
  return startSkin(c).state;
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

describe("validating skin mode", () => {
  it("accepts a campaign in skin mode", () => {
    expect(validateCampaign(inSkin(7))).toEqual([]);
  });

  it("rejects each impossible skin-mode state", () => {
    const c = inSkin(7);
    expect(validateCampaign({ ...c, skin: null })).not.toEqual([]);
    expect(validateCampaign({ ...c, battleKind: "full" })).not.toEqual([]);
    expect(validateCampaign({ ...c, battleKind: null })).not.toEqual([]);
    const loadout = { reservoirs: [] } as unknown as Campaign["loadout"];
    expect(validateCampaign({ ...c, loadout })).not.toEqual([]);
    const other = createCampaign({ seed: 7 }).state;
    const battle = endWeek(
      playLifeWeek(
        other,
        CAMPAIGN_BOTS.risky(() => 0.5),
      ),
    ).state.battle;
    expect(battle).not.toBeNull();
    expect(validateCampaign({ ...c, battle })).not.toEqual([]);
  });

  it("rejects a skin outside skin mode", () => {
    const c = inSkin(7);
    expect(validateCampaign({ ...c, mode: "life" })).not.toEqual([]);
    const done = skinWeek(7);
    expect(validateCampaign({ ...done, skin: c.skin })).not.toEqual([]);
  });
});
