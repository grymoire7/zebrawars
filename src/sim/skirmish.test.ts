import { describe, expect, it } from "vitest";
import { PARAMS } from "./params";
import {
  canReplay,
  hasBattleToShow,
  showsTissue,
  skinSkirmish,
  skirmishFromBattle,
} from "./skirmish";
import type { BattleOutcome } from "./types";

const C = PARAMS.campaign.skirmish;
const MAX = PARAMS.maxTissueHealth;

const lung = (grade: BattleOutcome["grade"], lost: number): BattleOutcome => ({
  grade,
  backupReasons: grade === "neededBackup" ? ["freePathogens"] : [],
  freePathogens: grade === "neededBackup" ? 2 : 0,
  reservoirs: [],
  tissue: { health: MAX - lost, max: MAX, lost },
  energy: C.energy[grade === "cleared" ? "cleared" : "notCleared"],
  turnsPlayed: 7,
});

describe("skirmishFromBattle", () => {
  it("keeps a cleared lung skirmish cleared and tags it lung", () => {
    const o = skirmishFromBattle(lung("cleared", 0));
    expect(o).toEqual({
      game: "lung",
      grade: "cleared",
      tissue: { health: MAX, max: MAX, lost: 0 },
      energy: C.energy.cleared,
      turnsPlayed: 7,
    });
  });

  it.each(["contained", "neededBackup"] as const)(
    "turns %s into notCleared and keeps energy and tissue",
    (grade) => {
      const battle = lung(grade, 6);
      const o = skirmishFromBattle(battle);
      expect(o.grade).toBe("notCleared");
      expect(o.energy).toBe(battle.energy);
      expect(o.tissue).toEqual(battle.tissue);
    },
  );
});

describe("skinSkirmish", () => {
  it("records a clear with no tissue lost", () => {
    expect(skinSkirmish("cleared", 9)).toEqual({
      game: "skin",
      grade: "cleared",
      tissue: { health: MAX, max: MAX, lost: C.skinTissueStandIn.cleared },
      energy: C.energy.cleared,
      turnsPlayed: 9,
    });
  });

  it("records a loss with the stand-in tissue loss", () => {
    const o = skinSkirmish("notCleared", 12);
    expect(o.grade).toBe("notCleared");
    expect(o.tissue).toEqual({
      health: MAX - C.skinTissueStandIn.notCleared,
      max: MAX,
      lost: C.skinTissueStandIn.notCleared,
    });
    expect(o.energy).toBe(C.energy.notCleared);
  });

  it.each([0, -1, 2.5, Number.NaN])("throws on moves = %s", (moves) => {
    expect(() => skinSkirmish("cleared", moves)).toThrow(
      "moves must be a whole number of at least 1",
    );
  });
});

describe("what a skirmish has", () => {
  const lungOutcome = skirmishFromBattle(lung("cleared", 0));
  const skinOutcome = skinSkirmish("cleared", 5);

  it("replays, shows its battle and reports tissue only for a lung skirmish", () => {
    expect(canReplay(lungOutcome)).toBe(true);
    expect(hasBattleToShow(lungOutcome)).toBe(true);
    expect(showsTissue(lungOutcome)).toBe(true);
  });

  it("has none of those for a skin skirmish", () => {
    expect(canReplay(skinOutcome)).toBe(false);
    expect(hasBattleToShow(skinOutcome)).toBe(false);
    expect(showsTissue(skinOutcome)).toBe(false);
  });
});
