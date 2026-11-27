import { describe, expect, it } from "vitest";
import { BOTS, playBattle } from "./battle/bots";
import { CAMPAIGN_BOTS, playCampaign } from "./campaignBots";
import type { DifficultyId } from "./difficulty";
import { enumeratePlans } from "./enumerate";
import { createLife } from "./life/calendar";
import { handFor } from "./life/cards";
import { EVENT_IDS } from "./life/events";
import type { EventId } from "./life/types";
import { PARAMS } from "./params";

// The harder summer against the standard one (plan replayability-3, Task 2). Both play the same
// 300 seeded campaigns with the thoughtful week (CAMPAIGN_BOTS.smarter: bestPlacements, early
// doctor) and every battle by the thoughtful player; `engulfAll` replays the same full-fight
// openings. The week plans are counted with enumeratePlans for every event and none, week 2 at the
// energy a smart week 1 hands on (carryPreview's `next`, from the played campaigns). See the table
// with `npx vitest run src/sim/difficulty.balance.test.ts --silent=false`.

const SEEDS = 300;
const EVENTS: readonly (EventId | null)[] = [null, ...EVENT_IDS];
const WEEKS = [1, 2] as const;

interface Survey {
  /** Week-2 starting energy (carryPreview's next) -> campaigns. */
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
      if (h.result.kind === "quiet" || h.result.battleKind !== "full") continue;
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

/** The week-2 energy most smart campaigns start with. */
const usualWeek2 = (s: Survey) =>
  [...s.week2Energy].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];

const startEnergy = (d: DifficultyId) =>
  PARAMS.life.startEnergy - PARAMS.difficulty[d].startEnergyLess;

const energyFor = (d: DifficultyId, week: 1 | 2) =>
  week === 1 ? startEnergy(d) : usualWeek2(surveys[d]);

interface Count {
  plans: number;
  winning: number;
}

/** Legal plans of the week's hand and how many reach the goal (the hand is the week's, seed 1). */
function count(week: 1 | 2, event: EventId | null, energy: number): Count {
  const plans = enumeratePlans(
    createLife({ seed: 1, week, event, energy }),
    handFor(week),
  );
  return {
    plans: plans.length,
    winning: plans.filter((p) => p.points >= PARAMS.life.goalTarget).length,
  };
}

const counts = new Map<string, Record<DifficultyId, Count>>();
for (const week of WEEKS)
  for (const event of EVENTS)
    counts.set(`${week}:${event}`, {
      standard: count(week, event, energyFor("standard", week)),
      harder: count(week, event, energyFor("harder", week)),
    });

const share = (c: Count) => c.winning / c.plans;
const per = (x: number, n: number) => (n > 0 ? x / n : 0);
const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(5);

describe("the harder summer", () => {
  it("prints the table", () => {
    const lines: string[] = [];
    for (const d of ["standard", "harder"] as const) {
      const s = surveys[d];
      lines.push(
        `${d.padEnd(9)} week-2 energy ${[...s.week2Energy]
          .sort((a, b) => a[0] - b[0])
          .map(([e, n]) => `${e}:${n}`)
          .join(" ")} | goal w1 ${pct(s.goal[1])} w2 ${pct(s.goal[2])}` +
          ` | full ${s.full} thoughtful clears ${pct(per(s.cleared, s.full))}` +
          ` engulfAll ${pct(per(s.allCleared, s.full))}` +
          ` | week 1: full ${s.full1} clears ${pct(per(s.cleared1, s.full1))}`,
      );
    }
    lines.push("week event          standard (e)          harder (e)   ratio");
    for (const week of WEEKS)
      for (const event of EVENTS) {
        const c = counts.get(`${week}:${event}`) as Record<DifficultyId, Count>;
        const cell = (d: DifficultyId) =>
          `${c[d].winning}/${c[d].plans} (${energyFor(d, week)})`.padStart(18);
        lines.push(
          `${week}    ${String(event).padEnd(13)}${cell("standard")}  ${cell("harder")}` +
            `  ${(share(c.harder) / share(c.standard)).toFixed(2)}`,
        );
      }
    (
      globalThis as unknown as { console: { log(s: string): void } }
    ).console.log(lines.join("\n"));
  });

  it("leaves every week solvable under every event and none", () => {
    for (const [key, c] of counts)
      expect(c.harder.winning, key).toBeGreaterThan(0);
  });

  // The 60% bar applies to the events that change which plans reach the goal. busyNight only puts
  // the pills at risk, so its plan counts equal the no-event week's by construction; those two
  // weeks only have to be harder than standard. Measured (seed 1): week 1 ratio 0.14 exam review,
  // 0.20 stomach bug, 0.09 family dinner (38 plans), 0.80 none and busy night; week 2 0.20 for the
  // three events (490+ plans), 0.99 none and busy night.
  const TIGHT: readonly (EventId | null)[] = [
    "examReview",
    "stomachBug",
    "familyDinner",
  ];
  it("is harder for a person: the goal-changing events keep at most 60% of the standard share, 20+ plans", () => {
    for (const week of WEEKS)
      for (const event of EVENTS) {
        const key = `${week}:${event}`;
        const c = counts.get(key) as Record<DifficultyId, Count>;
        const ratio = share(c.harder) / share(c.standard);
        if (TIGHT.includes(event)) {
          expect(ratio, key).toBeLessThanOrEqual(0.6);
          expect(c.harder.winning, key).toBeGreaterThanOrEqual(20);
        } else expect(ratio, key).toBeLessThan(1);
      }
  });

  // Measured (300 seeds, harder {1, 1, 1}): the adaptive week meets the goal in 92% of week 1s and
  // 91% of week 2s (standard 95% and 96%).
  it("stays winnable by a planner: the adaptive week meets the goal in 85%+ of campaigns", () => {
    for (const week of WEEKS)
      expect(surveys.harder.goal[week], `week ${week}`).toBeGreaterThanOrEqual(
        0.85,
      );
    expect(surveys.harder.goal[1]).toBeGreaterThanOrEqual(0.92 - 0.05);
    expect(surveys.harder.goal[2]).toBeGreaterThanOrEqual(0.91 - 0.05);
  });

  // Measured (300 seeds, harder {1, 1, 1}): the thoughtful player clears 63% of 252 full fights
  // (standard 96% of 166) and engulfAll 25% (standard 42%). One less starting energy does most of
  // it: the best plan at 4 energy plays riskier versions, so week 1 has more full fights (126 to
  // 95) and clears 67% of them. The pins sit 0.05 either side of the measured rates.
  it("tightens the full fight after a smart week to 55-92% cleared, mindless play no better", () => {
    const h = surveys.harder;
    const st = surveys.standard;
    const cleared = per(h.cleared, h.full);
    expect(cleared).toBeGreaterThanOrEqual(0.55);
    expect(cleared).toBeLessThanOrEqual(0.92);
    expect(cleared).toBeGreaterThanOrEqual(0.63 - 0.05);
    expect(cleared).toBeLessThanOrEqual(0.63 + 0.05);
    expect(per(h.allCleared, h.full)).toBeLessThanOrEqual(
      per(st.allCleared, st.full),
    );
    expect(per(h.allCleared, h.full)).toBeLessThanOrEqual(0.25 + 0.05);
  });
});
