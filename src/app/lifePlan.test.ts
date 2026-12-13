import { describe, expect, it } from "vitest";
import { advanceDay, createLife, placeActivity } from "../sim/life/calendar";
import { slipRoll } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import { activityDef } from "../sim/life/activities";
import { eventDef } from "../sim/life/events";
import { lifeBeats } from "./lifeWeek";
import {
  blockedTitle,
  clearPending,
  earliestDoctorSlot,
  earlyHomeCardLine,
  ENERGY_ADVICE,
  energyAdvice,
  friendlyProblem,
  LATE_NIGHT,
  PROBLEM_TEXT,
  SLOT_NAMES,
  NO_PENDING,
  pickedActivityVersion,
  placementCheck,
  selectActivity,
  tapActivity,
  tapSlot,
} from "./lifePlan";

const put = (
  l: LifeState,
  d: number,
  s: number,
  c: Parameters<typeof placeActivity>[3],
) => placeActivity(l, d, s, c).state;

describe("friendlyProblem", () => {
  it("rewords sim problems and passes unknown ones through", () => {
    expect(friendlyProblem("not enough energy")).toBe(PROBLEM_TEXT.noEnergy);
    expect(friendlyProblem("lake is already on day 1")).toBe(
      PROBLEM_TEXT.alreadyPlanned(2),
    );
    expect(friendlyProblem("odd")).toBe("odd");
  });
  it("capitalises a taken-slot problem", () => {
    expect(friendlyProblem("that time slot is taken by Exam review")).toBe(
      "That time slot is taken by Exam review",
    );
  });
});

/** An energy refusal: the lead, then one way to fit the activity. */
const advice = (rest: string) => `${ENERGY_ADVICE.lead} ${rest}`;

describe("placementCheck", () => {
  it("lets a planned card move, and blocks a sleepover on the last day", () => {
    let l = createLife({ event: null, seed: 1 });
    l = put(l, 0, 0, "band");
    expect(placementCheck(l, 1, 0, "band").ok).toBe(true);
    const bad = placementCheck(l, 2, 1, "sleepover");
    expect(bad.ok).toBe(false);
    expect(bad.reasons[0]).toBe(PROBLEM_TEXT.sleepover);
  });
});

describe("placementCheck for the trip", () => {
  const week2 = () => createLife({ event: null, seed: 1, week: 2 });
  it("explains the trip on days 1 and 2's evenings in its own words", () => {
    for (const d of [0, 1]) {
      const c = placementCheck(week2(), d, 1, "trip");
      expect(c.ok).toBe(false);
      expect(c.reasons).toEqual([PROBLEM_TEXT.tripDay("3")]);
    }
  });
  it("leads with the day-3 reason on days 1 and 2's day slots", () => {
    for (const d of [0, 1]) {
      const c = placementCheck(week2(), d, 0, "trip");
      expect(c.ok).toBe(false);
      expect(c.reasons[0]).toBe(PROBLEM_TEXT.tripDay("3"));
    }
  });
  it("says the trip leaves in the evening when day 3's day slot is tapped", () => {
    const c = placementCheck(week2(), 2, 0, "trip");
    expect(c.ok).toBe(false);
    expect(c.reasons).toEqual([PROBLEM_TEXT.tripEvening]);
  });
  it("accepts day 3's evening", () => {
    expect(placementCheck(week2(), 2, 1, "trip").ok).toBe(true);
  });
  it("keeps game night's wording", () => {
    expect(friendlyProblem("game night is only in the evening")).toBe(
      PROBLEM_TEXT.gameNightEvening,
    );
  });
});

describe("pending pick", () => {
  it("activity first, then a slot, places it", () => {
    const a = tapActivity(NO_PENDING, "yard");
    expect(a.pending).toEqual({ activity: "yard", slot: null });
    const b = tapSlot(a.pending, 1, 0, null);
    expect(b.effect).toEqual({
      type: "place",
      activity: "yard",
      day: 1,
      slot: 0,
    });
    expect(b.pending).toEqual(NO_PENDING);
  });

  it("slot first highlights it, then an activity places it", () => {
    const a = tapSlot(NO_PENDING, 2, 1, null);
    expect(a.pending.slot).toEqual({ day: 2, slot: 1 });
    expect(a.effect).toBeNull();
    const b = tapActivity(a.pending, "yard");
    expect(b.effect).toEqual({
      type: "place",
      activity: "yard",
      day: 2,
      slot: 1,
    });
    expect(b.pending).toEqual(NO_PENDING);
  });

  it("tapping the chosen slot or activity again unselects", () => {
    const s = tapSlot(NO_PENDING, 0, 0, null).pending;
    expect(tapSlot(s, 0, 0, null).pending).toEqual(NO_PENDING);
    const a = tapActivity(NO_PENDING, "yard").pending;
    expect(tapActivity(a, "yard").pending).toEqual(NO_PENDING);
  });

  it("tapping a placed activity with nothing picked takes it off", () => {
    const r = tapSlot(NO_PENDING, 0, 1, "yard");
    expect(r.effect).toEqual({ type: "remove", day: 0, slot: 1 });
  });

  it("an option change selects the activity and drops a waiting slot", () => {
    const waiting = tapSlot(NO_PENDING, 0, 0, null).pending;
    expect(selectActivity(waiting, "yard")).toEqual({
      activity: "yard",
      slot: null,
    });
  });

  it("rest clears an occupied slot and escape clears the pick", () => {
    const rest = tapActivity(NO_PENDING, "rest").pending;
    expect(tapSlot(rest, 1, 1, "yard").effect).toEqual({
      type: "remove",
      day: 1,
      slot: 1,
    });
    expect(clearPending()).toEqual(NO_PENDING);
  });
});

describe("earliestDoctorSlot", () => {
  it("is the first empty slot from today once the doctor is offered", () => {
    const l = {
      ...createLife({ event: null, seed: 1 }),
      offered: [
        ...createLife({ event: null, seed: 1 }).offered,
        "doctor" as const,
      ],
    };
    const filled = put(l, 0, 0, "band");
    expect(earliestDoctorSlot(filled)).toEqual({ day: 0, slot: 1 });
  });
});

describe("game night in the UI model", () => {
  it("tells the slip without blame, and shows the missed chip afterwards", () => {
    expect(
      lifeBeats([{ type: "MedsSkipped", day: 1, cause: "slipped" }]),
    ).toEqual(["Game night ran late; the evening meds slipped."]);
    let seed = 1;
    let l = put(createLife({ event: null, seed }), 1, 1, "game");
    while (slipRoll(seed, 1, 1) >= 0.5) {
      seed++;
      l = put(createLife({ event: null, seed }), 1, 1, "game");
    }
    l = advanceDay(advanceDay(l).state).state;
    expect(l.doses.find((d) => d.week === 1 && d.day === 1)).toMatchObject({
      taken: false,
      cause: "slipped",
    });
  });

  it("refuses game night in the daytime with a clear message", () => {
    const c = placementCheck(
      createLife({ event: null, seed: 1 }),
      1,
      0,
      "game",
    );
    expect(c.ok).toBe(false);
    expect(c.reasons[0]).toBe(PROBLEM_TEXT.gameNightEvening);
  });
});

describe("energy hint", () => {
  const fill = (
    ...xs: [number, number, Parameters<typeof placeActivity>[3]][]
  ) =>
    xs.reduce(
      (l, [d, s, c]) => put(l, d, s, c),
      createLife({ event: null, seed: 1 }),
    );

  it("names the cheapest card to drop for the plan to fit", () => {
    // 5 energy: yard (2), sleepover packed (2), band (1) and game night (1) leave no room, and no free slot suits the lake.
    const l = fill(
      [0, 0, "yard"],
      [0, 1, "sleepover"],
      [1, 0, "band"],
      [2, 1, "game"],
    );
    const c = placementCheck(l, 2, 0, "lake");
    expect(c.ok).toBe(false);
    expect(c.reasons[0]).toBe(
      advice(
        ENERGY_ADVICE.dropOne(
          activityDef("band").label,
          2,
          activityDef("lake").label,
        ),
      ),
    );
  });

  it("offers a slot where it fits when a later one works", () => {
    const l = fill([0, 0, "yard"], [0, 1, "sleepover"]);
    expect(energyAdvice(l, 1, 0, "lake")).toBe(
      advice(
        ENERGY_ADVICE.fitsIn(
          ENERGY_ADVICE.slotOnDay(SLOT_NAMES.evening.toLowerCase(), 2),
        ),
      ),
    );
  });

  it("falls back to a plain line when no slot or drop helps", () => {
    // No energy to start, so the lake can never fit day 1's daytime: no rest comes before it, and
    // dropping later activities can't help. Day 1's evening has only one rest's refund, and the yard
    // and band leave the later evenings at 0, so no other free slot holds it either.
    let l = createLife({ event: null, seed: 1, energy: 0 });
    l = put(l, 1, 0, "yard");
    l = put(l, 2, 0, "band");
    expect(energyAdvice(l, 0, 0, "lake")).toBe(advice(ENERGY_ADVICE.fallback));
  });

  it("with the full offer, the plan really does not fit and each refusal says what to drop", () => {
    let l = createLife({ event: null, seed: 1 });
    const order: [number, number, Parameters<typeof placeActivity>[3]][] = [
      [0, 0, "yard"],
      [0, 1, "sleepover"],
      [1, 1, "lake"],
      [2, 1, "game"],
      [2, 0, "band"],
    ];
    const refused: string[] = [];
    for (const [d, s, c] of order) {
      const chk = placementCheck(l, d, s, c);
      if (chk.ok) l = put(l, d, s, c);
      else refused.push(chk.reasons[0]);
    }
    expect(refused.length).toBeGreaterThan(0);
    for (const r of refused) expect(r.startsWith(advice(""))).toBe(true);
  });
});

it("the last-resort energy line says an activity, not a card", () => {
  expect(ENERGY_ADVICE.fallback).toMatch(/activity/);
  expect(ENERGY_ADVICE.fallback).not.toMatch(/card/);
});

describe("earlyHomeCardLine", () => {
  it("says the meds stay on routine when no event risks that day", () => {
    const none = createLife({ event: null, seed: 1 });
    expect(earlyHomeCardLine(none, 1)).toBe(LATE_NIGHT.earlyClear);
    // An event on another day, or with no meds risk, changes nothing.
    const dinner = createLife({ event: "familyDinner", seed: 1 });
    expect(earlyHomeCardLine(dinner, 1)).toBe(LATE_NIGHT.earlyClear);
  });

  it("names the event whose risk remains on its day", () => {
    // The bug's risk stands while day 2's morning holds a card.
    const bug = put(createLife({ event: "stomachBug", seed: 1 }), 1, 0, "band");
    expect(earlyHomeCardLine(bug, 1)).toBe(
      LATE_NIGHT.earlyRisk(eventDef("stomachBug").title, 50),
    );
    // The busy night's risk stands while day 2's evening holds a card.
    const busy = put(
      createLife({ event: "busyNight", seed: 1 }),
      1,
      1,
      "gameEarly",
    );
    expect(earlyHomeCardLine(busy, 1)).toBe(
      LATE_NIGHT.earlyRisk(eventDef("busyNight").title, 30),
    );
  });

  it("drops the event's risk once its rest slot is a rest", () => {
    const rested = createLife({ event: "stomachBug", seed: 1 });
    expect(earlyHomeCardLine(rested, 1)).toBe(LATE_NIGHT.earlyClear);
  });

  it("ignores the event's risk on a different day", () => {
    const busy = createLife({ event: "busyNight", seed: 1 });
    expect(earlyHomeCardLine(busy, 2)).toBe(LATE_NIGHT.earlyClear);
  });
});

describe("the event on the life screen", () => {
  it("names the event only for the slot it takes", () => {
    const dinner = createLife({ event: "familyDinner", seed: 1 });
    expect(blockedTitle(dinner, 0, 1)).toBe("Family dinner");
    expect(blockedTitle(dinner, 0, 0)).toBeNull();
    expect(blockedTitle(dinner, 1, 1)).toBeNull();
    expect(blockedTitle(createLife({ event: null, seed: 1 }), 0, 1)).toBeNull();
  });
});

describe("pickedActivityVersion", () => {
  const life = createLife({ event: null, seed: 1 });
  const none = new Map<never, never>();

  it("is the chosen version of an activity picked with no slot yet", () => {
    expect(
      pickedActivityVersion(life, { activity: "yard", slot: null }, none),
    ).toBe("yard");
  });

  it("is null with nothing picked, for rest, and once a slot is waiting", () => {
    expect(pickedActivityVersion(life, NO_PENDING, none)).toBeNull();
    expect(
      pickedActivityVersion(life, { activity: "rest", slot: null }, none),
    ).toBeNull();
    expect(
      pickedActivityVersion(
        life,
        { activity: "yard", slot: { day: 0, slot: 0 } },
        none,
      ),
    ).toBeNull();
  });

  it("is null for the doctor visit, which brings nothing in to preview", () => {
    expect(
      pickedActivityVersion(life, { activity: "doctor", slot: null }, none),
    ).toBeNull();
  });
});
