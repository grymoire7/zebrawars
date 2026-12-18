import { describe, expect, it } from "vitest";
import { BOTS, playBattle } from "./battle/bots";
import { CAMPAIGN_BOTS, playCampaign } from "./campaignBots";
import { startEnergyOf, type DifficultyId } from "./difficulty";
import { enumeratePlans } from "./enumerate";
import { createLife } from "./life/calendar";
import { offeredFor } from "./life/activities";
import { EVENT_IDS } from "./life/events";
import type { EventId } from "./life/types";
import { PARAMS } from "./params";

// The harder summer against the standard one (plan replayability-3, Task 2). Both play the same
// 300 seeded campaigns with the thoughtful week (CAMPAIGN_BOTS.smarter: bestPlacements, early
// doctor) and every battle by the thoughtful player; `engulfAll` replays the same full-fight
// openings. The week plans are counted with enumeratePlans for every event and none, week 2 at
// every energy a smart week 1 hands on (weekEndPreview's `next`, from the played campaigns). See the table
// with `npx vitest run src/sim/difficulty.balance.test.ts --silent=false`.

const SEEDS = 300;
const EVENTS: readonly (EventId | null)[] = [null, ...EVENT_IDS];
const WEEKS = [1, 2] as const;
/** Measured at harder {1, 0, 1}; the pins below. */
const GOAL1 = 0.92;
const GOAL2 = 0.89;
const CLEARED = 0.64;
const ENGULF = 0.16;

interface Survey {
  /** Week-2 starting energy (weekEndPreview's next) -> campaigns. */
  week2Energy: Map<number, number>;
  /** Share of campaigns that meet the goal, by week. */
  goal: Record<(typeof WEEKS)[number], number>;
  full: number;
  cleared: number;
  allCleared: number;
  /** Full fights and thoughtful clears in week 1 only (no reservoir carried in). */
  full1: number;
  cleared1: number;
}

function survey(difficulty: DifficultyId): Survey {
  const s: Survey = {
    week2Energy: new Map(),
    goal: { 1: 0, 2: 0 },
    full: 0,
    cleared: 0,
    allCleared: 0,
    full1: 0,
    cleared1: 0,
  };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const c = playCampaign(
      CAMPAIGN_BOTS.smarter,
      seed,
      { difficulty },
      (start) => {
        if (start.kind !== "full") return;
        const all = playBattle(BOTS.engulfAll, start, seed).outcome;
        s.allCleared += all.grade === "cleared" ? 1 : 0;
      },
    );
    const next = c.history[0].energyNext;
    s.week2Energy.set(next, (s.week2Energy.get(next) ?? 0) + 1);
    for (const h of c.history) {
      if (h.goalMet) s.goal[h.week as 1 | 2] += 1 / SEEDS;
      if (h.result.kind !== "battle") continue;
      const cleared = h.result.outcome.grade === "cleared" ? 1 : 0;
      s.full++;
      s.cleared += cleared;
      if (h.week === 1) {
        s.full1++;
        s.cleared1 += cleared;
      }
    }
  }
  return s;
}

const surveys: Record<DifficultyId, Survey> = {
  standard: survey("standard"),
  harder: survey("harder"),
};

/** Week-2 energies the played campaigns start with, lowest first. */
const week2Energies = (s: Survey) =>
  [...s.week2Energy.keys()].sort((a, b) => a - b);

/** The week-2 energy most standard campaigns start with: the reference for week 2's shares. */
const standardWeek2 = [...surveys.standard.week2Energy].sort(
  (a, b) => b[1] - a[1] || b[0] - a[0],
)[0][0];

interface Count {
  plans: number;
  winning: number;
}

/** Legal plans of the week's hand and how many reach the goal (the hand is the week's, seed 1). */
function count(week: 1 | 2, event: EventId | null, energy: number): Count {
  const plans = enumeratePlans(
    createLife({ seed: 1, week, event, energy }),
    offeredFor(week),
  );
  return {
    plans: plans.length,
    winning: plans.filter((p) => p.points >= PARAMS.life.goalTarget).length,
  };
}

interface Row {
  week: 1 | 2;
  event: EventId | null;
  /** Harder's energy for the row; standard is at its start energy (week 1) or standardWeek2. */
  energy: number;
  standard: Count;
  harder: Count;
}

const rows: Row[] = [];
for (const event of EVENTS)
  rows.push({
    week: 1,
    event,
    energy: startEnergyOf("harder"),
    standard: count(1, event, startEnergyOf("standard")),
    harder: count(1, event, startEnergyOf("harder")),
  });
for (const energy of week2Energies(surveys.harder))
  for (const event of EVENTS)
    rows.push({
      week: 2,
      event,
      energy,
      standard: count(2, event, standardWeek2),
      harder: count(2, event, energy),
    });

const share = (c: Count) => c.winning / c.plans;
const ratio = (r: Row) => share(r.harder) / share(r.standard);
const keyOf = (r: Row) => `week ${r.week} ${r.event} energy ${r.energy}`;
const per = (x: number, n: number) => (n > 0 ? x / n : 0);
const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(5);

describe("the harder summer", () => {
  it("prints the table", () => {
    const lines: string[] = [];
    for (const d of ["standard", "harder"] as const) {
      const s = surveys[d];
      lines.push(
        `${d.padEnd(9)} week-2 energy ${week2Energies(s)
          .map((e) => `${e}:${s.week2Energy.get(e)}`)
          .join(" ")} | goal w1 ${pct(s.goal[1])} w2 ${pct(s.goal[2])}` +
          ` | full ${s.full} thoughtful clears ${pct(per(s.cleared, s.full))}` +
          ` engulfAll ${pct(per(s.allCleared, s.full))}` +
          ` | week 1: full ${s.full1} clears ${pct(per(s.cleared1, s.full1))}`,
      );
    }
    lines.push("week event          standard (e)          harder (e)   ratio");
    for (const r of rows) {
      const cell = (c: Count, e: number) =>
        `${c.winning}/${c.plans} (${e})`.padStart(18);
      const stdEnergy =
        r.week === 1 ? startEnergyOf("standard") : standardWeek2;
      lines.push(
        `${r.week}    ${String(r.event).padEnd(13)}${cell(r.standard, stdEnergy)}  ${cell(r.harder, r.energy)}` +
          `  ${ratio(r).toFixed(2)}`,
      );
    }
    (
      globalThis as unknown as { console: { log(s: string): void } }
    ).console.log(lines.join("\n"));
  });

  it("leaves every week solvable under every event and none, at every week-2 energy played", () => {
    for (const r of rows) expect(r.harder.winning, keyOf(r)).toBeGreaterThan(0);
  });

  // Week 1: the 60% bar applies to the events that change which plans reach the goal. busyNight
  // only puts the meds at risk, so its plan counts equal the no-event week's by construction; those
  // two only have to be harder than standard. Week 2 starts where a smart week 1 left it, so it only
  // has to be no easier than standard at every energy played (at 6 it is the same week).
  // Measured (seed 1, harder {1, 0, 1}; 300 campaigns start week 2 at 5 (11) or 6 (289)): week 1
  // ratio 0.14 exam review, 0.20 stomach bug, 0.09 family dinner (38 plans), 0.80 none and busy
  // night; week 2 at 5: 0.20 for the three events (490+ plans), 0.99 none and busy night; at 6: 1.00.
  const TIGHT: readonly (EventId | null)[] = [
    "examReview",
    "stomachBug",
    "familyDinner",
  ];
  it("is harder for a person: week 1's goal-changing events keep at most 60% of the standard share, 20+ plans", () => {
    for (const r of rows) {
      if (r.week === 2) expect(ratio(r), keyOf(r)).toBeLessThanOrEqual(1);
      else if (TIGHT.includes(r.event)) {
        expect(ratio(r), keyOf(r)).toBeLessThanOrEqual(0.6);
        expect(r.harder.winning, keyOf(r)).toBeGreaterThanOrEqual(20);
      } else expect(ratio(r), keyOf(r)).toBeLessThan(1);
    }
  });

  // Measured (300 seeds, harder {1, 0, 1}, 4-5 skirmish strep, the digest turn and one bigger strep
  // per missed dose, #80): 92% of week 1s and 89% of week 2s meet the goal (standard 95% and 90%;
  // week 2 was 84% before #80, and 95% with 2-3 strep).
  // The pins (one-sided, 0.05 below the measured rates) are the binding checks.
  it("keeps the planner's goal rate near its measure", () => {
    expect(surveys.harder.goal[1]).toBeGreaterThanOrEqual(GOAL1 - 0.05);
    expect(surveys.harder.goal[2]).toBeGreaterThanOrEqual(GOAL2 - 0.05);
  });

  // The 85% bar documents the ruling. Week 2 missed it with 4-5 strep (#79, 84%) and meets it again
  // since a missed dose grows one strep (#80, 89%).
  it("stays winnable by a planner: the adaptive week meets the goal in 85%+ of campaigns", () => {
    for (const week of WEEKS)
      expect(surveys.harder.goal[week], `week ${week}`).toBeGreaterThanOrEqual(
        0.85,
      );
  });

  // Measured (300 seeds, harder {1, 0, 1}, #87's rules): the thoughtful player clears 64% of 225
  // full fights (standard 82% of 174) and engulfAll 16% (standard 33%). One less starting energy
  // does most of it: the best plan at 4 energy plays riskier versions, so week 1 has more full
  // fights (126 to 95) and clears 52% of them. Before #87's rules: 72% (standard 96%) and 27%.
  // The pins are the binding checks: the thoughtful clear rate within 0.05 either side of the
  // measured rate, engulfAll's one-sided (at most 0.05 above). The 55-92% band and "engulfAll no
  // better than standard" document the ruling.
  it("tightens the full fight after a smart week to 55-92% cleared, mindless play no better", () => {
    const h = surveys.harder;
    const st = surveys.standard;
    expect(h.full).toBeGreaterThan(0);
    expect(st.full).toBeGreaterThan(0);
    const cleared = per(h.cleared, h.full);
    expect(cleared).toBeGreaterThanOrEqual(0.55);
    expect(cleared).toBeLessThanOrEqual(0.92);
    expect(cleared).toBeGreaterThanOrEqual(CLEARED - 0.05);
    expect(cleared).toBeLessThanOrEqual(CLEARED + 0.05);
    expect(per(h.allCleared, h.full)).toBeLessThanOrEqual(
      per(st.allCleared, st.full),
    );
    expect(per(h.allCleared, h.full)).toBeLessThanOrEqual(ENGULF + 0.05);
  });
});
