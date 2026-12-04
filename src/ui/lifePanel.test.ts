import { describe, expect, it } from "vitest";
import { slotAriaLabel, type LifeSlotModel } from "./lifePanel";

const slot = (over: Partial<LifeSlotModel> = {}): LifeSlotModel => ({
  day: 1,
  slot: 1,
  name: "Evening",
  activity: null,
  played: false,
  today: false,
  pending: false,
  blocked: null,
  target: null,
  ...over,
});

describe("slotAriaLabel", () => {
  it("says an empty slot is a rest", () => {
    expect(slotAriaLabel(slot(), "Day 2 evening")).toBe("Day 2 evening: rest");
  });

  it("says which event took a blocked slot", () => {
    expect(
      slotAriaLabel(slot({ blocked: "Family dinner" }), "Day 2 evening"),
    ).toBe("Day 2 evening: taken by Family dinner");
  });

  it("names an activity and offers to remove it until it is played", () => {
    const activity = { version: "a", label: "Game night", points: 2 };
    expect(slotAriaLabel(slot({ activity }), "Day 2 evening")).toBe(
      "Day 2 evening: Game night, tap to remove",
    );
    expect(
      slotAriaLabel(slot({ activity, played: true }), "Day 2 evening"),
    ).toBe("Day 2 evening: Game night, played");
  });

  it("adds why an activity cannot go here", () => {
    expect(
      slotAriaLabel(
        slot({ target: { ok: false, reason: "Not enough energy for this" } }),
        "Day 2 evening",
      ),
    ).toBe("Day 2 evening: rest, Not enough energy for this");
  });
});
