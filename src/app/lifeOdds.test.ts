import { describe, expect, it } from "vitest";
import { advanceDay, createLife, placeActivity } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import {
  oddsText,
  weekOdds,
  weekOddsWith,
  exposureShift,
  luckLine,
  stillHardLine,
  chargesText,
  medStateWord,
  medTone,
  particleCount,
  LEFTOVER_TURNED_ACTIVE_LINE,
} from "./lifeOdds";
import { lifeStatusModel } from "./lifeStatus";

const put = (
  l: LifeState,
  d: number,
  s: number,
  c: Parameters<typeof placeActivity>[3],
) => placeActivity(l, d, s, c).state;

describe("oddsText", () => {
  it("states the chance in words", () => {
    expect(oddsText(0.45, ["aspergillus"])).toBe(
      "45% chance of exposure to Aspergillus",
    );
    expect(oddsText(0.15, ["strep", "strep", "staph"])).toBe(
      "15% chance of exposure to Streptococcus and Staphylococcus",
    );
  });
});

describe("medTone", () => {
  it("fades green to yellow to orange to red at the chance steps", () => {
    expect(medTone(1)).toBe("#5be3c6");
    expect(medTone(0.75)).toBe("#ffd23f");
    expect(medTone(0.5)).toBe("#ff9a3c");
    expect(medTone(0.3)).toBe("#ff6a5a");
    expect(medTone(0)).toBe("#ff6a5a");
    expect(medTone(0.9)).not.toBe(medTone(1));
  });
});

describe("weekOdds", () => {
  const fresh = () => createLife({ event: null, seed: 1 });
  const roll = (chance: number, exposed = false) => ({
    day: 0,
    slot: 0,
    activity: "yard" as const,
    kind: "aspergillus" as const,
    chance,
    roll: exposed ? 0 : 0.99,
    exposed,
  });
  const withRolls = (l: LifeState, ...chances: number[]): LifeState => ({
    ...l,
    day: 1,
    rolls: chances.map((c) => roll(c)),
  });

  it("is 0% none for an empty plan", () => {
    const o = weekOdds(fresh());
    expect(o).toMatchObject({ value: "0%", state: "none", leftover: false });
    expect(o.chance).toBe(0);
  });

  it("reads one card as its own chance", () => {
    const o = weekOdds(put(fresh(), 0, 0, "yard"));
    expect(o.value).toBe("45%");
    expect(o.state).toBe("some");
  });

  it("combines several activities as 1 - product of the misses", () => {
    let l = put(fresh(), 0, 0, "yard");
    l = put(l, 1, 0, "lake");
    expect(weekOdds(l).chance).toBeCloseTo(1 - 0.55 * 0.55, 10);
    expect(weekOdds(l).value).toBe("70%");
    expect(weekOdds(l).state).toBe("likely");
  });

  it("rounds to 5 and says under 5% for a small non-zero chance", () => {
    expect(weekOdds(withRolls(fresh(), 0.32)).value).toBe("30%");
    expect(weekOdds(withRolls(fresh(), 0.33)).value).toBe("35%");
    expect(weekOdds(withRolls(fresh(), 0.024)).value).toBe("under 5%");
    expect(weekOdds(withRolls(fresh(), 0.025)).value).toBe("5%");
    expect(weekOdds(withRolls(fresh(), 0.999)).value).toBe("100%");
  });

  it("moves words at 20 and 50 of the rounded value", () => {
    // Past day 0 the state reports the week, so check the word with day 0 and a seeded roll.
    expect(weekOdds(withRolls(fresh(), 0.19)).value).toBe("20%");
    const day0 = (c: number) => weekOdds({ ...withRolls(fresh(), c), day: 0 });
    expect(day0(0.17).state).toBe("low");
    expect(day0(0.18).state).toBe("some");
    expect(day0(0.19).state).toBe("some");
    expect(day0(0.2).state).toBe("some");
    expect(day0(0.47).state).toBe("some");
    expect(day0(0.48).state).toBe("likely");
    expect(day0(0.49).state).toBe("likely");
    expect(day0(0.5).state).toBe("likely");
    expect(day0(0.01).state).toBe("low");
  });

  it("counts played rolls and pending activities together", () => {
    let l = put(fresh(), 0, 0, "yard");
    l = put(l, 2, 0, "lake");
    const before = weekOdds(l).chance;
    const played = advanceDay(l).state;
    expect(played.rolls.length).toBe(1);
    expect(weekOdds(played).chance).toBeCloseTo(before, 10);
  });

  it("tags a carried reservoir without changing the percentage", () => {
    const base = put(fresh(), 0, 0, "yard");
    const carried = {
      ...base,
      reservoirs: [
        {
          kind: "aspergillus" as const,
          size: 2,
          hidden: true,
          symptomDay: 3,
          active: false,
          grown: false,
        },
      ],
    };
    const o = weekOdds(carried);
    expect(o.leftover).toBe(true);
    expect(o.value).toBe(weekOdds(base).value);
    expect(o.value).not.toContain("leftover");
    expect(cellOfModel(carried).value).toBe("45% + leftover");
    expect(cellOfModel(carried).explain).toContain("left over");
    expect(cellOfModel(base).explain).not.toContain("left over");
  });

  it("is never moved by the doctor visit", () => {
    const base = put(fresh(), 0, 0, "yard");
    const doc = put(
      { ...base, offered: [...base.offered, "doctor"] },
      1,
      0,
      "doctor",
    );
    expect(weekOdds(doc).chance).toBe(weekOdds(base).chance);
  });

  it("keeps the plan odds and reports what happened during and after the week", () => {
    let l = put(put(fresh(), 0, 0, "yard"), 1, 0, "lake");
    const planned = weekOdds(l).value;
    l = advanceDay(l).state;
    expect(weekOdds(l).value).toBe(planned);
    expect(["so far clear", "exposed"]).toContain(weekOdds(l).state);
    while (l.day < 3) l = advanceDay(l).state;
    const end = weekOdds(l);
    expect(end.value).toBe(planned);
    expect(end.state).toBe(l.exposures.length ? "exposed" : "stayed away");
    const clear = weekOdds({ ...withRolls(fresh(), 0.4), day: 2 });
    expect(clear.state).toBe("so far clear");
    expect(weekOdds({ ...withRolls(fresh(), 0.4), day: 3 }).state).toBe(
      "stayed away",
    );
    const came = {
      ...withRolls(fresh(), 0.4),
      exposures: [
        {
          day: 0,
          slot: 0,
          activity: "yard" as const,
          kind: "aspergillus" as const,
          size: 1,
        },
      ],
    };
    expect(weekOdds(came).state).toBe("exposed");
    expect(weekOdds({ ...came, day: 3 }).state).toBe("exposed");
  });
});

describe("weekOddsWith and exposureShift", () => {
  const fresh = () => createLife({ event: null, seed: 1 });

  it("rises when a risky card is added", () => {
    const l = put(fresh(), 0, 0, "yard");
    const s = exposureShift(l, "lake");
    expect(s.before.value).toBe("45%");
    expect(s.after.chance).toBeGreaterThan(s.before.chance);
    expect(s.after.value).toBe("70%");
    expect(s.text).toBe("Exposure 45% to 70%.");
  });

  it("is the same as placing the card (reuses weekOdds)", () => {
    const l = put(fresh(), 0, 0, "yard");
    expect(weekOddsWith(l, "lake")).toEqual(weekOdds(put(l, 1, 0, "lake")));
  });

  it("stays when a safe card adds under rounding", () => {
    let l = put(fresh(), 0, 0, "yard");
    l = put(l, 1, 0, "lake");
    const s = exposureShift(l, "band");
    expect(s.after.chance).toBeGreaterThan(s.before.chance);
    expect(s.before.value).toBe("70%");
    expect(s.text).toBe("Exposure stays at 70%.");
  });

  it("goes from an empty plan to the card's own odds", () => {
    const s = exposureShift(fresh(), "yard");
    expect(s.before.value).toBe("0%");
    expect(s.after.value).toBe("45%");
    expect(s.text).toBe("Exposure 0% to 45%.");
  });

  it("lowers when a riskier version is swapped for a safer one", () => {
    const l = put(fresh(), 0, 0, "yard");
    const s = exposureShift(l, "yardIndoor");
    expect(s.after.chance).toBeCloseTo(0.1, 10);
    expect(s.after.chance).toBeLessThan(s.before.chance);
    expect(s.text).toBe("Exposure 45% to 10%.");
    // Unplaced offered activity: the swap is added on top of the plan.
    expect(exposureShift(fresh(), "beach").text).toBe("Exposure 0% to 15%.");
  });

  it("does not double count a card already in the plan", () => {
    const l = put(fresh(), 0, 0, "yard");
    expect(weekOddsWith(l, "yard").chance).toBeCloseTo(weekOdds(l).chance, 10);
    expect(exposureShift(l, "yard").text).toBe("Exposure stays at 45%.");
  });

  it("does not add a played card again", () => {
    const l: LifeState = {
      ...fresh(),
      day: 1,
      rolls: [
        {
          day: 0,
          slot: 0,
          activity: "yard",
          kind: "aspergillus",
          chance: 0.45,
          roll: 0.99,
          exposed: false,
        },
      ],
      plan: put(fresh(), 0, 0, "yard").plan,
    };
    expect(weekOddsWith(l, "yard").chance).toBeCloseTo(0.45, 10);
  });

  it("never moves for the doctor visit or no pick", () => {
    const l = put(fresh(), 0, 0, "yard");
    expect(weekOddsWith(l, "doctor")).toEqual(weekOdds(l));
    expect(weekOddsWith(l, null)).toEqual(weekOdds(l));
  });

  it("ghosts the bar only with a pick, and shows the lower side solid", () => {
    const l = put(fresh(), 0, 0, "yard");
    const none = lifeStatusModel(l).cells.find((c) => c.id === "exposure")!;
    const bar = none.bar as { solid: number; ghost: number };
    expect(bar.ghost).toBe(bar.solid);
    const up = lifeStatusModel(l, 0, "lake").cells.find(
      (c) => c.id === "exposure",
    )!;
    expect(up.value).toBe("45%");
    const upBar = up.bar as { solid: number; ghost: number };
    expect(upBar.solid).toBeCloseTo(0.45, 10);
    expect(upBar.ghost).toBeGreaterThan(upBar.solid);
    // A safer swap ghosts the part it would take away.
    const down = lifeStatusModel(l, 0, "yardIndoor").cells.find(
      (c) => c.id === "exposure",
    )!;
    const downBar = down.bar as { solid: number; ghost: number };
    expect(downBar.solid).toBeCloseTo(0.1, 10);
    expect(downBar.ghost).toBeCloseTo(0.45, 10);
  });
});

const cellOfModel = (l: LifeState) =>
  lifeStatusModel(l).cells.find((c) => c.id === "exposure")!;

describe("medStateWord and chargesText", () => {
  it("names the dose states", () => {
    expect(medStateWord(3, 3)).toBe("full");
    expect(medStateWord(2, 3)).toBe("reduced");
    expect(medStateWord(1, 3)).toBe("low");
    expect(medStateWord(0, 3)).toBe("none");
  });

  it("lists charges plainly", () => {
    expect(chargesText({ antibacterial: 1, antifungal: 2, strong: 0 })).toBe(
      "2 antifungal, 1 antibacterial",
    );
    expect(chargesText({ antibacterial: 0, antifungal: 0, strong: 0 })).toBe(
      "no charges",
    );
  });
});

describe("luckLine", () => {
  const none = { active: false, doctorFound: false };
  const at = (value: string, band: "none" | "low" | "some" | "likely") => ({
    value,
    band,
  });
  it("covers the low and some band", () => {
    expect(luckLine(at("35%", "some"), true, none)).toBe(
      "Your plan kept the odds at 35%. You were exposed anyway. That happens.",
    );
    expect(luckLine(at("35%", "some"), false, none)).toBe(
      "Your plan kept the odds at 35%, and you were not exposed.",
    );
    expect(luckLine(at("10%", "low"), false, none)).toContain("odds at 10%");
    expect(luckLine(at("under 5%", "low"), false, none)).toBe(
      "Your plan kept the odds under 5%, and you were not exposed.",
    );
  });
  it("covers the likely band", () => {
    expect(luckLine(at("70%", "likely"), true, none)).toBe(
      "A big week: 70% odds, and you were exposed.",
    );
    expect(luckLine(at("70%", "likely"), false, none)).toBe(
      "A big week: 70% odds, and you were not exposed. Lucky one.",
    );
  });
  it("covers the none band (something coming home cannot happen)", () => {
    expect(luckLine(at("0%", "none"), false, none)).toBe(
      "A quiet week at home. You were not exposed.",
    );
  });
  it("adds an active leftover only when you were not exposed to anything new", () => {
    expect(luckLine(at("35%", "some"), false, { ...none, active: true })).toBe(
      `Your plan kept the odds at 35%, and you were not exposed. ${LEFTOVER_TURNED_ACTIVE_LINE}`,
    );
    expect(
      luckLine(at("35%", "some"), true, { ...none, active: true }),
    ).not.toContain(LEFTOVER_TURNED_ACTIVE_LINE);
  });
  it("adds the doctor find", () => {
    expect(
      luckLine(at("35%", "some"), false, { ...none, doctorFound: true }),
    ).toMatch(
      /you were not exposed\. The doctor found something left over, so you fought it on your terms\.$/,
    );
  });
  it("reads its band from weekOdds, so the text and the meter agree", () => {
    const l = createLife({ event: null, seed: 1 });
    const rolled = {
      ...l,
      day: 1,
      rolls: [
        {
          day: 0,
          slot: 0,
          activity: "yard" as const,
          kind: "aspergillus" as const,
          chance: 0.33,
          roll: 0.9,
          exposed: false,
        },
      ],
    };
    expect(luckLine(weekOdds(rolled), false, none)).toContain("odds at 35%");
  });
});

describe("stillHardLine", () => {
  const some = { band: "some" } as const;
  const line =
    "Your plan and your routine were strong. Some fights are just hard.";
  it("shows for a careful full battle that was Contained or Backup arrived", () => {
    expect(stillHardLine("contained", "full", some, 3)).toBe(line);
    expect(stillHardLine("neededBackup", "full", some, 3)).toBe(line);
  });
  it("is silent on All clear, a skirmish and careless weeks", () => {
    expect(stillHardLine("cleared", "full", some, 3)).toBeNull();
    expect(stillHardLine("contained", "skirmish", some, 3)).toBeNull();
    expect(
      stillHardLine("contained", "full", { band: "likely" }, 3),
    ).toBeNull();
    expect(stillHardLine("neededBackup", "full", some, 2)).toBeNull();
  });
});

describe("particleCount", () => {
  it("scales with expected germs, so the smarter version brings fewer", () => {
    expect(particleCount(0.9)).toBeGreaterThan(particleCount(0.15));
    expect(particleCount(0)).toBe(0);
    expect(particleCount(0.001)).toBe(1);
    expect(particleCount(50)).toBeLessThanOrEqual(40);
  });
});
