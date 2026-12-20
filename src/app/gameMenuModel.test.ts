import { describe, expect, it } from "vitest";
import {
  escapeAction,
  FINISHED_NOTE,
  KEEP_PLAYING,
  MENU_LABELS,
  menuItems,
  START_OVER_CONFIRM,
  startOverConfirm,
  trapIndex,
  whereLines,
} from "./gameMenuModel";

describe("whereLines", () => {
  it("names the arc, the week and the disease", () => {
    expect(
      whereLines({
        arc: "summer",
        variant: "xl",
        week: { cycle: 1, cycles: 2 },
      }),
    ).toEqual({
      line: "A first summer · week 1 of 2",
      sub: "CGD, X-linked",
    });
  });
  it("leaves the week out of a single fight", () => {
    expect(whereLines({ arc: "tutorial", variant: "ar" })).toEqual({
      line: "First infection",
      sub: "CGD, autosomal recessive",
    });
  });
});

describe("whereLines in the tutorial", () => {
  it("names the part", () => {
    expect(whereLines({ arc: "tutorial", variant: "xl", part: "a" }).line).toBe(
      "First infection, before the diagnosis",
    );
    expect(whereLines({ arc: "tutorial", variant: "xl", part: "b" }).line).toBe(
      "First infection, after the diagnosis",
    );
  });
});

describe("FINISHED_NOTE", () => {
  it("says the score is saved, and does not promise the summer waits", () => {
    expect(FINISHED_NOTE).toMatch(/score is saved/);
    expect(FINISHED_NOTE).not.toMatch(/waits/);
  });
});

describe("menuItems", () => {
  it("offers both start-overs in a battle of Arc 2", () => {
    expect(
      menuItems({
        arc: "summer",
        screen: "battle",
        fightOver: false,
        coachOn: true,
      }),
    ).toEqual([
      "help",
      "restartFight",
      "restartSummer",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
  });
  it("offers only the summer on the life screen", () => {
    expect(
      menuItems({
        arc: "summer",
        screen: "life",
        fightOver: false,
        coachOn: true,
      }),
    ).toEqual([
      "help",
      "restartSummer",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
  });
  it("offers only the fight in Arc 1", () => {
    expect(
      menuItems({
        arc: "tutorial",
        screen: "battle",
        fightOver: false,
        coachOn: true,
      }),
    ).toEqual([
      "help",
      "restartFight",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
  });
  it("offers no start-over on the summary or the epilogue", () => {
    expect(
      menuItems({
        arc: "summer",
        screen: "interlude",
        fightOver: false,
        coachOn: true,
      }),
    ).toEqual([
      "help",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
  });
  it("drops the fight once it is over", () => {
    expect(
      menuItems({
        arc: "summer",
        screen: "battle",
        fightOver: true,
        coachOn: true,
      }),
    ).toEqual([
      "help",
      "restartSummer",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
    expect(
      menuItems({
        arc: "tutorial",
        screen: "battle",
        fightOver: true,
        coachOn: true,
      }),
    ).toEqual([
      "help",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
  });
  it("always keeps both leave items, with no Back to the title", () => {
    for (const arc of ["summer", "tutorial"] as const)
      for (const screen of ["life", "battle"] as const) {
        const items = menuItems({
          arc,
          screen,
          fightOver: true,
          coachOn: true,
        });
        expect(items.slice(-2)).toEqual(["chooseArc", "changeDisease"]);
      }
  });
});

describe("menuItems, the coach", () => {
  const SCREENS = [
    { arc: "summer", screen: "battle", fightOver: false },
    { arc: "summer", screen: "battle", fightOver: true },
    { arc: "summer", screen: "life", fightOver: false },
    { arc: "summer", screen: "interlude", fightOver: false },
    { arc: "tutorial", screen: "battle", fightOver: false },
  ] as const;
  it("offers turning the coach off while it is on, and on while it is off, on every screen", () => {
    for (const c of SCREENS) {
      const on = menuItems({ ...c, coachOn: true });
      expect(on).toContain("coachOff");
      expect(on).not.toContain("coachOn");
      const off = menuItems({ ...c, coachOn: false });
      expect(off).toContain("coachOn");
      expect(off).not.toContain("coachOff");
    }
  });
  it("offers starting the coach over on every screen, whether it is on or off", () => {
    for (const c of SCREENS)
      for (const coachOn of [true, false])
        expect(menuItems({ ...c, coachOn })).toContain("coachStartOver");
  });
  it("puts the coach items just before the leave items", () => {
    expect(
      menuItems({
        arc: "summer",
        screen: "life",
        fightOver: false,
        coachOn: false,
      }).slice(-4),
    ).toEqual(["coachOn", "coachStartOver", "chooseArc", "changeDisease"]);
  });
  it("labels them with Zoreo's name, and never says character", () => {
    for (const item of ["coachOff", "coachOn", "coachStartOver"] as const) {
      expect(MENU_LABELS[item]).toMatch(/Zoreo/);
      expect(MENU_LABELS[item]).not.toMatch(/character/i);
    }
    expect(new Set([MENU_LABELS.coachOff, MENU_LABELS.coachOn]).size).toBe(2);
  });
});

describe("startOverConfirm", () => {
  it("asks about the fight from turn 1 and says the week is kept in Arc 2", () => {
    const c = startOverConfirm("restartFight", "summer");
    expect(c.question).toBe(START_OVER_CONFIRM.fight.question);
    expect(c.detail).toBe(START_OVER_CONFIRM.fight.detailWeek);
    expect(startOverConfirm("restartFight", "tutorial").detail).toBe(
      START_OVER_CONFIRM.fight.detail,
    );
    expect(START_OVER_CONFIRM.fight.detailWeek).toMatch(/week .* kept/);
    expect(START_OVER_CONFIRM.fight.detail).not.toMatch(/week/);
    expect(c.keep).toBe(KEEP_PLAYING);
    expect(c.go).toBe(START_OVER_CONFIRM.go);
  });
  it("asks about the summer from week 1 and says it is lost", () => {
    const c = startOverConfirm("restartSummer", "summer");
    expect(c.question).toBe(START_OVER_CONFIRM.summer.question);
    expect(c.detail).toBe(START_OVER_CONFIRM.summer.detail);
    expect(START_OVER_CONFIRM.summer.detail).toMatch(/will be lost/);
    expect(c.keep).toBe(KEEP_PLAYING);
    expect(c.go).toBe(START_OVER_CONFIRM.go);
  });
});

describe("escapeAction", () => {
  const base = { menuOpen: false, otherOpen: false, pick: false };
  it("closes an open menu first", () => {
    expect(escapeAction({ ...base, menuOpen: true, pick: true })).toBe(
      "closeMenu",
    );
  });
  it("leaves Escape to another open dialog", () => {
    expect(escapeAction({ ...base, otherOpen: true })).toBe("none");
  });
  it("cancels a pick before opening the menu", () => {
    expect(escapeAction({ ...base, pick: true })).toBe("cancelPick");
    expect(escapeAction(base)).toBe("openMenu");
  });
});

describe("trapIndex", () => {
  it("wraps forwards and backwards", () => {
    expect(trapIndex(2, 3, false)).toBe(0);
    expect(trapIndex(0, 3, true)).toBe(2);
    expect(trapIndex(0, 3, false)).toBe(1);
  });
  it("starts at an end when focus is outside", () => {
    expect(trapIndex(-1, 3, false)).toBe(0);
    expect(trapIndex(-1, 3, true)).toBe(2);
    expect(trapIndex(0, 0, false)).toBe(-1);
  });
});
