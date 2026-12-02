import { describe, expect, it } from "vitest";
import { advanceDay, createLife, placeCard } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import {
  lifeBeats,
  weekPlayStops,
  stopBanner,
  weekSummary,
  scoreLine,
  weekEndText,
  dayBeatLines,
  eventBanner,
} from "./lifeWeek";
import { friendlyProblem } from "./lifePlan";

const put = (
  l: LifeState,
  d: number,
  s: number,
  c: Parameters<typeof placeCard>[3],
) => placeCard(l, d, s, c).state;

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
  it("shows the week's event as a title and text, or nothing", () => {
    expect(eventBanner(createLife({ event: "stomachBug", seed: 1 }))).toEqual({
      title: "Stomach bug",
      text: expect.stringContaining("1 less energy"),
    });
    expect(eventBanner(createLife({ event: null, seed: 1 }))).toBeNull();
  });
});
