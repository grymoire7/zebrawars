import panel from "../ui/lifePanel.ts?raw";
import screen from "./lifeScreen.ts?raw";
import { describe, expect, it } from "vitest";
import { createLife, placeCard } from "../sim/life/calendar";
import { slipChanceFor } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import { particleCount, lifeStatusModel } from "./lifeModel";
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
