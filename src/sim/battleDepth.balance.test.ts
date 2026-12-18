import { describe, expect, it } from "vitest";
import { PARAMS, turnLimit } from "./params";
import {
  num,
  pct,
  per,
  printTable,
  survey,
  type Acc,
} from "./battleDepthSurvey";
import { CAMPAIGN_BOTS } from "./campaignBots";
import type { BattleKind } from "./types";

// Battle-depth survey (docs/specs/battle-depth-design.md section 5, battleDepthSurvey.ts): 300
// seeded two-week campaigns per campaign bot, every battle played by the thoughtful player, with
// hold, engulfAll, spacedAttack (report only, #84 and docs/specs/full-battle-strategy-design.md)
// and the lookahead player replaying the same openings, all under #87's rules (placement, varied
// germ starts, move range 2, big germs, fight heat). Both kinds have targets for three players:
// attack (engulfAll), careful (the thoughtful player, the campaign's own) and strong (lookahead):
// the lung skirmish's from #75, reset for #87's rules in #98, the full battle's from #83. See the
// table with `npx vitest run src/sim/battleDepth.balance.test.ts --silent=false`.

const rows = Object.fromEntries(
  Object.keys(CAMPAIGN_BOTS).map((n) => [n, survey(n)]),
) as Record<string, Record<BattleKind, Acc>>;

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
      "bot        kind      n   turns  lost backup clear | hold: backup loose | engulfAll: lost backup clear | spacedAttack: lost backup clear | lookahead: lost backup clear",
    ];
    for (const [name, r] of Object.entries(rows)) {
      for (const kind of ["full", "skirmish"] as const) {
        const a = r[kind];
        lines.push(
          `${name.padEnd(10)} ${kind.padEnd(8)} ${String(a.n).padStart(4)}` +
            `${num(per(a.turns, a.n))}${num(per(a.lost, a.n))}` +
            `${pct(per(a.backup, a.n))}${pct(per(a.cleared, a.n))} |` +
            `${pct(per(a.holdBackup, a.n))}${pct(per(a.holdLoose, a.n))} |` +
            `${num(per(a.allLost, a.n))}${pct(per(a.allBackup, a.n))}${pct(per(a.allCleared, a.n))} |` +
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
    printTable(lines);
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

  // Measured with #87's rules (300 seeds): full battles run 5.25 to 5.60 turns of 6, lung
  // skirmishes 4.10 to 4.48 of 5 (placement adds the fifth turn).
  it("runs full battles at least 3.5 turns and skirmishes 3 to 5", () => {
    for (const n of FULL_PLAYERS) {
      expect(mean(rows[n].full, "turns"), n).toBeGreaterThanOrEqual(3.5);
      expect(mean(rows[n].full, "turns"), n).toBeLessThanOrEqual(
        turnLimit(PARAMS.battle.full),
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
      expect(mean(rows[n].skirmish, "turns"), n).toBeLessThanOrEqual(
        turnLimit(PARAMS.battle.skirmish),
      );
    }
  });

  // Measured with #87's rules: smarter loses 0.43 tissue a full battle (target 0.5-3; the floor
  // is not checked); home clears 91% of its skirmishes.
  it("keeps smarter's full battles cheap and home's skirmishes cleared", () => {
    expect(mean(rows.smarter.full, "lost")).toBeLessThanOrEqual(3);
    expect(mean(rows.home.skirmish, "cleared")).toBeGreaterThanOrEqual(0.85);
  });

  // Tracy's targets for #87's rules (#98): smarter 80%+, risky 75%+. Measured: 84%, 78%.
  for (const [n, floor] of [
    ["smarter", 0.8],
    ["risky", 0.75],
  ] as const)
    it(`keeps ${n}'s skirmishes ${floor * 100}%+ cleared`, () => {
      expect(mean(rows[n].skirmish, "cleared")).toBeGreaterThanOrEqual(floor);
    });

  // The lung skirmish's skill gradient (#75), reset for #87's rules in #98. Measured,
  // attack / careful / strong cleared: home 34% / 91% / 98%, smarter 32% / 84% / 97%, forgetful
  // 32% / 83% / 97%; skipMeds (every dose skipped) 15% / 50% / 87%.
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
      expect(c.attack, `${n} attack`).toBeGreaterThanOrEqual(0.25);
      expect(c.attack, `${n} attack`).toBeLessThanOrEqual(0.45);
      expect(c.careful, `${n} careful`).toBeGreaterThanOrEqual(0.8);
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

  // Full-battle targets for three players (#83), a backup ceiling and a cleared floor per week:
  // a few points either side of what #87's rules measure (300 seeds), backup / cleared:
  //
  //   week           attack       careful      strong
  //   smarter        41% / 33%    10% / 82%     0% / 98%
  //   forgetful      41% / 44%    13% / 86%     3% / 96%
  //   mixed          53% / 20%    15% / 64%     5% / 81%
  //   risky          62% / 14%    28% / 53%    10% / 69%
  //   skipMeds       81% / 15%    51% / 41%    11% / 78%
  //   riskyNoDoctor  67% /  9%    34% / 38%    16% / 58%
  //
  // Losing is part of the game (backup is how a battle is lost), so the ceilings sit above the old
  // section 5 targets (0-8% on risky weeks): a beginner who only attacks needs backup in a third
  // to four fifths of full battles, a careful player in a tenth to a half, a strong one rarely.
  const FULL_TARGETS: Record<
    string,
    Record<"careful" | "strong", { backup: number; cleared: number }>
  > = {
    smarter: {
      careful: { backup: 0.15, cleared: 0.75 },
      strong: { backup: 0.03, cleared: 0.93 },
    },
    forgetful: {
      careful: { backup: 0.18, cleared: 0.78 },
      strong: { backup: 0.06, cleared: 0.9 },
    },
    mixed: {
      careful: { backup: 0.2, cleared: 0.56 },
      strong: { backup: 0.1, cleared: 0.73 },
    },
    risky: {
      careful: { backup: 0.33, cleared: 0.45 },
      strong: { backup: 0.15, cleared: 0.62 },
    },
    skipMeds: {
      careful: { backup: 0.58, cleared: 0.33 },
      strong: { backup: 0.17, cleared: 0.7 },
    },
    riskyNoDoctor: {
      careful: { backup: 0.4, cleared: 0.3 },
      strong: { backup: 0.22, cleared: 0.5 },
    },
  };

  it.each(Object.keys(FULL_TARGETS))(
    "keeps %s's full battles inside the careful and strong players' targets",
    (n) => {
      const a = rows[n].full;
      const t = FULL_TARGETS[n];
      expect(mean(a, "backup"), "careful backup").toBeLessThanOrEqual(
        t.careful.backup,
      );
      expect(mean(a, "cleared"), "careful cleared").toBeGreaterThanOrEqual(
        t.careful.cleared,
      );
      expect(per(a.lookBackup, a.n), "strong backup").toBeLessThanOrEqual(
        t.strong.backup,
      );
      expect(per(a.lookCleared, a.n), "strong cleared").toBeGreaterThanOrEqual(
        t.strong.cleared,
      );
    },
  );

  it.each(Object.keys(FULL_TARGETS))(
    "lets an attack-only player clear some of %s's full battles, but not half",
    (n) => {
      const a = rows[n].full;
      expect(per(a.allCleared, a.n)).toBeGreaterThanOrEqual(0.05);
      expect(per(a.allCleared, a.n)).toBeLessThan(0.5);
      expect(per(a.allBackup, a.n)).toBeGreaterThan(mean(a, "backup"));
    },
  );

  it("orders the weeks by what they cost in full battles", () => {
    const lost = (n: string) => mean(rows[n].full, "lost");
    // Measured with #87's rules: riskyNoDoctor 3.19, risky 2.49, mixed 1.26, forgetful 0.71.
    expect(lost("riskyNoDoctor")).toBeGreaterThan(lost("risky") + 0.5);
    expect(lost("risky")).toBeGreaterThan(lost("forgetful") + 1);
    expect(lost("mixed")).toBeGreaterThan(lost("forgetful"));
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
    // Measured with #87's rules (week 1, the event deck): +0.23 tissue lost (the meds are left
    // behind 30% of the time, and in family dinner weeks the sleepover stays home). The cleared
    // share no longer drops (-1%, within noise over 91 battles; it was 2% before #87's rules), so
    // only the tissue is checked.
    expect(m.lost).toBeGreaterThanOrEqual(0.1);
  });

  it("lets skipped doses reach the battle: skipMeds does worse than smarter on matched seeds", () => {
    const m = matched();
    expect(m.n).toBeGreaterThan(100);
    // Measured at goal 13: +2.00 tissue lost, 23% fewer cleared.
    expect(m.lost).toBeGreaterThanOrEqual(1.8);
    expect(m.cleared).toBeGreaterThanOrEqual(0.15);
  });
});
