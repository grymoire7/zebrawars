import panel from "../ui/lifePanel.ts?raw";
import screen from "./lifeScreen.ts?raw";
import { describe, expect, it } from "vitest";
import { advanceDay, createLife, placeCard } from "../sim/life/calendar";
import { slipChanceFor, slipRoll } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import {
  friendlyProblem,
  lifeBeats,
  NO_PENDING,
  selectActivity,
  tapActivity,
  tapSlot,
  clearPending,
  particleCount,
  placementCheck,
  energyAdvice,
  weekPlayStops,
  stopBanner,
  earliestDoctorSlot,
  weekSummary,
  scoreLine,
  weekEndText,
  lifeStatusModel,
  earlyHomeCardLine,
  dayBeatLines,
  blockedTitle,
  eventBanner,
} from "./lifeModel";
import { medTone } from "./lifeOdds";

const put = (
  l: LifeState,
  d: number,
  s: number,
  c: Parameters<typeof placeCard>[3],
) => placeCard(l, d, s, c).state;

describe("particleCount", () => {
  it("scales with expected pathogens, so the smarter version brings fewer", () => {
    expect(particleCount(0.9)).toBeGreaterThan(particleCount(0.15));
    expect(particleCount(0)).toBe(0);
    expect(particleCount(0.001)).toBe(1);
    expect(particleCount(50)).toBeLessThanOrEqual(40);
  });
});

describe("friendlyProblem", () => {
  it("rewords sim problems and passes unknown ones through", () => {
    expect(friendlyProblem("not enough energy")).toMatch(/energy/);
    expect(friendlyProblem("lake is already on day 1")).toBe(
      "Already planned for day 2",
    );
    expect(friendlyProblem("odd")).toBe("odd");
  });
});

describe("placementCheck", () => {
  it("lets a planned card move, and blocks a sleepover on the last day", () => {
    let l = createLife({ event: null, seed: 1 });
    l = put(l, 0, 0, "band");
    expect(placementCheck(l, 1, 0, "band").ok).toBe(true);
    const bad = placementCheck(l, 2, 1, "sleepover");
    expect(bad.ok).toBe(false);
    expect(bad.reasons[0]).toMatch(/sleepover/i);
  });
});

describe("placementCheck for the trip", () => {
  const week2 = () => createLife({ event: null, seed: 1, week: 2 });
  it("explains the trip on days 1 and 2's evenings in its own words", () => {
    for (const d of [0, 1]) {
      const c = placementCheck(week2(), d, 1, "trip");
      expect(c.ok).toBe(false);
      expect(c.reasons).toEqual(["The trip leaves on the evening of day 3"]);
    }
  });
  it("leads with the day-3 reason on days 1 and 2's day slots", () => {
    for (const d of [0, 1]) {
      const c = placementCheck(week2(), d, 0, "trip");
      expect(c.ok).toBe(false);
      expect(c.reasons[0]).toBe("The trip leaves on the evening of day 3");
    }
  });
  it("says the trip leaves in the evening when day 3's day slot is tapped", () => {
    const c = placementCheck(week2(), 2, 0, "trip");
    expect(c.ok).toBe(false);
    expect(c.reasons).toEqual(["The trip leaves in the evening"]);
  });
  it("accepts day 3's evening", () => {
    expect(placementCheck(week2(), 2, 1, "trip").ok).toBe(true);
  });
  it("keeps game night's wording", () => {
    expect(friendlyProblem("game night is only in the evening")).toBe(
      "Game night is only in the evening",
    );
  });
});

describe("the Medication status cell", () => {
  const med = (l: LifeState) =>
    lifeStatusModel(l).cells.find((c) => c.id === "medication")!;

  it("is green and quiet with nothing at risk", () => {
    const c = med(createLife({ event: null, seed: 1 }));
    expect(c.value).toBe("3/3");
    expect(c.barTone).toBe("#5be3c6");
    expect(c.explain).not.toMatch(/late night|at home/);
  });

  it("gives a sleepover's chance of the pills left behind, and shades the bar by it", () => {
    const c = med(put(createLife({ event: null, seed: 1 }), 0, 1, "sleepover"));
    expect(c.explain).toContain(
      "Day 2: 30% the pills get left at home after the sleepover.",
    );
    expect(c.value).toBe("3/3");
    expect(c.barTone).toBe(medTone(0.7));
    // Both risks on one evening multiply: 0.7 * 0.5 = 0.35, nearly red.
    const both = put(
      put(createLife({ event: null, seed: 1 }), 0, 1, "sleepover"),
      1,
      1,
      "game",
    );
    expect(med(both).barTone).toBe(medTone(0.35));
  });

  it("does not promise home by 11 removes a late night an event also risks", () => {
    // Tie: the stomach bug (50%) and game night (50%) on day 2.
    let tie = createLife({ event: "stomachBug", seed: 1 });
    tie = put(put(tie, 1, 0, "band"), 1, 1, "game");
    expect(slipChanceFor(tie, 1)).toBe(0.5);
    const swapped = put(
      put(createLife({ event: "stomachBug", seed: 1 }), 1, 0, "band"),
      1,
      1,
      "gameEarly",
    );
    expect(slipChanceFor(swapped, 1)).toBe(0.5);
    expect(med(tie).explain).not.toContain("removes it");
    expect(med(tie).explain).toContain("leaves 50%");
    // Event lower: the busy night (30%) under game night (50%).
    const low = put(createLife({ event: "busyNight", seed: 1 }), 1, 1, "game");
    expect(med(low).explain).not.toContain("removes it");
    expect(med(low).explain).toContain("leaves 30%");
    expect(
      slipChanceFor(
        put(createLife({ event: "busyNight", seed: 1 }), 1, 1, "gameEarly"),
        1,
      ),
    ).toBe(0.3);
    // Control: no event, the note is unchanged.
    expect(
      med(put(createLife({ event: null, seed: 1 }), 1, 1, "game")).explain,
    ).toContain('"Game night, home by 11" removes it.');
  });

  it("gives a late night's chance, shades the bar by it, and never says the outcome", () => {
    const l = put(createLife({ event: null, seed: 1 }), 1, 1, "game");
    const c = med(l);
    expect(c.explain).toContain("Day 2: late night, 50% the pills slip.");
    expect(c.value).toBe("3/3");
    expect(c.barTone).toBe(medTone(0.5));
    expect(
      med(put(createLife({ event: null, seed: 1 }), 1, 1, "gameEarly")).barTone,
    ).toBe("#5be3c6");
  });
});

describe("the life screen", () => {
  it("offers the player no way to skip a dose", () => {
    expect(panel).not.toMatch(/onSetDose|setDose|skipMeds/);
    expect(screen).not.toMatch(/onSetDose/);
    // The only setDose call on the life screen is the debug panel's forced miss.
    const calls = screen.match(/setDose\(life/g) ?? [];
    expect(calls).toHaveLength(1);
    expect(screen.indexOf("setDose(life")).toBeGreaterThan(
      screen.indexOf("forceMiss"),
    );
  });
});

describe("lifeBeats and weekSummary", () => {
  it("narrates a day and sums the week", () => {
    let l = createLife({ event: null, seed: 3 });
    l = put(l, 0, 0, "lake");
    const step = advanceDay(l);
    const lines = lifeBeats(step.events);
    expect(lines.some((t) => t.includes("The lake with Jordan"))).toBe(true);
    expect(lines.some((t) => /chance/.test(t))).toBe(true);
    const s = weekSummary(step.state);
    expect(s.points).toBe(5);
    expect(s.dodged + s.landed.length).toBe(1);
  });
});

describe("lifeBeats for the life event", () => {
  it("says what the week's event is", () => {
    expect(lifeBeats([{ type: "WeekEvent", event: "examReview" }])).toEqual([
      "Exam review. Day 3 morning is taken up by exam review. Plan around it.",
    ]);
  });
  it("says a blocked slot is taken, not rested", () => {
    expect(
      lifeBeats([
        { type: "SlotBlocked", day: 2, slot: 0, event: "examReview" },
      ]),
    ).toEqual(["Exam review took that slot."]);
  });
  it("says why the pills slipped, without blame", () => {
    expect(
      lifeBeats([
        { type: "MedsSkipped", day: 1, cause: "slipped", because: "event" },
      ]),
    ).toEqual(["It was a hectic day, and the pills slipped."]);
    expect(
      lifeBeats([
        { type: "MedsSkipped", day: 2, cause: "slipped", because: "lateNight" },
      ]),
    ).toEqual(["Game night ran late; the evening pills slipped."]);
    expect(
      lifeBeats([{ type: "MedsSkipped", day: 2, cause: "slipped" }]),
    ).toEqual(["Game night ran late; the evening pills slipped."]);
  });
  it("capitalises a taken-slot problem", () => {
    expect(friendlyProblem("that slot is taken by Exam review")).toBe(
      "That slot is taken by Exam review",
    );
  });
});

describe("pending pick", () => {
  it("activity first, then a slot, places it", () => {
    const a = tapActivity(NO_PENDING, "dinner");
    expect(a.pending).toEqual({ activity: "dinner", slot: null });
    const b = tapSlot(a.pending, 1, 0, null);
    expect(b.effect).toEqual({
      type: "place",
      activity: "dinner",
      day: 1,
      slot: 0,
    });
    expect(b.pending).toEqual(NO_PENDING);
  });

  it("slot first highlights it, then an activity places it", () => {
    const a = tapSlot(NO_PENDING, 2, 1, null);
    expect(a.pending.slot).toEqual({ day: 2, slot: 1 });
    expect(a.effect).toBeNull();
    const b = tapActivity(a.pending, "dinner");
    expect(b.effect).toEqual({
      type: "place",
      activity: "dinner",
      day: 2,
      slot: 1,
    });
    expect(b.pending).toEqual(NO_PENDING);
  });

  it("tapping the chosen slot or activity again unselects", () => {
    const s = tapSlot(NO_PENDING, 0, 0, null).pending;
    expect(tapSlot(s, 0, 0, null).pending).toEqual(NO_PENDING);
    const a = tapActivity(NO_PENDING, "dinner").pending;
    expect(tapActivity(a, "dinner").pending).toEqual(NO_PENDING);
  });

  it("tapping a placed activity with nothing picked takes it off", () => {
    const r = tapSlot(NO_PENDING, 0, 1, "dinner");
    expect(r.effect).toEqual({ type: "remove", day: 0, slot: 1 });
  });

  it("an option change selects the activity and drops a waiting slot", () => {
    const waiting = tapSlot(NO_PENDING, 0, 0, null).pending;
    expect(selectActivity(waiting, "dinner")).toEqual({
      activity: "dinner",
      slot: null,
    });
  });

  it("rest clears an occupied slot and escape clears the pick", () => {
    const rest = tapActivity(NO_PENDING, "rest").pending;
    expect(tapSlot(rest, 1, 1, "dinner").effect).toEqual({
      type: "remove",
      day: 1,
      slot: 1,
    });
    expect(clearPending()).toEqual(NO_PENDING);
  });
});

describe("weekEndText", () => {
  it("makes a skirmish week warm and not quiet", () => {
    const t = weekEndText("skirmish", [], "100%");
    expect(t.due).toBe(true);
    expect(t.button).toBe("Start the skirmish");
    expect(t.line).toContain("always on patrol");
    expect(t.line).not.toMatch(/quiet|nothing landed|doctor/i);
  });
  it("offers lungs then skin for a skirmish, asking where to look", () => {
    const t = weekEndText("skirmish", [], "100%");
    expect(t.choices).toEqual([
      { id: "lung", label: "Lungs" },
      { id: "skin", label: "Skin" },
    ]);
    expect(t.line.trimEnd().endsWith("?")).toBe(true);
    expect(t.line).toMatch(/lungs/i);
    expect(t.line).toMatch(/skin/i);
  });
  it("has no choices for a full battle or no battle", () => {
    expect(weekEndText("full", ["exposure"], "80%").choices).toEqual([]);
    expect(weekEndText(null, [], "80%").choices).toEqual([]);
  });
  it("keeps the full battle lines by reason", () => {
    const t = weekEndText("full", ["exposure"], "80%");
    expect(t.button).toBe("Start the battle");
    expect(t.line).toContain("80%");
    expect(weekEndText("full", ["reservoir"], "80%").line).toContain("flaring");
    expect(weekEndText("full", ["doctor"], "80%").line).toContain("doctor");
  });
  it("is a friendly virus beat with Continue when there is no battle", () => {
    const t = weekEndText(null, [], "90%");
    expect(t.due).toBe(false);
    expect(t.button).toBe("Continue");
    expect(t.line).toContain("virus");
  });
});

describe("scoreLine", () => {
  it("signs the energy: a cost has a minus, a refund a plus", () => {
    expect(scoreLine(4, 2, 40)).toBe("+4 points, -2 energy, +40 score");
    expect(scoreLine(0, -1, 0)).toBe("+0 points, +1 energy, +0 score");
    expect(scoreLine(0, 0, 0)).toContain("0 energy");
  });
});

describe("lifeStatusModel", () => {
  const cellOf = (l: LifeState, id: string) =>
    lifeStatusModel(l).cells.find((c) => c.id === id)!;

  it("has Points, Energy, Medication, Exposure and Score in order", () => {
    expect(
      lifeStatusModel(createLife({ event: null, seed: 1 })).cells.map(
        (c) => c.label,
      ),
    ).toEqual(["Points", "Energy", "Medication", "Exposure", "Score"]);
  });

  it("reads points earned out of the target, with planned points in the sentence", () => {
    const fresh = createLife({ event: null, seed: 1 });
    const p = cellOf(fresh, "points");
    expect(p.value).toBe(`0/${fresh.goal.target}`);
    expect(p.state).toBe("building");
    expect(p.showState).toBe(false);
    const l = put(fresh, 0, 0, "yard");
    const planned = cellOf(l, "points");
    expect(planned.explain).toContain("with your plan");
    expect(planned.bar).toMatchObject({ kind: "fill", solid: 0 });
  });

  it("says goal met once the target is reached", () => {
    const l = createLife({ event: null, seed: 1 });
    const met = {
      ...l,
      goal: { points: l.goal.target, target: l.goal.target },
    };
    expect(cellOf(met, "points").state).toBe("goal met");
  });

  it("shows energy now and after the plan in words", () => {
    const fresh = createLife({ event: null, seed: 1 });
    const e = cellOf(fresh, "energy");
    expect(e.value).toBe(`${fresh.energy}/6`);
    expect(e.state).toBe("plenty");
    const spent = cellOf(put(fresh, 0, 0, "lake"), "energy");
    expect(spent.value).toMatch(/^\d\/6$/);
    expect(spent.explain).toContain("after your plan");
  });

  it("shows doses and charges for the planned medication level", () => {
    const m = cellOf(createLife({ event: null, seed: 1 }), "medication");
    expect(m.value).toBe("3/3");
    expect(m.state).toBe("full");
    expect(m.explain).toContain("antifungal");
  });

  it("shows planned Choices and the earlier total", () => {
    const l = createLife({ event: null, seed: 1 });
    expect(cellOf(l, "score").value).toBe("90");
    expect(cellOf(l, "score").state).toBe("planned");
    const later = lifeStatusModel(l, 315).cells.find((c) => c.id === "score")!;
    expect(later.explain).toContain("Earlier weeks: 315");
  });
});

describe("weekPlayStops", () => {
  /** What "Play the week" does: advanceDay until a stop, returning the days it played. */
  const playWeek = (start: LifeState) => {
    let life = start;
    const days: number[] = [];
    for (;;) {
      const day = life.day;
      const step = advanceDay(life);
      life = step.state;
      days.push(day);
      if (weekPlayStops(step.events)) break;
    }
    return { life, days };
  };

  it("plays a quiet week to the end in one go", () => {
    const { life, days } = playWeek(createLife({ event: null, seed: 1 }));
    if (life.symptoms.length === 0) expect(days).toEqual([0, 1, 2]);
    expect(life.day).toBeGreaterThanOrEqual(1);
  });

  it("does not stop for the sleepover's missed dose", () => {
    expect(
      weekPlayStops([{ type: "FrictionEvent", day: 1, card: "sleepover" }]),
    ).toBe(false);
  });

  it("does not stop on a plain day", () => {
    expect(weekPlayStops([{ type: "DayStarted", day: 1 }])).toBe(false);
  });
});

describe("stopBanner", () => {
  const sym = (kind: "lowFever" | "soreSpot" | "tired", day: number) => ({
    type: "SymptomAppeared" as const,
    symptom: { kind, day },
  });

  it("names the day and the symptom, and offers the doctor without pushing", () => {
    const b = stopBanner([sym("lowFever", 1)], true);
    expect(b?.kind).toBe("symptom");
    expect(b?.day).toBe(2);
    expect(b?.symptoms).toEqual(["a low fever"]);
    expect(b?.text).toBe(
      "A low fever showed up on Day 2. You can book the doctor now, or play on for now.",
    );
    expect(b?.text).not.toMatch(
      /should|recommend|urgent|better|must|careful|worry/i,
    );
  });

  it("names several symptoms in one banner", () => {
    const b = stopBanner([sym("lowFever", 1), sym("soreSpot", 1)], true);
    expect(b?.text).toContain(
      "A low fever and a sore spot showed up on Day 2.",
    );
  });

  it("leaves the offer out when the doctor is already booked", () => {
    expect(stopBanner([sym("tired", 2)], false)?.text).toBe(
      "Tiredness showed up on Day 3.",
    );
  });

  it("is null when nothing but the end of the week stopped it", () => {
    expect(
      stopBanner(
        [{ type: "WeekEnded", battleDue: false, battleKind: null }],
        true,
      ),
    ).toBeNull();
    expect(stopBanner([], true)).toBeNull();
  });
});

describe("earliestDoctorSlot", () => {
  it("is the first empty slot from today once the doctor is in hand", () => {
    const l = {
      ...createLife({ event: null, seed: 1 }),
      hand: [...createLife({ event: null, seed: 1 }).hand, "doctor" as const],
    };
    const filled = put(l, 0, 0, "band");
    expect(earliestDoctorSlot(filled)).toEqual({ day: 0, slot: 1 });
  });
});

describe("game night in the UI model", () => {
  it("tells the slip without blame, and shows the missed chip afterwards", () => {
    expect(
      lifeBeats([{ type: "MedsSkipped", day: 1, cause: "slipped" }]),
    ).toEqual(["Game night ran late; the evening pills slipped."]);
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
    expect(c.reasons[0]).toBe("Game night is only in the evening");
  });
});

describe("energy hint", () => {
  const fill = (...xs: [number, number, Parameters<typeof placeCard>[3]][]) =>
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
      "Not enough energy. Drop Band practice (2 points) to fit The lake with Jordan, or rest a slot first.",
    );
  });

  it("offers a slot where it fits when a later one works", () => {
    const l = fill([0, 0, "yard"], [0, 1, "sleepover"]);
    expect(energyAdvice(l, 1, 0, "lake")).toBe(
      "Not enough energy. It fits in the evening on Day 2.",
    );
  });

  it("falls back to a plain line when nothing single helps", () => {
    const l = createLife({ event: null, seed: 1, energy: 0 });
    expect(energyAdvice(l, 0, 0, "lake")).toMatch(/^Not enough energy\./);
  });

  it("with the full hand, the plan really does not fit and each refusal says what to drop", () => {
    let l = createLife({ event: null, seed: 1 });
    const order: [number, number, Parameters<typeof placeCard>[3]][] = [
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
    for (const r of refused) expect(r).toMatch(/Not enough energy\. .*\./);
  });
});

describe("earlyHomeCardLine", () => {
  it("says the pills stay on routine when no event risks that day", () => {
    const none = createLife({ event: null, seed: 1 });
    expect(earlyHomeCardLine(none, 1)).toBe(
      "No late night, the pills stay on routine",
    );
    // An event on another day, or with no pill risk, changes nothing.
    const dinner = createLife({ event: "familyDinner", seed: 1 });
    expect(earlyHomeCardLine(dinner, 1)).toBe(
      "No late night, the pills stay on routine",
    );
  });

  it("names the event whose risk remains on its day", () => {
    // The bug's risk stands while day 2's morning holds a card.
    const bug = put(createLife({ event: "stomachBug", seed: 1 }), 1, 0, "band");
    expect(earlyHomeCardLine(bug, 1)).toBe(
      "No late night, but Stomach bug still leaves 50% the pills slip",
    );
    // The busy night's risk stands while day 2's evening holds a card.
    const busy = put(
      createLife({ event: "busyNight", seed: 1 }),
      1,
      1,
      "gameEarly",
    );
    expect(earlyHomeCardLine(busy, 1)).toBe(
      "No late night, but Busy night at home still leaves 30% the pills slip",
    );
  });

  it("drops the event's risk once its rest slot is a rest", () => {
    const rested = createLife({ event: "stomachBug", seed: 1 });
    expect(earlyHomeCardLine(rested, 1)).toBe(
      "No late night, the pills stay on routine",
    );
  });

  it("ignores the event's risk on a different day", () => {
    const busy = createLife({ event: "busyNight", seed: 1 });
    expect(earlyHomeCardLine(busy, 2)).toBe(
      "No late night, the pills stay on routine",
    );
  });
});

describe("the event's own wording in the day's beats", () => {
  const slipped = {
    type: "MedsSkipped",
    day: 1,
    cause: "slipped",
    because: "event",
  } as const;

  it("names the stomach bug when it slips the pills, and keeps the busy night's line", () => {
    const bug = lifeBeats([slipped], "stomachBug");
    expect(bug).toHaveLength(1);
    expect(bug[0]).toContain("stomach bug");
    expect(bug[0]).not.toContain("hectic");
    expect(lifeBeats([slipped], "busyNight")).toEqual([
      "It was a hectic day, and the pills slipped.",
    ]);
    expect(lifeBeats([slipped])).toEqual([
      "It was a hectic day, and the pills slipped.",
    ]);
  });

  it("says the day starts with less energy, only for the day-start drop", () => {
    const start = lifeBeats(
      [
        { type: "DayStarted", day: 1 },
        { type: "EnergyChanged", from: 3, to: 2 },
      ],
      "stomachBug",
    );
    expect(start).toHaveLength(1);
    expect(start[0]).toContain("Stomach bug");
    expect(start[0]).toContain("1 less energy");
    // A card's cost is an EnergyChanged too, but not the day's start.
    expect(
      lifeBeats(
        [
          { type: "DayStarted", day: 1 },
          { type: "Rested", day: 1, slot: 0 },
          { type: "EnergyChanged", from: 3, to: 2 },
        ],
        "stomachBug",
      ).filter((l) => l.includes("less energy")),
    ).toEqual([]);
  });

  it("names day 2 for the drop, though day 1's step is what ends with it", () => {
    // advanceDay for day 1 ends by starting day 2, so the screen files its lines under "Day 1".
    const life = createLife({ event: "stomachBug", seed: 1 });
    const lines = dayBeatLines(life, advanceDay(life).events);
    const drop = lines.filter((l) => l.includes("less energy"));
    expect(drop).toHaveLength(1);
    expect(drop[0]).toContain("day 2");
    expect(drop[0]).not.toContain("day 1");
  });

  it("is what the screen shows: dayBeatLines reads the week's event from the state", () => {
    const life = createLife({ event: "stomachBug", seed: 1 });
    expect(dayBeatLines(life, [slipped])[0]).toContain("stomach bug");
    const busy = createLife({ event: "busyNight", seed: 1 });
    expect(dayBeatLines(busy, [slipped])[0]).toContain("hectic");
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

  it("shows the week's event as a title and text, or nothing", () => {
    expect(eventBanner(createLife({ event: "stomachBug", seed: 1 }))).toEqual({
      title: "Stomach bug",
      text: expect.stringContaining("1 less energy"),
    });
    expect(eventBanner(createLife({ event: null, seed: 1 }))).toBeNull();
  });
});
