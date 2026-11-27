import { describe, expect, it } from "vitest";
import { enumeratePlans } from "./enumerate";
import { bestPlacements, LIFE_BOTS, playWeek } from "./life/bots";
import { blockedBy, createLife, weekOver } from "./life/calendar";
import { handFor } from "./life/cards";
import { EVENT_IDS } from "./life/events";
import { PARAMS } from "./params";

// No event may leave a week's hand without a plan that meets the goal, and every bot must play a
// whole week under every event without placing a card where the event sits.

describe("the event deck", () => {
  for (const event of EVENT_IDS)
    for (const week of [1, 2] as const) {
      it(`lets some plan reach the goal in week ${week} with ${event}`, () => {
        const plans = enumeratePlans(
          createLife({ seed: 1, week, event }),
          handFor(week),
        );
        expect(Math.max(...plans.map((p) => p.points))).toBeGreaterThanOrEqual(
          PARAMS.life.goalTarget,
        );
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
                if (p) expect(blockedBy(life, d, s), where).toBeNull();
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
});
