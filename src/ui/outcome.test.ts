import { describe, expect, it } from "vitest";
import { skinSkirmish, skirmishFromBattle } from "../sim/skirmish";
import { SKIRMISH_COPY, outcomeHeading, skirmishCard } from "./outcome";
import type { OutcomeExtra } from "./outcome";
import type { BattleOutcome } from "../sim/types";

describe("outcomeHeading", () => {
  it("says Backup arrived. kindly when the battle ended on the backup line", () => {
    const h = outcomeHeading("neededBackup", "backup");
    expect(h.title).toBe("Backup arrived.");
    expect(h.summary).toMatch(/care team stepped in/);
    expect(h.summary).not.toMatch(/fail|lost|your fault/i);
  });

  it("keeps the grade copy for other endings", () => {
    expect(outcomeHeading("cleared", "noFreePathogens").title).toBe(
      "All clear",
    );
    expect(outcomeHeading("neededBackup", "maxTurns").title).toBe(
      "Backup arrived",
    );
  });
});

const extra: OutcomeExtra = {
  nextLabel: "Start week 3",
  kept: 0,
  dropped: 0,
  energyNext: 8,
  lastWeek: false,
};

const lungBattle = (grade: BattleOutcome["grade"]): BattleOutcome => ({
  grade,
  backupReasons: [],
  freePathogens: 0,
  reservoirs: [],
  tissue: { health: 90, max: 100, lost: 10 },
  energy: 6,
  turnsPlayed: 7,
});

describe("skirmishCard", () => {
  it("uses the skirmish copy for each grade", () => {
    const lung = skirmishFromBattle(lungBattle("cleared"));
    expect(skirmishCard(lung, extra)).toMatchObject(SKIRMISH_COPY.cleared);
    expect(skirmishCard(skinSkirmish("loose", 5), extra)).toMatchObject(
      SKIRMISH_COPY.loose,
    );
  });

  it("shows Replay only when the skirmish can be replayed", () => {
    expect(
      skirmishCard(skirmishFromBattle(lungBattle("contained")), extra).replay,
    ).toBe(true);
    expect(skirmishCard(skinSkirmish("cleared", 5), extra).replay).toBe(false);
  });

  it("takes the Next label from the extra", () => {
    expect(skirmishCard(skinSkirmish("cleared", 5), extra).next).toBe(
      "Start week 3",
    );
    expect(skirmishCard(skinSkirmish("cleared", 5)).next).toBeUndefined();
  });

  it("reports energy only: no tissue, turns or free pathogens", () => {
    const stats = skirmishCard(skinSkirmish("loose", 5), extra).stats;
    expect(stats).toMatch(/^Energy carried forward: \d+\./);
    expect(stats).toContain("You start next with 8 energy.");
    expect(stats).not.toMatch(/tissue|turns|pathogen|germ/i);
    const last = skirmishCard(skinSkirmish("loose", 5), {
      ...extra,
      lastWeek: true,
    }).stats;
    expect(last).not.toContain("You start next");
  });
});
