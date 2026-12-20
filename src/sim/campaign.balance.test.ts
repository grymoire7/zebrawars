import { describe, expect, it } from "vitest";
import { campaignSummary, type CycleRecord } from "./campaign";
import {
  CAMPAIGN_BOTS,
  playCampaign,
  type CampaignBot,
  type DoctorPolicy,
  type SkirmishPolicy,
} from "./campaignBots";
import type { CarriedReservoir } from "./life/loadout";
import { PARAMS, turnLimit } from "./params";
import { validateCampaign } from "./validate";

// Whole-campaign balance: each strategy plays the same seeded two-week campaigns, every battle by
// the thoughtful player. See the table with
// `npx vitest run src/sim/campaign.balance.test.ts --silent=false`. Every week battles: a full
// battle, or a skirmish when no exposure ("skirm" cleared, "notCleared" not). Per week a cleared
// skirmish scores 3, a notCleared skirmish 1, a full
// battle cleared 2, contained 1, backup 0; "score" is the campaign total plus GOAL_SCORE per goal
// met, minus 1 per reservoir still carried at the end. "res2" is the share of campaigns that
// start week 2 with a reservoir. The thresholds are the design targets.
//
// The strategy table runs twice: every skirmish on the lungs (the week-end card's default pick),
// then every skirmish on the skin, played by the ullage skin bot (playSkinWeek). A skin
// skirmish's tissue is a stand-in (PARAMS.campaign.skirmish.skinTissueStandIn: 0 cleared, 3 not),
// so in the skin table "tissue" measures nothing for skin weeks: only the full battles' share of
// it is real. Re-measured at 400 seeds with 4-5 lung skirmish strep, the digest turn and one
// bigger strep per missed dose (#81), skin against lung: the ullage bot clears 63% of home weeks
// where the lung skirmish clears 94% (100% with 2-3 strep), and a lost skirmish opens the next
// week with an aftermath, so smarter meets the goal 93% in both (96% with 2-3 strep) and leaves
// 0.06 reservoirs (lung 0.05, was 0.02). Every ordering holds in both.

const SEEDS = 400;
const WEEK_SCORE = {
  skirmish: 3,
  notCleared: 1,
  cleared: 2,
  contained: 1,
  neededBackup: 0,
};
const GOAL_SCORE = 1;
/** The share of weeks the smarter plan must meet the goal in (see "meets the goal across the campaign"). */
const SMARTER_GOAL_FLOOR = 0.9;

/** A finished week's WEEK_SCORE key. */
function weekResult(h: CycleRecord): keyof typeof WEEK_SCORE {
  if (h.result.kind === "skirmish")
    return h.result.outcome.grade === "cleared" ? "skirmish" : "notCleared";
  return h.result.outcome.grade;
}

interface Row {
  points: number;
  goals: number;
  skirm: number;
  notCleared: number;
  cleared: number;
  contained: number;
  backup: number;
  tissue: number;
  res2: number;
  left: number;
  doctor: number;
  early: number;
  score: number;
  /** Score over campaigns that start week 2 with a reservoir. */
  scoreRes: number;
  nRes: number;
}

function survey(name: string, skirmish: SkirmishPolicy): Row {
  const r: Row = {
    points: 0,
    goals: 0,
    skirm: 0,
    notCleared: 0,
    cleared: 0,
    contained: 0,
    backup: 0,
    tissue: 0,
    res2: 0,
    left: 0,
    doctor: 0,
    early: 0,
    score: 0,
    scoreRes: 0,
    nRes: 0,
  };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const c = playCampaign(CAMPAIGN_BOTS[name], seed, { skirmish });
    expect(validateCampaign(c)).toEqual([]);
    const s = campaignSummary(c);
    const weeks = c.history.length;
    r.points += s.points / SEEDS;
    r.goals += s.goalsMet / weeks / SEEDS;
    r.skirm += s.skirmishes.cleared / weeks / SEEDS;
    r.notCleared += s.skirmishes.notCleared / weeks / SEEDS;
    r.cleared += s.grades.cleared / weeks / SEEDS;
    r.contained += s.grades.contained / weeks / SEEDS;
    r.backup += s.grades.neededBackup / weeks / SEEDS;
    r.tissue += s.tissueLost / SEEDS;
    r.left += s.reservoirsLeft / SEEDS;
    r.doctor += s.doctorVisits / SEEDS;
    r.early += s.earlyVisits / SEEDS;
    const score =
      c.history.reduce((n, h) => n + WEEK_SCORE[weekResult(h)], 0) +
      GOAL_SCORE * s.goalsMet -
      s.reservoirsLeft;
    r.score += score / SEEDS;
    if (c.history[1].reservoirsIn > 0) {
      r.res2 += 1 / SEEDS;
      r.nRes++;
      r.scoreRes += score;
    }
  }
  r.scoreRes = r.nRes > 0 ? r.scoreRes / r.nRes : 0;
  return r;
}

describe.each(["lung", "skin"] as const)(
  "campaign strategies, %s skirmishes",
  (skirmish) => {
    const rows = Object.fromEntries(
      Object.keys(CAMPAIGN_BOTS).map((n) => [n, survey(n, skirmish)]),
    ) as Record<string, Row>;
    const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(6);
    const num = (x: number, d = 2) => x.toFixed(d).padStart(6);

    it("prints the table", () => {
      const lines = [
        skirmish === "skin"
          ? "skin skirmishes (tissue: skin weeks add a stand-in, not a measure)"
          : "lung skirmishes",
        "strategy           pts  goal skirm notCl clear  cont  back tissue  res2  left  doc early score w/res",
        ...Object.entries(rows).map(
          ([n, r]) =>
            n.padEnd(16) +
            num(r.points, 1) +
            pct(r.goals) +
            pct(r.skirm) +
            pct(r.notCleared) +
            pct(r.cleared) +
            pct(r.contained) +
            pct(r.backup) +
            num(r.tissue, 1).padStart(7) +
            pct(r.res2) +
            num(r.left) +
            num(r.doctor) +
            num(r.early) +
            num(r.score) +
            num(r.scoreRes),
        ),
      ];
      (
        globalThis as unknown as { console: { log(s: string): void } }
      ).console.log(lines.join("\n"));
    });

    // The strategies that meet the goal as often as smarter must.
    const goalMeeters = Object.entries(rows).filter(
      ([, r]) => r.goals >= SMARTER_GOAL_FLOOR,
    );

    it("keeps staying home pointless, and it still skirmishes", () => {
      expect(rows.home.points).toBe(0);
      expect(rows.home.skirm + rows.home.notCleared).toBeGreaterThan(0.6);
      expect(rows.home.left).toBe(0);
    });

    it("makes the smarter weeks the best overall (the planner ties: smarter already plays the best plan)", () => {
      expect(rows.planner.score).toBeGreaterThanOrEqual(rows.smarter.score);
      for (const [n, r] of Object.entries(rows))
        if (n !== "smarter" && n !== "planner")
          expect(rows.smarter.score, n).toBeGreaterThan(r.score);
    });

    // Over both weeks: the risky plan always fits the goal in a fresh week (life/balance.test.ts), so
    // its misses come from the campaign: a late doctor visit in week 2 drops the trip (the last slot,
    // the only card still to play). Measured at 400 seeds (#81): smarter 93%, risky 66% (lung; skin
    // 93% and 65%). Smarter's floor was a 95% target until the harder lung skirmish (#75): the
    // careful player now loses some skirmishes by design, and a lost one opens the next week with an
    // aftermath, so 90% is the floor.
    it("meets the goal across the campaign: the best plan nearly always, the risky one 55-85%", () => {
      expect(rows.smarter.goals).toBeGreaterThanOrEqual(SMARTER_GOAL_FLOOR);
      expect(rows.risky.goals).toBeGreaterThanOrEqual(0.55);
      expect(rows.risky.goals).toBeLessThanOrEqual(0.85);
    });

    it("never carries a reservoir out of a skirmish-only campaign", () => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const c = playCampaign(CAMPAIGN_BOTS.home, seed, { skirmish });
        expect(c.history.every((h) => h.carried.length === 0)).toBe(true);
      }
    });

    it("makes the smarter weeks the best play of those that meet the goal", () => {
      for (const [n, r] of goalMeeters) {
        if (n !== "smarter" && n !== "planner")
          expect(rows.smarter.score, n).toBeGreaterThan(r.score);
      }
      expect(rows.smarter.score).toBeGreaterThan(rows.risky.score + 0.5);
    });

    // Measured at 400 seeds (#81): 0.05 reservoirs left per campaign with lung skirmishes, 0.06 with
    // skin. It was under 0.03 (0.0225) with 2-3 skirmish strep and rose with the harder lung
    // skirmish (#75); the cap sits a little above both.
    it("lets the smarter weeks leave under 0.08 reservoirs per campaign", () => {
      expect(rows.smarter.left).toBeLessThan(0.08);
    });

    it("lets skipped doses and the never-doctor habit cost something", () => {
      expect(rows.skipMeds.score).toBeLessThan(rows.smarter.score);
      expect(rows.riskyNoDoctor.score).toBeLessThan(
        rows.riskyDoctorEarly.score,
      );
      expect(rows.riskyNoDoctor.left).toBeGreaterThan(
        rows.riskyDoctorEarly.left,
      );
      // Points pay for the risk: the doctor-avoiding risky player scores the most.
      expect(rows.riskyNoDoctor.points).toBeGreaterThanOrEqual(
        rows.risky.points,
      );
    });

    // Per week, over all weeks, with #87's rules: riskyNoDoctor measures about 25%, risky 20%,
    // mixed 8%, the rest under 5% (before them: 24%, 17% and 5%). The 12% cap of battle-depth slice 2 does not
    // hold for the two risky habits; their caps are set a little above the measured rate, and the
    // full-battle targets in battleDepth.balance.test.ts (#83) say how much losing is meant.
    it("caps the snowball: no strategy needs backup often", () => {
      for (const [n, r] of Object.entries(rows))
        expect(r.backup, n).toBeLessThan(
          n === "riskyNoDoctor" ? 0.3 : n.startsWith("risky") ? 0.25 : 0.1,
        );
    });
  },
);

// One week carrying fixed reservoirs (energy 6, what a contained week hands on), the same cards
// under each doctor policy. Lung skirmishes only: these weeks skirmish only under the never
// policy (at most 45 of 300), where a lost skin game would lower `never` and widen every gap
// asserted below without touching its backup share or its reservoirs left.
const RESERVOIRS: Record<string, CarriedReservoir[]> = {
  mold: [{ kind: "aspergillus", size: 2, hidden: true }],
  staph: [{ kind: "staph", size: 2, hidden: true }],
  both: [
    { kind: "aspergillus", size: 2, hidden: true },
    { kind: "staph", size: 2, hidden: true },
  ],
};
const DOCTOR_SEEDS = 300;

function doctorSurvey(
  cards: string,
  doctor: DoctorPolicy,
  reservoirs: CarriedReservoir[],
): { score: number; points: number; left: number; backup: number } {
  const bot: CampaignBot = (roll) => ({
    ...CAMPAIGN_BOTS[cards](roll),
    doctor,
  });
  const out = { score: 0, points: 0, left: 0, backup: 0 };
  for (let seed = 1; seed <= DOCTOR_SEEDS; seed++) {
    const c = playCampaign(bot, seed, { cycles: 1, reservoirs, energy: 6 });
    const h = c.history[0];
    const grade = weekResult(h);
    out.score += (WEEK_SCORE[grade] - h.carried.length) / DOCTOR_SEEDS;
    out.points += h.points / DOCTOR_SEEDS;
    out.left += h.carried.length / DOCTOR_SEEDS;
    if (grade === "neededBackup") out.backup += 1 / DOCTOR_SEEDS;
  }
  return out;
}

describe.each(Object.keys(RESERVOIRS))(
  "doctor timing with %s carried",
  (set) => {
    for (const cards of ["smarter", "riskyNoDoctor"]) {
      it(`pays to see the doctor with ${cards} activities`, () => {
        const [early, late, never] = (["early", "late", "never"] as const).map(
          (p) => doctorSurvey(cards, p, RESERVOIRS[set]),
        );
        (
          globalThis as unknown as { console: { log(s: string): void } }
        ).console.log(
          `${set} ${cards}: ` +
            [early, late, never]
              .map(
                (r, i) =>
                  `${["early", "late", "never"][i]} score ${r.score.toFixed(2)} pts ${r.points.toFixed(1)} left ${r.left.toFixed(2)}`,
              )
              .join(" | "),
        );
        expect(late.score).toBeGreaterThan(never.score);
        expect(early.points).toBeGreaterThan(late.points);
        expect(early.left).toBeLessThan(never.left);
        // Never seeing the doctor with reservoirs and the new second groups is a bad week:
        // measured up to 49% backup with #87's rules (both reservoirs, risky cards; 33% before
        // them), so the cap is 55%.
        expect(never.backup).toBeLessThan(0.55);
      });

      it(`pays more to go early than late, and more than never, with ${cards} activities`, () => {
        const [early, late, never] = (["early", "late", "never"] as const).map(
          (p) => doctorSurvey(cards, p, RESERVOIRS[set]),
        );
        // Early against late only with smarter activities (#100), within noise (300 seeds). With
        // riskyNoDoctor activities a late visit scores 0.15-0.18 more, but not because it is late: its
        // +1 energy makes the bot drop an activity that was costing it doses (medication level 0.82
        // late, 0.72 early, 0.75 never). The previous test's early.points > late.points covers that trade.
        if (cards === "smarter")
          expect(early.score).toBeGreaterThanOrEqual(late.score - 0.05);
        // With #87's rules the thoughtful player clears most hidden single reservoirs unseen, so a
        // visit adds less there (#100): early beat never by 0.14 (mold) and 0.30 (staph) with smarter
        // activities. With both carried it still adds 0.82+.
        const margin = set === "both" ? 0.4 : 0.1;
        expect(early.score).toBeGreaterThan(never.score + margin);
      });
    }
  },
);

// Battle length (battle-depth slices 1-2: doors, a 6-turn / 5-turn clock, the backup stop,
// arrivals). The full table with the section 5 targets is in battleDepth.balance.test.ts.
describe("battle length", () => {
  const LENGTH_SEEDS = 150;
  const BOTS: Record<string, CampaignBot> = { ...CAMPAIGN_BOTS };

  function lengths(name: string, kind: "full" | "skirmish") {
    let n = 0;
    let turns = 0;
    let maxLost = 0;
    let maxTurns = 0;
    for (let seed = 1; seed <= LENGTH_SEEDS; seed++) {
      for (const h of playCampaign(BOTS[name], seed).history) {
        if (h.result.kind !== (kind === "full" ? "battle" : "skirmish"))
          continue;
        const o = h.result.outcome;
        n++;
        turns += o.turnsPlayed;
        maxLost = Math.max(maxLost, o.tissue.lost);
        maxTurns = Math.max(maxTurns, o.turnsPlayed);
      }
    }
    return { n, mean: turns / Math.max(1, n), maxLost, maxTurns };
  }

  it("runs skirmishes past turn 1 (first contact is on turn 2) and within the clock", () => {
    for (const name of ["home", "smarter", "risky", "mixed", "skipMeds"]) {
      const r = lengths(name, "skirmish");
      expect(r.n, name).toBeGreaterThan(0);
      expect(r.mean, name).toBeGreaterThan(1.6);
      expect(r.maxTurns, name).toBeLessThanOrEqual(
        turnLimit(PARAMS.battle.skirmish),
      );
    }
  });

  it("makes full battles last longer than one turn for anyone who takes a risk", () => {
    for (const name of ["risky", "mixed", "skipMeds", "riskyNoDoctor"]) {
      const r = lengths(name, "full");
      expect(r.mean, name).toBeGreaterThan(1.5);
      expect(r.maxTurns, name).toBeLessThanOrEqual(
        turnLimit(PARAMS.battle.full),
      );
    }
    expect(lengths("riskyNoDoctor", "full").mean).toBeGreaterThan(2.2);
  });

  it("stops at the backup line, so tissue never drains toward zero", () => {
    // The line is 10 and one turn can cost a few more, so the worst battle ends in the low teens
    // of tissue lost at most; before the stop the worst battles lost 16-20.
    const line = PARAMS.maxTissueHealth - PARAMS.outcome.backupTissueHealth;
    for (const name of ["riskyNoDoctor", "mixed"]) {
      expect(lengths(name, "full").maxLost, name).toBeLessThanOrEqual(
        line + 10,
      );
    }
  });

  it("is deterministic: the same seed plays the same campaign", () => {
    for (const name of ["smarter", "riskyNoDoctor"])
      expect(playCampaign(BOTS[name], 7)).toEqual(playCampaign(BOTS[name], 7));
  });
});
