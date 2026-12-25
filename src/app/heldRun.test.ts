import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { advanceDay } from "../sim/life/calendar";
import { BEST_KEY } from "./bestScores";
import { resetForNewPlayer } from "./facilitator";
import {
  clearHeld,
  heldRun,
  holdRun,
  restoreHeld,
  saveHeldOnLeave,
} from "./heldRun";
import { createRun, type Run } from "./run";
import { SUMMER_KEY } from "./summerStore";

const make = (seed = 1) => createRun({ seed, now: () => 0 });

/** The browser's storage, and how many times it was written. */
let data: Map<string, string>;
let writes: number;

beforeEach(() => {
  data = new Map();
  writes = 0;
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem(k: string, v: string) {
        writes++;
        data.set(k, v);
      },
      removeItem: (k: string) => void data.delete(k),
    },
  });
});

afterEach(() => {
  clearHeld();
  vi.unstubAllGlobals();
});

/** A new page in the same browser: nothing in memory, storage as the last page left it. */
function reload(): Run | null {
  const stored = new Map(data);
  clearHeld();
  data = stored;
  restoreHeld();
  return heldRun();
}

describe("heldRun", () => {
  it("holds nothing at first", () => {
    expect(heldRun()).toBeNull();
  });
  it("holds a run, and a new one replaces it", () => {
    const a = make();
    const b = make();
    holdRun(a);
    expect(heldRun()).toBe(a);
    holdRun(b);
    expect(heldRun()).toBe(b);
  });
  it("clears the held run", () => {
    holdRun(make());
    clearHeld();
    expect(heldRun()).toBeNull();
  });
  it("clears only its own run when given one", () => {
    const old = make();
    const current = make();
    holdRun(current);
    clearHeld(old);
    expect(heldRun()).toBe(current);
    clearHeld(current);
    expect(heldRun()).toBeNull();
  });
});

describe("a held summer across a reload", () => {
  it("is held again as soon as it was held", () => {
    holdRun(make(7));
    expect(reload()?.seed).toBe(7);
  });

  it.each<[string, (run: Run) => void]>([
    ["a campaign step", (r) => r.life((l) => advanceDay(l))],
    ["the skirmish pick", (r) => r.setSkirmishPick("skin")],
    [
      "the week screen's view",
      (r) =>
        r.setWeekView({
          beats: [],
          banner: null,
          bookNote: "",
          chosen: [["lake", "beach"]],
        }),
    ],
    ["a log entry", (r) => r.ui("setting", "probe=true")],
    ["a probe", (r) => r.probe(2, "spread")],
  ])("keeps %s", (_, change) => {
    const run = make();
    holdRun(run);
    change(run);
    const back = reload();
    expect(back?.campaign()).toEqual(run.campaign());
    expect(back?.log()).toEqual(run.log());
    expect(back?.skirmishPick()).toBe(run.skirmishPick());
    expect(back?.weekView()).toEqual(run.weekView());
  });

  it("goes on being saved after it comes back", () => {
    holdRun(make());
    reload()?.setSkirmishPick("skin");
    expect(reload()?.skirmishPick()).toBe("skin");
  });

  it("is not written again when the week screen redraws the same view", () => {
    const run = make();
    holdRun(run);
    const view = () => ({ beats: [], banner: null, bookNote: "", chosen: [] });
    run.setWeekView(view());
    const before = writes;
    run.setWeekView(view());
    expect(writes).toBe(before);
  });

  it("keeps the time played when the page goes away", () => {
    let t = 0;
    holdRun(createRun({ seed: 1, now: () => t }));
    t = 5_000;
    saveHeldOnLeave();
    expect(reload()?.elapsed()).toBeGreaterThanOrEqual(5_000);
  });
});

describe("leaving the page while another tab has the same summer", () => {
  it("does not bring back a summer the other tab finished", () => {
    holdRun(make());
    data.delete(SUMMER_KEY);
    saveHeldOnLeave();
    expect(data.has(SUMMER_KEY)).toBe(false);
  });

  it("does not write over what the other tab saved since", () => {
    holdRun(make());
    data.set(SUMMER_KEY, "the other tab's");
    saveHeldOnLeave();
    expect(data.get(SUMMER_KEY)).toBe("the other tab's");
  });

  it("still tries again after a save that failed", () => {
    const { localStorage } = window;
    const setItem = localStorage.setItem;
    localStorage.setItem = () => {
      throw new Error("full");
    };
    holdRun(make(3));
    localStorage.setItem = setItem;
    saveHeldOnLeave();
    expect(reload()?.seed).toBe(3);
  });
});

describe("a summer brought back and not played on", () => {
  /** Holds a summer, then opens a new page and counts what that page writes. */
  const reopened = () => {
    holdRun(make());
    const run = reload() as Run;
    writes = 0;
    return run;
  };

  it("leaves the save exactly as it was, as a debug start or a look at the title should", () => {
    holdRun(make());
    const stored = data.get(SUMMER_KEY);
    const run = reload();
    run?.elapsed();
    saveHeldOnLeave();
    expect(data.get(SUMMER_KEY)).toBe(stored);
  });

  it("is not written by coming back or by leaving again", () => {
    reopened();
    saveHeldOnLeave();
    expect(writes).toBe(0);
  });

  it("is saved again once Continue picks it up", () => {
    const run = reopened();
    run.resume("life");
    expect(writes).toBeGreaterThan(0);
    expect(reload()?.log()).toEqual(run.log());
  });
});

describe("what is not saved", () => {
  it("a run that is not held", () => {
    const run = make();
    run.life((l) => advanceDay(l));
    saveHeldOnLeave();
    expect(data.size).toBe(0);
  });

  it("a held summer once it is cleared, even if its run changes later", () => {
    const run = make();
    holdRun(run);
    clearHeld(run);
    expect(data.has(SUMMER_KEY)).toBe(false);
    run.ui("setting", "probe=true");
    saveHeldOnLeave();
    expect(data.has(SUMMER_KEY)).toBe(false);
    expect(reload()).toBeNull();
  });

  it("a summer another one replaced, even if its run changes later", () => {
    const old = make(1);
    holdRun(old);
    holdRun(make(2));
    old.ui("setting", "probe=true");
    expect(reload()?.seed).toBe(2);
  });

  it("the last player's summer after Reset for a new player", () => {
    holdRun(make());
    data.set(BEST_KEY, "{}");
    expect(resetForNewPlayer()).toBe(true);
    expect(data.size).toBe(0);
    expect(reload()).toBeNull();
  });

  it("keeps the held summer's save when an older run is cleared", () => {
    holdRun(make(2));
    clearHeld(make(1));
    expect(reload()?.seed).toBe(2);
  });
});

describe("a save that cannot be used", () => {
  it.each([
    ["broken", "{"],
    ["from another build", null],
  ])("is dropped when %s", (_, text) => {
    holdRun(make());
    const saved = JSON.parse(data.get(SUMMER_KEY) as string);
    data.set(
      SUMMER_KEY,
      text ?? JSON.stringify({ ...saved, version: "0.0.1" }),
    );
    expect(reload()).toBeNull();
    expect(data.has(SUMMER_KEY)).toBe(false);
  });

  it("does not leave the old summer behind when a new one cannot be written", () => {
    holdRun(make(1));
    window.localStorage.setItem = () => {
      throw new Error("full");
    };
    holdRun(make(2));
    expect(heldRun()?.seed).toBe(2);
    expect(reload()).toBeNull();
  });
});

describe("blocked storage", () => {
  const blocked = (): never => {
    throw new Error("blocked");
  };
  it.each<[string, () => unknown]>([
    [
      "every call throws",
      () => ({
        localStorage: {
          getItem: blocked,
          setItem: blocked,
          removeItem: blocked,
        },
      }),
    ],
    [
      "reading the property throws",
      () => Object.defineProperty({}, "localStorage", { get: blocked }),
    ],
    ["there is none", () => ({ localStorage: null })],
  ])("holds and clears in memory as before when %s", (_, win) => {
    vi.stubGlobal("window", win());
    restoreHeld();
    expect(heldRun()).toBeNull();
    const run = make();
    holdRun(run);
    run.life((l) => advanceDay(l));
    saveHeldOnLeave();
    expect(heldRun()).toBe(run);
    clearHeld();
    expect(heldRun()).toBeNull();
  });
});
