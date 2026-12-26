import { describe, expect, it } from "vitest";
import { enumeratePlans } from "./enumerate";
import { bestPlacements, LIFE_BOTS, placeFitting, playWeek } from "./life/bots";
import { advanceDay, blockedBy, createLife, weekOver } from "./life/calendar";
import { offeredFor } from "./life/activities";
import { EVENT_IDS } from "./life/events";
import type { EventId, LifeState } from "./life/types";
import { PARAMS } from "./params";

// No event may leave a week's hand without a plan that meets the goal, and every bot must play a
// whole week under every event without placing a card where the event sits. A memorised plan
// should stop working (spec 6.4), while a player who plans around the event still meets the goal.

const SEEDS = 300;

/** Plays a week from a seed; `event` as playWeek's. */
type PlaySeed = (seed: number, event?: EventId | null) => LifeState;

/** Share of fresh weeks (seeds 1..SEEDS) that meet the goal; `event` as playWeek's. */
function goalRate(play: PlaySeed, event?: EventId | null): number {
  let met = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const life = play(seed, event);
    if (life.goal.points >= life.goal.target) met++;
  }
  return met / SEEDS;
}

/** The best plan for a week with no event, played unchanged under the week's event. */
function memorised(seed: number, week: number, event?: EventId | null) {
  const plan = bestPlacements(createLife({ seed, week, event: null }));
  let life = placeFitting(createLife({ seed, week, event }), plan);
  while (!weekOver(life)) life = advanceDay(life).state;
  return life;
}

/**
 * The events under which `play` never meets the goal. Asserts first that it always does with no
 * event, so a plan that fails anyway cannot count as broken.
 */
function eventsThatBreak(play: PlaySeed): EventId[] {
  expect(goalRate(play, null)).toBe(1);
  return EVENT_IDS.filter((e) => goalRate(play, e) === 0);
}

describe("the event deck", () => {
  for (const event of EVENT_IDS)
    for (const week of [1, 2] as const) {
      it(`lets some plan reach the goal in week ${week} with ${event}`, () => {
        // The hand is a function of the week today, so these seeds repeat one case; they are here
        // for the draw (spec 6.2), when a seed will change the hand.
        for (const seed of [1, 2, 3]) {
          const plans = enumeratePlans(
            createLife({ seed, week, event }),
            offeredFor(week),
          );
          expect(
            Math.max(...plans.map((p) => p.points)),
            `seed ${seed}`,
          ).toBeGreaterThanOrEqual(PARAMS.life.goalTarget);
        }
      });
    }

  for (const [name, bot] of Object.entries(LIFE_BOTS))
    it(`lets the ${name} bot finish every week under every event`, () => {
      for (const event of EVENT_IDS)
        for (const week of [1, 2] as const)
          for (let seed = 1; seed <= 50; seed++) {
            const where = `${event} week ${week} seed ${seed}`;
            const life = playWeek(bot, seed, week, event);
            expect(life.event, where).toBe(event);
            expect(weekOver(life), where).toBe(true);
            life.plan.forEach((day, d) =>
              day.forEach((p, s) => {
                if (p.activity !== "rest")
                  expect(blockedBy(life, d, s), where).toBeNull();
              }),
            );
          }
    });

  it("searches each event's week afresh, not a plan cached for another event", () => {
    for (const week of [1, 2] as const) {
      bestPlacements(createLife({ seed: 1, week, event: null }));
      for (const event of EVENT_IDS) {
        const life = createLife({ seed: 1, week, event });
        for (const p of bestPlacements(life))
          expect(
            blockedBy(life, p.day, p.slot),
            `${event} week ${week}`,
          ).toBeNull();
      }
    }
  });

  // Counted per event, not as a miss rate over drawn weeks: that rate also moves with how often
  // each event is drawn, so adding an event would shift it (#54). Measured (300 seeds): family
  // dinner breaks the week-1 plan; exam review, stomach bug and family dinner break week 2's.
  it.each([
    { week: 1, atLeast: 1 },
    { week: 2, atLeast: 2 },
  ] as const)(
    "breaks week $week's memorised plan with at least $atLeast of the events",
    ({ week, atLeast }) => {
      const breaking = eventsThatBreak((seed, event) =>
        memorised(seed, week, event),
      );
      expect(breaking.length, breaking.join(", ")).toBeGreaterThanOrEqual(
        atLeast,
      );
    },
  );

  // The forgetful bot plays the SLOTS shape in week 1 only.
  it("breaks the fixed week-1 shape with at least one event", () => {
    const breaking = eventsThatBreak((seed, event) =>
      playWeek(LIFE_BOTS.forgetful, seed, 1, event),
    );
    expect(breaking.length, breaking.join(", ")).toBeGreaterThanOrEqual(1);
  });

  // Measured (300 seeds): 100% in both weeks.
  it.each([1, 2] as const)(
    "lets a player who plans around the event meet week %i's goal",
    (week) => {
      expect(
        goalRate((seed) => playWeek(LIFE_BOTS.smarter, seed, week)),
      ).toBeGreaterThanOrEqual(0.85);
    },
  );
});
