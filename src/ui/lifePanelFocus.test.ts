// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lifePanelModel, type LifePanelInput } from "../app/lifePanelModel";
import { NO_PENDING, tapActivity, tapSlot } from "../app/lifePlan";
import type { StopBanner } from "../app/lifeWeek";
import { advanceDay, createLife, placeActivity } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { createLifePanel, type LifePanel } from "./lifePanel";

// Where keyboard focus goes on the week screen. The panel is driven with the screen's own model
// and pick rules, so the time slots it offers are the ones a player would get.

const fresh = () => createLife({ event: null, seed: 3 });
const finish = (l: LifeState): LifeState => {
  while (l.day < PARAMS.life.days) l = advanceDay(l).state;
  return l;
};
const banner: StopBanner = {
  kind: "symptom",
  day: 1,
  symptoms: ["a low fever"],
  text: "A low fever showed up on Day 1.",
};

let side: HTMLElement;
let panel: LifePanel;
let input: LifePanelInput;
const onPreview = vi.fn();

/** Shows the panel with these changes, as the screen's draw does. */
const update = (over: Partial<LifePanelInput> = {}) => {
  input = { ...input, ...over };
  panel.update(lifePanelModel(input));
};

beforeEach(() => {
  onPreview.mockClear();
  side = document.createElement("aside");
  const [scroll, bar, dock] = [0, 1, 2].map(() =>
    document.createElement("div"),
  );
  side.append(scroll, bar);
  document.body.append(side, dock);
  input = {
    life: fresh(),
    pending: NO_PENDING,
    message: "",
    banner: null,
    bookNote: "",
    beats: [],
    chosen: new Map(),
    standalone: true,
    skirmishPick: "lung",
  };
  const none = () => {};
  panel = createLifePanel(
    { scroll, bar, dock },
    {
      onPickActivity: (base) =>
        update({ pending: tapActivity(input.pending, base).pending }),
      onSlot: (day, slot) =>
        update({ pending: tapSlot(input.pending, day, slot, null).pending }),
      onSwap: none,
      onPlay: none,
      onPlayOn: none,
      onBookDoctor: none,
      onPlayDay: none,
      onStartBattle: none,
      onAgain: none,
      onPreview,
    },
  );
  update();
});
afterEach(() => document.body.replaceChildren());

const control = (key: string) =>
  side.querySelector<HTMLButtonElement>(`[data-key="${key}"]`)!;
const focusedKey = () =>
  (document.activeElement as HTMLElement | null)?.dataset.key;

/** Focuses the control and clicks it. A click made with the keyboard has a detail of 0. */
const click = (key: string, detail: number) => {
  const b = control(key);
  b.focus();
  b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
};
const byKey = (key: string) => click(key, 0);
const byPointer = (key: string) => click(key, 1);

const firstOffered = () => `activity-${input.life.offered[0]}`;

describe("a keyboard pick on the week screen", () => {
  it("of an activity moves focus to the first time slot it can go in", () => {
    // Day 1 is played, so its time slots cannot take anything.
    update({ life: advanceDay(fresh()).state });
    byKey(firstOffered());
    expect(focusedKey()).toBe("slot-1-0");
  });

  it("of rest moves focus to the first open time slot", () => {
    update({ life: advanceDay(fresh()).state });
    byKey("activity-rest");
    expect(focusedKey()).toBe("slot-1-0");
  });

  it("of an activity again, which unpicks it, stays put", () => {
    byPointer(firstOffered());
    byKey(firstOffered());
    expect(focusedKey()).toBe(firstOffered());
  });

  it("of an empty time slot moves focus to the first activity that can be picked", () => {
    // The first offered activity is already played, so the second is the first enabled one.
    const [first, second] = fresh().offered;
    const life = advanceDay(placeActivity(fresh(), 0, 0, first).state).state;
    update({ life });
    byKey("slot-1-1");
    expect(focusedKey()).toBe(`activity-${second}`);
  });

  it("clears the activity's preview without relying on blur", () => {
    // Not every browser fires blur when the focused button is removed; happy-dom does not.
    byKey(firstOffered());
    expect(onPreview.mock.lastCall).toEqual([null]);
  });

  it("moves focus once: a later update leaves it alone", () => {
    byKey(firstOffered());
    control("play").focus();
    update();
    expect(focusedKey()).toBe("play");
  });
});

describe("a pointer pick on the week screen", () => {
  it("of an activity or a time slot leaves focus on what was clicked", () => {
    byPointer(firstOffered());
    expect(focusedKey()).toBe(firstOffered());
    update({ pending: NO_PENDING });
    byPointer("slot-0-1");
    expect(focusedKey()).toBe("slot-0-1");
  });
});

describe("focus on a control the update takes away", () => {
  /** A finished week that ends in a full battle, so there is one button for it and no choice. */
  const over = () => {
    const m = lifePanelModel({ ...input, life: finish(fresh()) });
    return { ...m, skirmish: null };
  };

  it("goes to the battle button when the week ends", () => {
    for (const key of ["play", "play-day", "slot-0-0", firstOffered()]) {
      update({ life: fresh() });
      control(key).focus();
      expect(focusedKey()).toBe(key);
      panel.update(over());
      expect(focusedKey(), key).toBe("battle");
    }
  });

  it("goes to Plan this week again when that is all there is", () => {
    control("play").focus();
    panel.update({ ...over(), endLabel: "" });
    expect(focusedKey()).toBe("again");
  });

  it("goes to the banner's first button before Play the week", () => {
    control("slot-0-0").focus();
    update({ life: advanceDay(fresh()).state, banner });
    expect(focusedKey()).toMatch(/^banner-/);
    update({ banner: null });
    expect(focusedKey()).toBe("play");
  });

  it("goes to the preselected skirmish place when the week ends in a choice", () => {
    control("play").focus();
    const choices = [
      { id: "lung", label: "Lung" },
      { id: "skin", label: "Skin" },
    ] as const;
    panel.update({ ...over(), skirmish: { choices, pick: "skin" } });
    expect(focusedKey()).toBe("skirmish-skin");
  });

  it("stays on a (?) button that was rebuilt", () => {
    const tip = () =>
      side.querySelector<HTMLElement>('[data-tip="life-plan"]')!;
    tip().focus();
    update();
    expect(document.activeElement).toBe(tip());
  });

  it("is not taken from outside the panel", () => {
    const menu = document.createElement("button");
    document.body.append(menu);
    menu.focus();
    panel.update(over());
    expect(document.activeElement).toBe(menu);
  });
});

describe("the easier-version button", () => {
  it("previews on focus and clears on blur", () => {
    const alt = side.querySelector<HTMLButtonElement>('[data-key^="swap-"]')!;
    const base = alt.dataset.key!.slice("swap-".length);
    const offered = lifePanelModel(input).offered.find((a) => a.base === base)!;
    alt.focus();
    expect(onPreview.mock.lastCall).toEqual([offered.alt!.version]);
    alt.blur();
    expect(onPreview.mock.lastCall).toEqual([null]);
  });
});
