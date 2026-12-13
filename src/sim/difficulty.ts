import type { Campaign } from "./campaign";
import { PARAMS } from "./params";

// How hard a campaign is: a parameter set (PARAMS.difficulty), stored on the Campaign so a held
// run replays the same way. Standard is the absent key.

export type DifficultyId = "standard" | "harder";

export const DIFFICULTIES: readonly DifficultyId[] = ["standard", "harder"];

export const difficultyOf = (c: Pick<Campaign, "difficulty">): DifficultyId =>
  c.difficulty ?? "standard";

/** A campaign's starting energy at a difficulty, before symptoms take any off. */
export const startEnergyOf = (d: DifficultyId): number =>
  PARAMS.life.startEnergy - PARAMS.difficulty[d].startEnergyLess;
