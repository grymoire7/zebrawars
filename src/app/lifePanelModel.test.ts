import { describe, expect, it } from "vitest";
import { advanceDay, createLife, placeActivity } from "../sim/life/calendar";
import { activityDef } from "../sim/life/activities";
import { viralFeverDay } from "../sim/life/body";
import type { LifeState } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { lifePanelModel, type LifePanelInput } from "./lifePanelModel";
import { DOCTOR_NUDGE } from "./campaignModel";
import { placementCheck, NO_PENDING } from "./lifePlan";
import { START_SKIRMISH_LABEL, type StopBanner } from "./lifeWeek";

const put = (
  l: LifeState,
  d: number,
  s: number,
  c: Parameters<typeof placeActivity>[3],
) => placeActivity(l, d, s, c).state;

const fresh = () => createLife({ event: null, seed: 3 });

const input = (over: Partial<LifePanelInput> = {}): LifePanelInput => ({
  life: fresh(),
  pending: NO_PENDING,
  message: "",
  banner: null,
  bookNote: "",
  beats: [],
  chosen: new Map(),
  standalone: false,
  skirmishPick: "lung",
  ...over,
});

const finish = (l: LifeState): LifeState => {
  while (l.day < PARAMS.life.days) l = advanceDay(l).state;
  return l;
};

const played = (): LifeState => finish(fresh());

/** A week whose viral fever shows on day 0, so the doctor visit is on offer from the start. */
const feverWeek = (): LifeState => {
  let seed = 1;
  while (viralFeverDay(seed, 1) !== 0) seed++;
  return createLife({ event: null, seed, week: 1, energy: 3 });
};

/** The same week with the doctor seen on day 0 (a viral finding). */
const seenDoctor = (): LifeState =>
  advanceDay(placeActivity(feverWeek(), 0, 0, "doctor").state).state;

const symptomBanner: StopBanner = {
  kind: "symptom",
  day: 1,
  symptoms: ["a low fever"],
  text: "A low fever showed up on Day 1.",
};

describe("lifePanelModel slot targets", () => {
  it("marks each unplayed slot with the placement check when an activity is picked", () => {
    let life = fresh();
    life = advanceDay(life).state;
    const base = life.offered[0];
    const m = lifePanelModel(
      input({ life, pending: { activity: base, slot: null } }),
    );
    for (const row of m.grid) {
      for (const s of row) {
        if (s.played) {
          expect(s.target).toBeNull();
        } else {
          const c = placementCheck(life, s.day, s.slot, base);
          expect(s.target).toEqual({ ok: c.ok, reason: c.reasons[0] ?? "" });
        }
      }
    }
    expect(m.grid[0][0].played).toBe(true);
    expect(m.grid[1][0].target).not.toBeNull();
  });

  it("has no targets with nothing picked or with rest picked", () => {
    const none = lifePanelModel(input());
    expect(none.grid.flat().every((s) => s.target === null)).toBe(true);
    const rest = lifePanelModel(
      input({ pending: { activity: "rest", slot: null } }),
    );
    expect(rest.grid.flat().every((s) => s.target === null)).toBe(true);
  });

  it("marks the pending slot", () => {
    const m = lifePanelModel(
      input({ pending: { activity: null, slot: { day: 2, slot: 1 } } }),
    );
    const marked = m.grid.flat().filter((s) => s.pending);
    expect(marked.map((s) => [s.day, s.slot])).toEqual([[2, 1]]);
  });
});

describe("lifePanelModel summary", () => {
  it("is null mid-week", () => {
    const m = lifePanelModel(input());
    expect(m.over).toBe(false);
    expect(m.summary).toBeNull();
    expect(m.title).toBe("Week 1");
    expect(m.day).toBe(0);
  });

  it("fills exposed, dodged, goal text and the battle line when the week is over", () => {
    let life = put(fresh(), 0, 0, "lake");
    for (let i = 0; i < PARAMS.life.days; i++) life = advanceDay(life).state;
    const m = lifePanelModel(input({ life }));
    expect(m.over).toBe(true);
    expect(m.title).toBe("Week 1 is done");
    expect(m.day).toBeNull();
    const s = m.summary!;
    expect(s.exposed.length + s.dodged).toBeGreaterThanOrEqual(1);
    expect(s.goalText).toBe(
      `${life.goal.points} of ${life.goal.target} living points.`,
    );
    expect(typeof s.battle.line).toBe("string");
    expect(s.battle.line.length).toBeGreaterThan(0);
  });
});

describe("lifePanelModel skirmish", () => {
  it("is null when standalone", () => {
    const m = lifePanelModel(input({ life: played(), standalone: true }));
    expect(m.skirmish).toBeNull();
    expect(m.canAgain).toBe(true);
  });

  it("carries the choices and the pick otherwise, when a skirmish is due", () => {
    const m = lifePanelModel(input({ life: played(), skirmishPick: "skin" }));
    // An empty week brings only the everyday skirmish.
    expect(m.skirmish).toEqual({
      choices: [
        { id: "lung", label: "Lungs" },
        { id: "skin", label: "Skin" },
      ],
      pick: "skin",
    });
    expect(m.canAgain).toBe(false);
  });
});

describe("lifePanelModel hint", () => {
  it("says a slot is chosen when a slot is pending", () => {
    const m = lifePanelModel(
      input({ pending: { activity: null, slot: { day: 1, slot: 0 } } }),
    );
    expect(m.hint).toBe("Day 2 daytime is chosen. Now pick an activity.");
  });

  it("names the picked activity", () => {
    const life = fresh();
    const base = life.offered[0];
    const m = lifePanelModel(
      input({ life, pending: { activity: base, slot: null } }),
    );
    expect(m.hint).toMatch(
      new RegExp(`^Now tap a time slot for ${activityDef(base).label}\\.`),
    );
    expect(m.offered.find((h) => h.base === base)!.selected).toBe(true);
  });

  it("asks for a slot when rest is picked", () => {
    const m = lifePanelModel(
      input({ pending: { activity: "rest", slot: null } }),
    );
    expect(m.hint).toBe("Now tap a time slot to clear it for a rest.");
    expect(m.offered.at(-1)).toMatchObject({ base: "rest", selected: true });
  });

  it("always ends the offered list with an unselected rest tile", () => {
    const m = lifePanelModel(input());
    expect(m.offered.at(-1)).toMatchObject({
      base: "rest",
      facts: "+1 energy, no exposure",
      selected: false,
    });
  });

  it("is empty with nothing picked", () => {
    expect(lifePanelModel(input()).hint).toBe("");
  });

  it("shows a message over the pick hint", () => {
    const m = lifePanelModel(
      input({
        message: "not enough energy",
        pending: { activity: "rest", slot: null },
      }),
    );
    expect(m.hint).toBe("Can't do that: not enough energy");
  });
});

describe("lifePanelModel labels", () => {
  it("labels play at day 0 and later", () => {
    const a = lifePanelModel(input());
    expect(a.playLabel).toBe("Play the week");
    expect(a.playDayLabel).toBe("Play day 1 only");
    const life = advanceDay(fresh()).state;
    const b = lifePanelModel(input({ life }));
    expect(b.playLabel).toBe("Play the rest of the week");
    expect(b.playDayLabel).toBe("Play day 2 only");
  });

  it("has no one-day label on the last day", () => {
    let life = fresh();
    for (let i = 0; i < PARAMS.life.days - 1; i++)
      life = advanceDay(life).state;
    expect(lifePanelModel(input({ life })).playDayLabel).toBeNull();
  });

  it("names the battle button standalone when a battle is due", () => {
    // Every week ends in at least a skirmish, so a battle is due and the button is named.
    const m = lifePanelModel(input({ standalone: true }));
    expect(m.endLabel).toBe(START_SKIRMISH_LABEL);
  });

  it("still names the button standalone after a viral doctor visit", () => {
    // A viral visit once skipped the battle and left the button empty; since 31a647c it still brings a skirmish.
    const life = finish(seenDoctor());
    expect(life.doctor?.finding).toBe("viral");
    const m = lifePanelModel(input({ life, standalone: true }));
    expect(m.endLabel).toBe(START_SKIRMISH_LABEL);
  });
});

describe("lifePanelModel doctor nudge", () => {
  it("nudges toward the doctor when the visit is on offer and no banner offers it", () => {
    const life = feverWeek();
    expect(life.offered).toContain("doctor");
    expect(lifePanelModel(input({ life })).feel.nudge).toBe(DOCTOR_NUDGE);
  });

  it("stays quiet when the doctor is not on offer", () => {
    const life = fresh();
    expect(life.offered).not.toContain("doctor");
    expect(lifePanelModel(input({ life })).feel.nudge).toBeNull();
  });

  it("stays quiet once the doctor has been seen", () => {
    expect(lifePanelModel(input({ life: seenDoctor() })).feel.nudge).toBeNull();
  });

  it("stays quiet when the week is over", () => {
    const life = finish(feverWeek());
    expect(life.offered).toContain("doctor");
    expect(life.doctor).toBeNull();
    expect(lifePanelModel(input({ life })).feel.nudge).toBeNull();
  });

  it("gives way to a symptom banner that can book the visit", () => {
    const m = lifePanelModel(
      input({ life: feverWeek(), banner: symptomBanner }),
    );
    expect(m.banner?.canBook).toBe(true);
    expect(m.feel.nudge).toBeNull();
  });
});

describe("lifePanelModel banner", () => {
  it("is null without a banner", () => {
    expect(lifePanelModel(input({ life: feverWeek() })).banner).toBeNull();
  });

  it("carries the text and the book note, and can book the doctor", () => {
    const m = lifePanelModel(
      input({
        life: feverWeek(),
        banner: symptomBanner,
        bookNote: "a note",
      }),
    );
    expect(m.banner).toEqual({
      text: symptomBanner.text,
      canBook: true,
      note: "a note",
    });
  });

  it("cannot book when the doctor is not on offer", () => {
    const m = lifePanelModel(input({ banner: symptomBanner }));
    expect(m.banner?.canBook).toBe(false);
  });

  it("cannot book once the doctor is planned, and the nudge comes back", () => {
    const life = placeActivity(feverWeek(), 1, 0, "doctor").state;
    const m = lifePanelModel(input({ life, banner: symptomBanner }));
    expect(m.banner?.canBook).toBe(false);
    expect(m.feel.nudge).toBe(DOCTOR_NUDGE);
  });

  it("cannot book once the doctor has been seen", () => {
    const m = lifePanelModel(
      input({ life: seenDoctor(), banner: symptomBanner }),
    );
    expect(m.banner?.canBook).toBe(false);
  });

  it("is null when the week is over", () => {
    const life = finish(feverWeek());
    expect(
      lifePanelModel(input({ life, banner: symptomBanner })).banner,
    ).toBeNull();
  });
});
