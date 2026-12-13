import panel from "../ui/lifePanel.ts?raw";
import screen from "./lifeScreen.ts?raw";
import { describe, expect, it } from "vitest";
import { createLife, placeActivity } from "../sim/life/calendar";
import { slipChanceFor } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import { activityDef } from "../sim/life/activities";
import { eventDef } from "../sim/life/events";
import { homeBy11Effect, LATE_NIGHT, SLOT_NAMES } from "./lifePlan";
import { lifeStatusModel, STATUS_COPY as COPY } from "./lifeStatus";
import { exposurePreview } from "../sim/life/preview";
import { chargesText, MED_LABEL, MED_STATE, medTone } from "./lifeOdds";
import { CHOICES_SCORE_LABEL } from "./scoreLabels";

const put = (
  l: LifeState,
  d: number,
  s: number,
  c: Parameters<typeof placeActivity>[3],
) => placeActivity(l, d, s, c).state;

describe("the Medication status cell", () => {
  const med = (l: LifeState) =>
    lifeStatusModel(l).cells.find((c) => c.id === "medication")!;

  it("is green and quiet with nothing at risk", () => {
    const c = med(createLife({ event: null, seed: 1 }));
    expect(c.value).toBe("3/3");
    expect(c.barTone).toBe("#5be3c6");
    expect(c.explain).not.toMatch(/late night|at home/);
  });

  it("gives a sleepover's chance of the meds left behind, and shades the bar by it", () => {
    const c = med(put(createLife({ event: null, seed: 1 }), 0, 1, "sleepover"));
    expect(c.explain).toContain(COPY.medication.sleepoverNote(2, 30));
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
    const early = activityDef("gameEarly").label;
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
    expect(med(tie).explain).not.toContain(LATE_NIGHT.swapClear(early));
    expect(med(tie).explain).toContain(
      LATE_NIGHT.swapRisk(
        early,
        50,
        eventDef("stomachBug").title,
        SLOT_NAMES.daytime.toLowerCase(),
      ),
    );
    // Event lower: the busy night (30%) under game night (50%).
    const low = put(createLife({ event: "busyNight", seed: 1 }), 1, 1, "game");
    expect(med(low).explain).not.toContain(LATE_NIGHT.swapClear(early));
    expect(med(low).explain).toContain(
      LATE_NIGHT.swapRisk(
        early,
        30,
        eventDef("busyNight").title,
        SLOT_NAMES.evening.toLowerCase(),
      ),
    );
    expect(
      slipChanceFor(
        put(createLife({ event: "busyNight", seed: 1 }), 1, 1, "gameEarly"),
        1,
      ),
    ).toBe(0.3);
    // Control: no event, the note is unchanged.
    expect(
      med(put(createLife({ event: null, seed: 1 }), 1, 1, "game")).explain,
    ).toContain(LATE_NIGHT.swapClear(activityDef("gameEarly").label));
  });

  it("gives a late night's chance, shades the bar by it, and never says the outcome", () => {
    const l = put(createLife({ event: null, seed: 1 }), 1, 1, "game");
    const c = med(l);
    expect(c.explain).toContain(
      COPY.medication.lateNightNote(2, 50, homeBy11Effect(l, 1)),
    );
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

describe("lifeStatusModel", () => {
  const cellOf = (l: LifeState, id: string) =>
    lifeStatusModel(l).cells.find((c) => c.id === id)!;

  it("has Living points, Energy, Medication, Exposure and Score in order", () => {
    expect(
      lifeStatusModel(createLife({ event: null, seed: 1 })).cells.map(
        (c) => c.label,
      ),
    ).toEqual([
      COPY.livingPoints.label,
      COPY.energy.label,
      MED_LABEL.label,
      COPY.exposure.label,
      CHOICES_SCORE_LABEL,
    ]);
  });

  it("reads points earned out of the target, with planned points in the sentence", () => {
    const fresh = createLife({ event: null, seed: 1 });
    const p = cellOf(fresh, "livingPoints");
    expect(p.value).toBe(`0/${fresh.goal.target}`);
    expect(p.state).toBe(COPY.livingPoints.building);
    expect(p.explain).toBe(COPY.livingPoints.explain(0));
    expect(p.showState).toBe(false);
    const l = put(fresh, 0, 0, "yard");
    const planned = cellOf(l, "livingPoints");
    expect(planned.explain).toBe(
      COPY.livingPoints.explain(0, activityDef("yard").points),
    );
    expect(planned.bar).toMatchObject({ kind: "fill", solid: 0 });
  });

  it("says goal met once the target is reached", () => {
    const l = createLife({ event: null, seed: 1 });
    const met = {
      ...l,
      goal: { points: l.goal.target, target: l.goal.target },
    };
    expect(cellOf(met, "livingPoints").state).toBe(COPY.livingPoints.goalMet);
  });

  it("shows energy now and after the plan in words", () => {
    const fresh = createLife({ event: null, seed: 1 });
    const e = cellOf(fresh, "energy");
    expect(e.value).toBe(`${fresh.energy}/6`);
    expect(e.state).toBe(COPY.energy.plenty);
    const spent = cellOf(put(fresh, 0, 0, "lake"), "energy");
    expect(spent.value).toMatch(/^\d\/6$/);
    // The plan adds the now-and-after sentence to the base one.
    expect(spent.explain.startsWith(COPY.energy.explain)).toBe(true);
    expect(spent.explain).not.toBe(COPY.energy.explain);
  });

  it("shows doses and charges for the planned medication level", () => {
    const fresh = createLife({ event: null, seed: 1 });
    const m = cellOf(fresh, "medication");
    expect(m.value).toBe("3/3");
    expect(m.state).toBe(MED_STATE.full);
    expect(m.explain).toBe(
      COPY.medication.explain(
        3,
        3,
        chargesText(exposurePreview(fresh).charges),
      ),
    );
  });

  it("shows planned Choices and the earlier total", () => {
    const l = createLife({ event: null, seed: 1 });
    expect(cellOf(l, "score").value).toBe("90");
    expect(cellOf(l, "score").state).toBe(COPY.score.planned);
    const later = lifeStatusModel(l, 315).cells.find((c) => c.id === "score")!;
    expect(later.explain).toBe(COPY.score.explain + COPY.score.earlier(315));
  });
});
