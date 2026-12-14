import { PARAMS } from "./params";
import type { BattleOutcome } from "./types";

// A skirmish is the small battle of a week with no serious exposure. It is played on the lung
// board or on the skin board, and either way the campaign records one SkirmishOutcome.
// This is the only module that compares the skirmish game: callers ask the helpers below.

export type SkirmishGame = "lung" | "skin";

export interface SkirmishOutcome {
  readonly game: SkirmishGame;
  /** A skirmish is cleared or the germs are still loose; there is no middle grade. */
  readonly grade: "cleared" | "notCleared";
  /** The skin game has no tissue, so its loss is a stand-in (PARAMS.campaign.skirmish.skinTissueStandIn). */
  readonly tissue: BattleOutcome["tissue"];
  readonly energy: number;
  readonly turnsPlayed: number;
}

const S = PARAMS.campaign.skirmish;

/**
 * A skirmish's energy by its grade: the lung skirmish's (PARAMS.battle.skirmish), loose germs
 * paying as backup does. The skin game pays the same.
 */
export const skirmishEnergy = (grade: SkirmishOutcome["grade"]): number =>
  PARAMS.battle.skirmish.energy[
    grade === "cleared" ? "cleared" : "neededBackup"
  ];

/** A finished lung skirmish's battle outcome, as the campaign records it. */
export function skirmishFromBattle(outcome: BattleOutcome): SkirmishOutcome {
  return {
    game: "lung",
    grade: outcome.grade === "cleared" ? "cleared" : "notCleared",
    tissue: outcome.tissue,
    energy: outcome.energy,
    turnsPlayed: outcome.turnsPlayed,
  };
}

/** A finished skin skirmish: the tissue loss is the lung skirmish's median, so both score alike. */
export function skinSkirmish(
  grade: "cleared" | "notCleared",
  moves: number,
): SkirmishOutcome {
  if (!Number.isInteger(moves) || moves < 1)
    throw new Error("moves must be a whole number of at least 1");
  const max = PARAMS.maxTissueHealth;
  const lost = S.skinTissueStandIn[grade];
  return {
    game: "skin",
    grade,
    tissue: { health: max - lost, max, lost },
    energy: skirmishEnergy(grade),
    turnsPlayed: moves,
  };
}

/** Only a lung skirmish has turns to replay. */
export const canReplay = (o: SkirmishOutcome): boolean => o.game === "lung";

/** Only a lung skirmish leaves a battle board to show when a held summer continues. */
export const hasBattleToShow = (o: SkirmishOutcome): boolean =>
  o.game === "lung";

/** The skin game has no tissue to report; its recorded loss is only a stand-in for scoring. */
export const showsTissue = (o: SkirmishOutcome): boolean => o.game === "lung";
