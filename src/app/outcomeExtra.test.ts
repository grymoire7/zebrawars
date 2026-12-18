import { describe, expect, it } from "vitest";
import { placed } from "../sim/battle/testSupport";
import type { BattleState } from "../sim/types";
import {
  battleTurn,
  weekEndPreview,
  createCampaign,
  endWeek,
  resolveSkin,
  startSkin,
  syncBattle,
  type Campaign,
  type CampaignOptions,
} from "../sim/campaign";
import { CAMPAIGN_BOTS, playLifeWeek } from "../sim/campaignBots";
import { outcomeExtraFor } from "./outcomeExtra";

/** Week 1 at home (nothing placed, no doctor): always a skirmish. */
function homeWeek(seed: number, opts: Partial<CampaignOptions> = {}): Campaign {
  const c = createCampaign({ seed, ...opts }).state;
  return playLifeWeek(c, { ...CAMPAIGN_BOTS.home(() => 0), doctor: "never" });
}

/** A lung skirmish ended with zero orders, so the germs are left loose. */
function lungNotCleared(seed: number, opts: Partial<CampaignOptions> = {}) {
  let c = endWeek(homeWeek(seed, opts)).state;
  c = syncBattle(c, placed(c.battle as BattleState)).state;
  while (c.mode === "battle") c = battleTurn(c, []).state;
  return c;
}

const skin = (
  seed: number,
  grade: "cleared" | "notCleared",
  opts: Partial<CampaignOptions> = {},
) => resolveSkin(startSkin(homeWeek(seed, opts)).state, grade, 5).state;

const fightRow = (c: Campaign) =>
  outcomeExtraFor(c).week?.find((r) => r.label === "Fight")?.text ?? "";

describe("outcomeExtraFor", () => {
  it.each([
    ["a lung skirmish", lungNotCleared(2)],
    ["a skin skirmish", skin(2, "notCleared")],
    ["a cleared skin skirmish", skin(2, "cleared")],
  ])("describes the week after %s", (_name, c) => {
    const carry = weekEndPreview(c);
    const extra = outcomeExtraFor(c);
    expect(c.mode).toBe("outcome");
    expect(extra).toMatchObject({
      nextLabel: "Start week 2",
      lastWeek: false,
      energyNext: carry.energy.next,
      kept: carry.kept.length,
      dropped: carry.dropped.length,
    });
    expect(extra.week?.length).toBeGreaterThan(0);
  });

  it("reads the same Fight words for a skin and a lung skirmish", () => {
    // The skin game has no tissue, so its row has the words alone; a lung row adds the tissue.
    expect(fightRow(skin(2, "notCleared"))).toBe("still stirring");
    expect(fightRow(lungNotCleared(2))).toMatch(/^still stirring, tissue /);
    expect(fightRow(skin(2, "cleared"))).toBe("all quiet");
  });

  it("gives the same luck and still-hard lines for a skin and a lung skirmish", () => {
    const lung = outcomeExtraFor(lungNotCleared(2));
    const notCleared = outcomeExtraFor(skin(2, "notCleared"));
    expect(lung.luck).toBeTruthy();
    expect(notCleared.luck).toBe(lung.luck);
    expect(notCleared.stillHard).toBe(lung.stillHard);
    expect(outcomeExtraFor(skin(2, "cleared")).luck).toBeTruthy();
  });

  it("leaves Replay to the skirmish outcome, never to the extra", () => {
    expect(outcomeExtraFor(skin(2, "notCleared"))).not.toHaveProperty("replay");
    expect(outcomeExtraFor(lungNotCleared(2))).not.toHaveProperty("replay");
  });

  it("throws before there is a result (weekEndPreview comes first)", () => {
    const c = createCampaign({ seed: 2 }).state;
    expect(c.result).toBeFalsy();
    expect(() => outcomeExtraFor(c)).toThrow("no outcome yet");
  });

  it("says Finish on the last cycle", () => {
    const extra = outcomeExtraFor(skin(2, "cleared", { cycles: 1 }));
    expect(extra).toMatchObject({ nextLabel: "Finish", lastWeek: true });
  });
});
