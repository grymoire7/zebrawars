import type { Campaign } from "./campaign";

// How hard a campaign is: a parameter set (PARAMS.difficulty), stored on the Campaign so a held
// run replays the same way. Standard is the absent key.

export type DifficultyId = "standard" | "harder";

export const DIFFICULTIES: readonly DifficultyId[] = ["standard", "harder"];

export const difficultyOf = (c: Pick<Campaign, "difficulty">): DifficultyId =>
  c.difficulty ?? "standard";
