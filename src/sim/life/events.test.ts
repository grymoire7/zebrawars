import { describe, expect, it } from "vitest";
import { createLife, weekStartEvents } from "./calendar";
import { EVENT_IDS, eventDef, eventFor } from "./events";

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
  it("acts on energy and pills only from day 2 on", () => {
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
});
