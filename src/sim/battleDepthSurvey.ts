import { BOTS, CHARGE_BOTS, playBattle } from "./battle/bots";
import { lookahead } from "./battle/lookahead";
import { CAMPAIGN_BOTS, playCampaign } from "./campaignBots";
import type { BattleKind, BattleOutcome, BattleState } from "./types";

// The battle-depth survey's measurement (docs/specs/battle-depth-design.md section 5), shared by
// battleDepth.balance.test.ts (today's rules, with assertions) and
// battleDepthRules.balance.test.ts (#87's rules, report only; two files so they run in parallel).
// SEEDS seeded two-week campaigns per campaign bot, every battle played by the thoughtful player
// (the campaign's own); `hold` (does nothing), `engulfAll` (no charges, no thought), spacedAttack
// (the obvious strategy: spread out and attack, charges spent eagerly; #84) and the lookahead
// player (a strong player) replay the same opening states.

/** Campaigns per player. */
const SEEDS = 300;

// The lookahead player is slow and many bots meet the same opening: play each opening once. It
// ignores the random stream, so the opening alone fixes its outcome.
const lookaheadOutcomes = new Map<string, BattleOutcome>();
function playLookahead(start: BattleState): BattleOutcome {
  const key = JSON.stringify(start);
  let outcome = lookaheadOutcomes.get(key);
  if (!outcome) {
    outcome = playBattle(lookahead, start, 0).outcome;
    lookaheadOutcomes.set(key, outcome);
  }
  return outcome;
}

export interface Acc {
  n: number;
  turns: number;
  lost: number;
  backup: number;
  cleared: number;
  /** Same openings, other players. */
  holdBackup: number;
  holdLoose: number;
  allLost: number;
  allBackup: number;
  allCleared: number;
  /** Spread out and attack (#84), charges spent eagerly. */
  spacedLost: number;
  spacedBackup: number;
  spacedCleared: number;
  lookLost: number;
  lookBackup: number;
  lookCleared: number;
  /** Full battles by "seed:week", for matched comparisons across players. */
  byKey: Map<string, { lost: number; cleared: boolean }>;
}
const acc = (): Acc => ({
  n: 0,
  turns: 0,
  lost: 0,
  backup: 0,
  cleared: 0,
  holdBackup: 0,
  holdLoose: 0,
  allLost: 0,
  allBackup: 0,
  allCleared: 0,
  spacedLost: 0,
  spacedBackup: 0,
  spacedCleared: 0,
  lookLost: 0,
  lookBackup: 0,
  lookCleared: 0,
  byKey: new Map(),
});

/**
 * thoughtfulPlay's two lines are in campaignBots; here we just replay openings. `newRules` builds
 * every battle with #87's rules.
 */
export function survey(
  name: string,
  newRules = false,
): Record<BattleKind, Acc> {
  const out = { full: acc(), skirmish: acc() };
  for (let seed = 1; seed <= SEEDS; seed++) {
    // One play: the callback replays each opening, and the campaign's own history gives the
    // thoughtful numbers.
    const c = playCampaign(CAMPAIGN_BOTS[name], seed, { newRules }, (start) => {
      const a = out[start.kind];
      const hold = playBattle(BOTS.hold, start, seed).outcome;
      const all = playBattle(BOTS.engulfAll, start, seed).outcome;
      const spaced = playBattle(
        BOTS.spacedAttack,
        start,
        seed,
        CHARGE_BOTS.eager,
      ).outcome;
      const look = playLookahead(start);
      a.holdBackup += hold.grade === "neededBackup" ? 1 : 0;
      a.holdLoose += hold.freeGerms > 0 ? 1 : 0;
      a.allLost += all.tissue.lost;
      a.allBackup += all.grade === "neededBackup" ? 1 : 0;
      a.allCleared += all.grade === "cleared" ? 1 : 0;
      a.spacedLost += spaced.tissue.lost;
      a.spacedBackup += spaced.grade === "neededBackup" ? 1 : 0;
      a.spacedCleared += spaced.grade === "cleared" ? 1 : 0;
      a.lookLost += look.tissue.lost;
      a.lookBackup += look.grade === "neededBackup" ? 1 : 0;
      a.lookCleared += look.grade === "cleared" ? 1 : 0;
    });
    for (const h of c.history) {
      const o = h.result.outcome;
      const a = out[h.result.kind === "skirmish" ? "skirmish" : "full"];
      a.n++;
      a.turns += o.turnsPlayed;
      a.lost += o.tissue.lost;
      a.backup += (o.grade as string) === "neededBackup" ? 1 : 0;
      a.cleared += o.grade === "cleared" ? 1 : 0;
      a.byKey.set(`${seed}:${h.week}`, {
        lost: o.tissue.lost,
        cleared: o.grade === "cleared",
      });
    }
  }
  return out;
}

export const per = (x: number, n: number) => (n > 0 ? x / n : 0);
export const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(5);
export const num = (x: number) => x.toFixed(2).padStart(6);

/** Prints a table's lines (vitest shows them with --silent=false). */
export function printTable(lines: readonly string[]): void {
  (globalThis as unknown as { console: { log(s: string): void } }).console.log(
    lines.join("\n"),
  );
}
