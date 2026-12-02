import { pickBoard } from "./boards";
import type { SkinTier } from "./bots";

/** The skin game a campaign week plays: which board, how hard the germ plays, and its seed. */
export interface WeekSkin {
  readonly boardId: string;
  readonly tier: SkinTier;
  readonly seed: number;
}

/** What the policy reads from a campaign: kept narrow so campaign.ts can import this file. */
export interface SkinWeekInput {
  readonly seed: number;
  readonly cycle: number;
  readonly goal: { readonly points: number; readonly target: number };
  readonly lastBoardId: string | null;
}

/** A week that reached its goal faces the claim germ; one that fell short faces the press germ. */
export function skinTierFor(goal: SkinWeekInput["goal"]): SkinTier {
  return goal.points >= goal.target ? "claim" : "press";
}

/** The week's skin game, a pure function of its input; never repeats `lastBoardId`. */
export function skinWeekFor(input: SkinWeekInput): WeekSkin {
  const seed = (input.seed + input.cycle * 7919) >>> 0;
  const boardId = pickBoard(
    seed,
    input.lastBoardId === null ? [] : [input.lastBoardId],
  ).id;
  return { boardId, tier: skinTierFor(input.goal), seed };
}
