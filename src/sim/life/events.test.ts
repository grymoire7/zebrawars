import { describe, expect, it } from "vitest";
import {
  advanceDay,
  blockedBy,
  createLife,
  energyPlan,
  medForecast,
  placeActivity,
  placementProblems,
  slipCause,
  slipChanceFor,
  slipRoll,
  weekOver,
  weekStartEvents,
} from "./calendar";
import { PARAMS } from "../params";
import { EVENT_IDS, eventDef, eventFor } from "./events";
import type { EventId, LifeEvent, LifeState } from "./types";

/** The first value in 1..max that satisfies `ok`; a miss throws, so a test never runs on `undefined`. */
function firstSeed(ok: (seed: number) => boolean, max = 300): number {
  for (let seed = 1; seed <= max; seed++) if (ok(seed)) return seed;
  throw new Error(`no seed in 1..${max} satisfies the condition`);
}

/** Places each offered activity, in order, in the first slot placementProblems allows. */
function fillWeek(start: LifeState): LifeState {
  let life = start;
  for (const activity of start.offered) {
    let placed = false;
    for (let day = 0; day < PARAMS.life.days && !placed; day++)
      for (let slot = 0; slot < PARAMS.life.slotsPerDay && !placed; slot++) {
        if (placementProblems(life, day, slot, activity).length === 0) {
          life = placeActivity(life, day, slot, activity).state;
          placed = true;
        }
      }
  }
  return life;
}

describe("event deck", () => {
  it("draws the same event for the same seed and week", () => {
    expect(eventFor(7, 1)).toBe(eventFor(7, 1));
  });
  it("never repeats an event in consecutive weeks", () => {
    for (let seed = 1; seed <= 200; seed++)
      expect(eventFor(seed, 2)).not.toBe(eventFor(seed, 1));
  });
  it("uses every event across seeds", () => {
    const seen = new Set(
      Array.from({ length: 200 }, (_, i) => eventFor(i + 1, 1)),
    );
    expect([...seen].sort()).toEqual([...EVENT_IDS].sort());
  });
  it("leaves the week's dice alone", () => {
    const a = createLife({ seed: 7 });
    const b = createLife({ seed: 7, event: null });
    expect(a.rng).toEqual(b.rng);
    expect(a.event).toBe(eventFor(7, 1));
    expect(b.event).toBeNull();
  });
  it("acts on energy and meds only from day 2 on", () => {
    // Days in PARAMS are 0-based, so day >= 1 is day 2 or later on screen.
    for (const id of EVENT_IDS) {
      const d = eventDef(id);
      if (d.energy) expect(d.energy.day).toBeGreaterThanOrEqual(1);
      if (d.slip) expect(d.slip.day).toBeGreaterThanOrEqual(1);
    }
  });
  it("is plain JSON", () => {
    const life = createLife({ seed: 3 });
    expect(JSON.parse(JSON.stringify(life))).toEqual(life);
  });
  it("opens the week with its event", () => {
    const life = createLife({ seed: 3, event: "stomachBug" });
    expect(weekStartEvents(life)[0]).toEqual({
      type: "WeekEvent",
      event: "stomachBug",
    });
    expect(weekStartEvents(createLife({ seed: 3, event: null }))).toEqual([]);
  });
  it("refuses an activity in a blocked slot", () => {
    const life = createLife({ seed: 1, event: "examReview" });
    expect(blockedBy(life, 2, 0)).toBe("examReview");
    expect(blockedBy(life, 2, 1)).toBeNull();
    expect(placementProblems(life, 2, 0, "band").join()).toContain(
      "Exam review",
    );
    expect(placementProblems(life, 2, 1, "band")).toEqual([]);
  });
  it("gives no energy for a blocked slot, unlike a rest", () => {
    // An activity on day 2's evening brings energy below the maximum, so a refund would show.
    const place = (event: EventId | null) =>
      placeActivity(createLife({ seed: 1, event }), 1, 1, "yard").state;
    const blocked = energyPlan(place("examReview"));
    const open = energyPlan(place(null));
    expect(blocked[2][0]).toBe(blocked[1][1]);
    expect(open[2][0]).toBe(open[1][1] + PARAMS.life.restEnergy);
  });
  it("plays a blocked slot as neither a rest nor an activity, and keeps the rng stream", () => {
    const play = (event: EventId | null) => {
      let s = createLife({ seed: 1, event });
      const events: LifeEvent[] = [];
      while (!weekOver(s)) {
        const r = advanceDay(s);
        s = r.state;
        events.push(...r.events);
      }
      return { s, events };
    };
    const withEvent = play("examReview");
    const without = play(null);
    expect(withEvent.events).toContainEqual({
      type: "SlotBlocked",
      day: 2,
      slot: 0,
      event: "examReview",
    });
    expect(withEvent.s.rng).toEqual(without.s.rng);
    // The same slot is a rest without the event, and nothing at all with it.
    const rested = (events: LifeEvent[]) =>
      events.some(
        (e) =>
          e.type === "ActivityPlayed" &&
          e.activity === "rest" &&
          e.day === 2 &&
          e.slot === 0,
      );
    expect(rested(without.events)).toBe(true);
    expect(rested(withEvent.events)).toBe(false);
  });
  it("skips an activity planted straight into a blocked slot, as if the event took it", () => {
    const base = createLife({ seed: 1, event: "examReview" });
    // placeActivity refuses this, so write the plan directly.
    const planted: LifeState = {
      ...base,
      plan: base.plan.map((row, d) =>
        row.map((p, slot) =>
          d === 2 && slot === 0 ? { activity: "band" as const } : p,
        ),
      ),
    };
    let s = planted;
    const events: LifeEvent[] = [];
    while (!weekOver(s)) {
      const r = advanceDay(s);
      s = r.state;
      events.push(...r.events);
    }
    expect(events.some((e) => e.type === "SlotBlocked" && e.day === 2)).toBe(
      true,
    );
    expect(
      events.some(
        (e) => e.type === "ActivityPlayed" && e.day === 2 && e.slot === 0,
      ),
    ).toBe(false);
  });
  it("leaves every offered activity a legal slot under every event", () => {
    // The hand is a function of the week today, so the seeds repeat one case; they are here for
    // the draw (spec 6.2), when a seed will change the hand.
    for (const event of EVENT_IDS)
      for (const week of [1, 2])
        for (let seed = 1; seed <= 20; seed++) {
          const life = createLife({ seed, week, event });
          for (const base of life.offered) {
            const ok = [0, 1, 2].some((d) =>
              [0, 1].some(
                (s) => placementProblems(life, d, s, base).length === 0,
              ),
            );
            expect(ok, `${event} week ${week} seed ${seed} ${base}`).toBe(true);
          }
        }
  });
  it("drops energy by 1 as day 2 starts", () => {
    // Day 1 is two rests: 5, 6, 6. Day 2 then starts with the drop: 6 to 5.
    const withEvent = advanceDay(createLife({ seed: 1, event: "stomachBug" }));
    const open = advanceDay(createLife({ seed: 1, event: null }));
    expect(withEvent.events).toContainEqual({
      type: "EnergyChanged",
      from: 6,
      to: 5,
    });
    expect(withEvent.state.energy).toBe(open.state.energy - 1);
  });
  it("counts the drop in the energy plan, so placement and play agree", () => {
    const place = (event: EventId | null) =>
      placeActivity(createLife({ seed: 1, event }), 0, 0, "yard").state;
    expect(energyPlan(place("stomachBug"))[1][0]).toBe(
      energyPlan(place(null))[1][0] - 1,
    );
  });
  it("never plays a plan its energy check allowed into negative or off-plan energy", () => {
    // Fill the week with every activity that fits; each placementProblems said "no problems".
    const filled = fillWeek(createLife({ seed: 1, event: "stomachBug" }));
    const plan = energyPlan(filled);
    let s = filled;
    while (!weekOver(s)) {
      const day = s.day;
      const step = advanceDay(s);
      s = step.state;
      // The drop is never clamped: the plan kept energy high enough to take it whole.
      const started = step.events.findIndex(
        (e) => e.type === "DayStarted" && e.day === 1,
      );
      if (day === 0) {
        expect(started, "day 2 starts in day 1's step").toBeGreaterThan(-1);
        const drop = step.events[started + 1];
        expect(drop.type).toBe("EnergyChanged");
        if (drop.type === "EnergyChanged") expect(drop.to).toBe(drop.from - 1);
      } else expect(started).toBe(-1);
      // A day ends where the plan said (the next day's drop lands as that day starts).
      const drop = day === 0 ? 1 : 0;
      expect(s.energy, `end of day ${day + 1}`).toBe(plan[day].at(-1)! - drop);
      expect(plan[day].every((e) => e >= 0)).toBe(true);
    }
  });
});

describe("an event's risk to the day's meds", () => {
  it("risks day 2's meds in a stomach bug unless the morning is a rest", () => {
    let life = createLife({ seed: 1, event: "stomachBug" });
    expect(slipChanceFor(life, 1)).toBeNull();
    life = placeActivity(life, 1, 0, "band").state;
    expect(slipChanceFor(life, 1)).toBe(0.5);
    expect(slipCause(life, 1)).toBe("event");
  });
  it("risks day 2's meds on a busy night unless the evening is a rest", () => {
    let life = createLife({ seed: 1, event: "busyNight" });
    expect(slipChanceFor(life, 1)).toBeNull();
    expect(slipCause(life, 1)).toBeNull();
    life = placeActivity(life, 1, 1, "sleepover").state;
    expect(slipChanceFor(life, 1)).toBe(0.3);
  });
  it("takes the larger of a late night and an event, with one roll", () => {
    let life = createLife({ seed: 1, event: "busyNight" });
    life = placeActivity(life, 1, 1, "game").state;
    expect(slipChanceFor(life, 1)).toBe(PARAMS.life.meds.slip.lateNight);
    expect(slipCause(life, 1)).toBe("lateNight");
  });
  it("says an event slip was the event's", () => {
    const seed = firstSeed((s) => slipRoll(s, 1, 1) < 0.3);
    let life = createLife({ seed, event: "busyNight" });
    life = placeActivity(life, 1, 1, "sleepover").state;
    const events: LifeEvent[] = [];
    while (!weekOver(life)) {
      const r = advanceDay(life);
      life = r.state;
      events.push(...r.events);
    }
    expect(events).toContainEqual({
      type: "MedsSkipped",
      day: 1,
      cause: "slipped",
      because: "event",
    });
  });
  it("lets a tie go to the late night", () => {
    // The bug (50%) and game night (50%) on day 2: the late night is named.
    let life = createLife({ seed: 1, event: "stomachBug" });
    life = placeActivity(life, 1, 0, "band").state;
    life = placeActivity(life, 1, 1, "game").state;
    expect(slipChanceFor(life, 1)).toBe(0.5);
    expect(slipCause(life, 1)).toBe("lateNight");
  });
  it("does not risk another day's meds", () => {
    // An activity in day 1's morning is not the stomach bug's rest slot on day 2.
    let life = createLife({ seed: 1, event: "stomachBug" });
    life = placeActivity(life, 0, 0, "band").state;
    expect(slipChanceFor(life, 0)).toBeNull();
    expect(slipCause(life, 0)).toBeNull();
    expect(slipChanceFor(life, 2)).toBeNull();
  });
  it("lists the event risk in the dose forecast", () => {
    let life = createLife({ seed: 1, event: "busyNight" });
    life = placeActivity(life, 1, 1, "sleepover").state;
    const day = medForecast(life).find((f) => f.day === 1);
    expect(day, "a forecast for day 2").toBeDefined();
    expect(day!.risks).toContainEqual({ kind: "event", chance: 0.3 });
  });
});

describe("the event words and rest slots", () => {
  const WORDS: Record<EventId, [string, string, number | null]> = {
    examReview: [
      "Exam review",
      "Day 3 daytime is taken up by exam review. Plan around it.",
      null,
    ],
    stomachBug: [
      "Stomach bug",
      "A stomach bug on day 2: you start that day with 1 less energy, and the day's routine is shaky unless you rest in the daytime.",
      0,
    ],
    familyDinner: [
      "Family dinner",
      "Day 1 evening is a family dinner. Plan around it.",
      null,
    ],
    busyNight: [
      "Busy night at home",
      "Day 2 evening is hectic at home, and the usual meds reminder may get missed unless you keep the evening quiet.",
      1,
    ],
  };
  it("pins every event's title, text and rest slot", () => {
    for (const id of EVENT_IDS) {
      const def = eventDef(id);
      const [title, text, restSlot] = WORDS[id];
      expect([def.title, def.text, def.slip?.restSlot ?? null], id).toEqual([
        title,
        text,
        restSlot,
      ]);
    }
  });
});

describe("the test helpers", () => {
  it("firstSeed throws, naming the range, when nothing matches", () => {
    expect(() => firstSeed(() => false, 5)).toThrow("no seed in 1..5");
    expect(firstSeed((n) => n === 3)).toBe(3);
  });
});

describe("the energy plan and the days it predicts", () => {
  it("ends every filled day where advanceDay does, for every event", () => {
    for (const event of EVENT_IDS)
      for (let seed = 1; seed <= 5; seed++) {
        const start = fillWeek(createLife({ seed, event }));
        const plan = energyPlan(start);
        let s = start;
        while (!weekOver(s)) {
          const day = s.day;
          s = advanceDay(s).state;
          // The next day's start drop has landed by the time advanceDay returns.
          const next = eventDef(event).energy;
          const drop = next && next.day === day + 1 ? next.delta : 0;
          expect(s.energy, `${event} seed ${seed} day ${day + 1}`).toBe(
            Math.max(0, plan[day].at(-1)! + drop),
          );
        }
      }
  });
  it("needs every energy drop to land on day 2 or later", () => {
    // createLife applies no start-of-week drop, so a day-0 drop would silently do nothing.
    for (const id of EVENT_IDS) {
      const drop = eventDef(id).energy;
      if (drop)
        expect(
          drop.day,
          `${id}: createLife must apply a day-0 drop before an event can have one`,
        ).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("the game night activity face", () => {
  it("can keep its fixed late-night percentage: no event's chance is larger", () => {
    // The activity face prints the late night's chance. If an event ever beat it, the larger chance wins
    // in the sim (slipChanceFor) and the face would understate the risk.
    for (const id of EVENT_IDS) {
      const slip = eventDef(id).slip;
      if (slip)
        expect(
          slip.chance,
          `${id}: the game night activity face (sim/life/preview.ts) must use slipChanceFor`,
        ).toBeLessThanOrEqual(PARAMS.life.meds.slip.lateNight);
    }
  });
});

describe("an event's meds line", () => {
  it("exists exactly for the events that can slip the meds", () => {
    for (const id of EVENT_IDS) {
      const def = eventDef(id);
      expect(def.slipLine !== null, id).toBe(def.slip !== null);
    }
  });
});
