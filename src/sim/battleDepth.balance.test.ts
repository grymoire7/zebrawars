import { describe, expect, it } from "vitest";
import { BOTS, CHARGE_BOTS, playBattle } from "./battle/bots";
import { lookahead } from "./battle/lookahead";
import { CAMPAIGN_BOTS, playCampaign, type CampaignBot } from "./campaignBots";
import { PARAMS } from "./params";
import type { BattleKind, BattleOutcome, BattleState } from "./types";

// Battle-depth survey (docs/specs/battle-depth-design.md section 5): 300 seeded two-week
// campaigns per bot, every battle played by the thoughtful player. `hold` (does nothing) and
// `engulfAll` (no charges, no thought) replay the same opening states for the relations, and the
// lookahead player (a strong player) replays them too, as does spacedAttack (the obvious
// strategy: spread out and attack, charges spent eagerly; report only, #84 and
// docs/specs/full-battle-strategy-design.md). The lung skirmish has targets for
// engulfAll, the thoughtful player and the lookahead player (#75); the lookahead player's full battles are report only. See the table with
// `npx vitest run src/sim/battleDepth.balance.test.ts --silent=false`.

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

const PLAYERS: Record<string, CampaignBot> = { ...CAMPAIGN_BOTS };

interface Acc {
  n: number;
  turns: number;
  lost: number;
  backup: number;
  cleared: number;
  /** Same openings, other players. */
  holdBackup: number;
  holdLoose: number;
  allLost: number;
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
  allCleared: 0,
  spacedLost: 0,
  spacedBackup: 0,
  spacedCleared: 0,
  lookLost: 0,
  lookBackup: 0,
  lookCleared: 0,
  byKey: new Map(),
});

/** thoughtfulPlay's two lines are in campaignBots; here we just replay openings. */
function survey(name: string): Record<BattleKind, Acc> {
  const out = { full: acc(), skirmish: acc() };
  for (let seed = 1; seed <= SEEDS; seed++) {
    // One play: the callback replays each opening, and the campaign's own history gives the
    // thoughtful numbers.
    const c = playCampaign(PLAYERS[name], seed, {}, (start) => {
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

const rows = Object.fromEntries(
  Object.keys(PLAYERS).map((n) => [n, survey(n)]),
) as Record<string, Record<BattleKind, Acc>>;

const per = (x: number, n: number) => (n > 0 ? x / n : 0);
const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(5);
const num = (x: number) => x.toFixed(2).padStart(6);

/**
 * `name` against smarter on the same seed and week (same cards, same battle dice; only the doses
 * differ): mean extra tissue lost and the drop in cleared share per full battle. `week` limits it
 * to that week's battles.
 */
function matched(name = "skipMeds", week?: number) {
  let n = 0;
  let lost = 0;
  let cleared = 0;
  for (const [key, s] of rows[name].full.byKey) {
    if (week !== undefined && !key.endsWith(`:${week}`)) continue;
    const m = rows.smarter.full.byKey.get(key);
    if (!m) continue;
    n++;
    lost += s.lost - m.lost;
    cleared += (m.cleared ? 1 : 0) - (s.cleared ? 1 : 0);
  }
  return { n, lost: per(lost, n), cleared: per(cleared, n) };
}

describe("battle depth survey", () => {
  it("prints the section 5 table", () => {
    const lines = [
      "bot        kind      n   turns  lost backup clear | hold: backup loose | engulfAll: lost clear | spacedAttack: lost backup clear | lookahead: lost backup clear",
    ];
    for (const [name, r] of Object.entries(rows)) {
      for (const kind of ["full", "skirmish"] as const) {
        const a = r[kind];
        lines.push(
          `${name.padEnd(10)} ${kind.padEnd(8)} ${String(a.n).padStart(4)}` +
            `${num(per(a.turns, a.n))}${num(per(a.lost, a.n))}` +
            `${pct(per(a.backup, a.n))}${pct(per(a.cleared, a.n))} |` +
            `${pct(per(a.holdBackup, a.n))}${pct(per(a.holdLoose, a.n))} |` +
            `${num(per(a.allLost, a.n))}${pct(per(a.allCleared, a.n))} |` +
            `${num(per(a.spacedLost, a.n))}${pct(per(a.spacedBackup, a.n))}${pct(per(a.spacedCleared, a.n))} |` +
            `${num(per(a.lookLost, a.n))}${pct(per(a.lookBackup, a.n))}${pct(per(a.lookCleared, a.n))}`,
        );
      }
    }
    for (const name of ["skipMeds", "forgetful"]) {
      const m = matched(name, name === "forgetful" ? 1 : undefined);
      lines.push(
        `matched ${name} vs smarter (${m.n} full battles): +${m.lost.toFixed(2)} tissue lost, -${pct(m.cleared)} cleared`,
      );
    }
    (
      globalThis as unknown as { console: { log(s: string): void } }
    ).console.log(lines.join("\n"));
  });

  const mean = (a: Acc, k: "turns" | "lost" | "backup" | "cleared") =>
    per(a[k], a.n);
  const FULL_PLAYERS = [
    "smarter",
    "planner",
    "forgetful",
    "risky",
    "mixed",
    "skipMeds",
  ];

  // Section 5 targets that hold. Measured at 300 seeds (meds left behind at a sleepover by a 30%
  // roll, not by an unpacked box): smarter loses about 0.5 per full battle (target 0.5-3); risky
  // needs backup in about 21% of full battles (target 0-8%, the cost of a risky week now that the
  // sleepover meds can be left behind); the same week without the doctor in about 31%; skipMeds in
  // about 12%.
  it("runs full battles at least 3.5 turns and skirmishes 3-4 turns", () => {
    for (const n of FULL_PLAYERS) {
      expect(mean(rows[n].full, "turns"), n).toBeGreaterThanOrEqual(3.5);
      expect(mean(rows[n].full, "turns"), n).toBeLessThanOrEqual(
        PARAMS.battle.full.maxTurns,
      );
    }
    for (const n of [
      "home",
      "smarter",
      "planner",
      "risky",
      "mixed",
      "skipMeds",
    ]) {
      expect(mean(rows[n].skirmish, "turns"), n).toBeGreaterThanOrEqual(3);
      expect(mean(rows[n].skirmish, "turns"), n).toBeLessThanOrEqual(4);
    }
  });

  it("keeps smarter safe in full battles and skirmishes", () => {
    const f = rows.smarter.full;
    expect(mean(f, "lost")).toBeLessThanOrEqual(3);
    expect(mean(f, "backup")).toBeLessThanOrEqual(0.03);
    expect(mean(f, "cleared")).toBeGreaterThanOrEqual(0.6);
    // Measured with 4-5 strep, the digest turn and one bigger strep per missed dose (#80): home
    // clears 93% of its skirmishes (92% before #80).
    expect(mean(rows.home.skirmish, "cleared")).toBeGreaterThanOrEqual(0.85);
  });

  // With 4-5 strep (#79) these missed (smarter 78%, risky 74%): a missed dose grew every strep of
  // that week's skirmish to size 2, where strep spreads on its first turn. Since a missed dose
  // grows one strep (#80), smarter clears 88% and risky 87% (re-measured in #81).
  for (const n of ["smarter", "risky"])
    it(`keeps ${n}'s skirmishes 85%+ cleared`, () => {
      expect(mean(rows[n].skirmish, "cleared")).toBeGreaterThanOrEqual(0.85);
    });

  // The lung skirmish's skill gradient (#75). Measured (#81), engulfAll / thoughtful / lookahead
  // cleared: home 54% / 93% / 100%, smarter 53% / 88% / 97%, forgetful 54% / 89% / 97%; skipMeds
  // (every dose skipped) 47% / 68% / 80%. The careful target is met by the thoughtful player, the
  // campaign's own.
  const FULL_MEDS = ["home", "smarter", "forgetful"];
  const skirmishClears = (n: string) => {
    const a = rows[n].skirmish;
    return {
      attack: per(a.allCleared, a.n),
      careful: mean(a, "cleared"),
      lookahead: per(a.lookCleared, a.n),
    };
  };

  it("makes the lung skirmish ask for thought on full-meds weeks", () => {
    for (const n of FULL_MEDS) {
      const c = skirmishClears(n);
      expect(c.attack, `${n} attack`).toBeGreaterThanOrEqual(0.45);
      expect(c.attack, `${n} attack`).toBeLessThanOrEqual(0.65);
      expect(c.careful, `${n} careful`).toBeGreaterThanOrEqual(0.85);
      expect(c.careful, `${n} careful`).toBeLessThanOrEqual(0.95);
      expect(c.lookahead, `${n} lookahead`).toBeGreaterThanOrEqual(0.95);
      expect(c.lookahead - c.attack, n).toBeGreaterThanOrEqual(0.3);
    }
  });

  it("keeps the lung skirmish winnable with every dose skipped, for a strong player", () => {
    const c = skirmishClears("skipMeds");
    expect(c.lookahead).toBeGreaterThanOrEqual(0.7);
    expect(c.lookahead).toBeLessThanOrEqual(0.9);
  });

  it("keeps the risky weeks off the cliff, the no-doctor one included (loosely)", () => {
    expect(mean(rows.risky.full, "backup")).toBeLessThanOrEqual(0.26);
    expect(mean(rows.mixed.full, "backup")).toBeLessThanOrEqual(0.13);
    expect(mean(rows.forgetful.full, "backup")).toBeLessThanOrEqual(0.08);
    expect(mean(rows.skipMeds.full, "backup")).toBeLessThanOrEqual(0.14);
    expect(mean(rows.riskyNoDoctor.full, "backup")).toBeLessThanOrEqual(0.4);
  });

  it("orders the weeks by what they cost in full battles", () => {
    const lost = (n: string) => mean(rows[n].full, "lost");
    expect(lost("riskyNoDoctor")).toBeGreaterThan(lost("risky") + 1);
    expect(lost("risky")).toBeGreaterThan(lost("forgetful") + 1);
    expect(lost("mixed")).toBeGreaterThan(lost("forgetful"));
    // Forgetful against smarter is no longer checked here, unmatched. Measured with the digest
    // turn, both lose 0.61 a full battle: the digest turn changes some week-1 skirmishes and so
    // some week-2 paths, and smarter now plays 169 full battles (was 166 at 0.43). On matched
    // seeds forgetful still loses +0.21 more; "lets a broken routine reach the battle" checks it.
    expect(lost("planner")).toBeLessThanOrEqual(lost("smarter") + 0.1);
    // Within a battle's worth of noise: no bot needs more backup than the no-doctor risky week.
    for (const n of ["mixed", "forgetful", "smarter", "planner"])
      expect(mean(rows.riskyNoDoctor.full, "backup")).toBeGreaterThan(
        mean(rows[n].full, "backup") + 0.15,
      );
    expect(mean(rows.riskyNoDoctor.full, "backup")).toBeGreaterThan(
      mean(rows.risky.full, "backup") + 0.05,
    );
  });

  it("still fails when you do nothing", () => {
    for (const n of Object.keys(rows)) {
      for (const kind of ["full", "skirmish"] as const) {
        const a = rows[n][kind];
        if (a.n === 0) continue;
        if (kind === "full")
          expect(per(a.holdBackup, a.n), n).toBeGreaterThanOrEqual(0.9);
        else expect(per(a.holdLoose, a.n), n).toBeGreaterThanOrEqual(0.9);
      }
    }
  });

  it("pays to think: the thoughtful player loses 2+ tissue less than engulfAll", () => {
    for (const n of ["smarter", "risky", "mixed", "skipMeds"]) {
      const a = rows[n].full;
      expect(per(a.allLost, a.n) - mean(a, "lost"), n).toBeGreaterThanOrEqual(
        2,
      );
      expect(
        mean(a, "cleared") - per(a.allCleared, a.n),
        n,
      ).toBeGreaterThanOrEqual(0.15);
    }
  });

  it("lets a broken routine reach the battle: forgetful does worse than smarter on matched seeds", () => {
    // Week 1 only: the broken routine is the week-1 hand's late game night; in week 2 forgetful
    // plays the all-smarter plan, so its routine never breaks.
    const m = matched("forgetful", 1);
    expect(m.n).toBeGreaterThan(80);
    // Measured (week 1, the event deck): +0.21 tissue lost, 2% fewer cleared (the meds are left
    // behind 30% of the time, and in family dinner weeks the sleepover stays home).
    expect(m.lost).toBeGreaterThanOrEqual(0.1);
    expect(m.cleared).toBeGreaterThanOrEqual(0.02);
  });

  it("lets skipped doses reach the battle: skipMeds does worse than smarter on matched seeds", () => {
    const m = matched();
    expect(m.n).toBeGreaterThan(100);
    // Measured at goal 13: +2.00 tissue lost, 23% fewer cleared.
    expect(m.lost).toBeGreaterThanOrEqual(1.8);
    expect(m.cleared).toBeGreaterThanOrEqual(0.15);
  });
});
