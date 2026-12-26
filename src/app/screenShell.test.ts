import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { version } from "../../package.json";
import type { GameMenu, GameMenuOptions } from "../ui/gameMenu";
import { ABOUT_COPY } from "./aboutModel";
import { clearHeld, holdRun } from "./heldRun";
import { createRun, type Run } from "./run";
import {
  dismissCoach,
  setCoachOn,
  START_COACH,
  type CoachState,
} from "./coachModel";
import type { ScreenEnv } from "./screen";
import {
  createScreenShell,
  gameMenuOptions,
  leaveActions,
  runMenuActions,
  type ShellKeyEvent,
  type ShellMenuConfig,
  type ShellOptions,
} from "./screenShell";

const SLOTS = [
  "coach",
  "fightLabel",
  "status",
  "scroll",
  "bar",
  "dock",
] as const;

/** A coach session that keeps its state in memory. */
function memoryCoach(start: CoachState = START_COACH) {
  let state = start;
  return { get: () => state, set: (s: CoachState) => void (state = s) };
}

function fakeEnv() {
  const calls: string[] = [];
  const spy = (name: string) => ({
    replaceChildren: vi.fn(() => calls.push(`clear:${name}`)),
  });
  const panels = Object.fromEntries(SLOTS.map((s) => [s, spy(s)]));
  const ui = spy("ui");
  const go = vi.fn();
  const env = { panels, ui, go, coach: memoryCoach() } as unknown as ScreenEnv;
  return { env, panels, ui, go, calls };
}

function fakeRun(mode: "life" | "done") {
  const next = vi.fn();
  const run = {
    arc: "arc2",
    variant: "xl",
    seed: 1,
    next,
    campaign: () => ({ mode }),
  } as unknown as Run;
  return { run, next };
}

function fakeMenu(open = false) {
  let isOpen = open;
  const menu: GameMenu = {
    open: vi.fn(() => {
      isOpen = true;
    }),
    close: vi.fn(() => {
      isOpen = false;
    }),
    back: vi.fn(() => {
      isOpen = false;
    }),
    isOpen: () => isOpen,
    dispose: vi.fn(),
  };
  return menu;
}

const key = (k = "Escape", defaultPrevented = false): ShellKeyEvent => ({
  key: k,
  defaultPrevented,
  preventDefault() {},
});

const CONFIG: ShellMenuConfig = {
  where: { line: "Week 1 of 2", sub: "XL" },
  arc: "arc2" as ShellMenuConfig["arc"],
  items: () => ["help"],
  on: { help: () => {} },
};

function build(
  over: Partial<ShellOptions> = {},
  menu: GameMenu | null = fakeMenu(),
) {
  const e = fakeEnv();
  const { run, next } = fakeRun("life");
  let seen: GameMenuOptions | null = null;
  const createMenu = vi.fn((_root: HTMLElement, o: GameMenuOptions) => {
    seen = o;
    return menu as GameMenu;
  });
  const options: ShellOptions = {
    menu: menu ? CONFIG : null,
    otherOpen: () => false,
    pick: () => false,
    onPickCancel: vi.fn(),
    onOther: vi.fn(),
    ...over,
  };
  const shell = createScreenShell(e.env, run, options, { createMenu });
  return { shell, options, menu, createMenu, seen: () => seen, next, ...e };
}

describe("handleEscape", () => {
  it("steps back in an open menu", () => {
    const { shell, menu } = build({}, fakeMenu(true));
    shell.handleEscape(key());
    expect(menu?.back).toHaveBeenCalledTimes(1);
    expect(menu?.open).not.toHaveBeenCalled();
  });

  it("does nothing when another thing is open and tells onOther 'none'", () => {
    const { shell, menu, options } = build({ otherOpen: () => true });
    shell.handleEscape(key());
    expect(menu?.open).not.toHaveBeenCalled();
    expect(options.onOther).toHaveBeenCalledWith("none");
    expect(options.onPickCancel).not.toHaveBeenCalled();
  });

  it("treats help as another thing open", () => {
    const { shell, menu, options } = build({ helpOpen: () => true });
    shell.handleEscape(key());
    expect(menu?.open).not.toHaveBeenCalled();
    expect(options.onOther).toHaveBeenCalledWith("none");
  });

  it("calls onPickCancel when a pick is pending, and does not open the menu", () => {
    const { shell, menu, options } = build({ pick: () => true });
    shell.handleEscape(key());
    expect(options.onPickCancel).toHaveBeenCalledTimes(1);
    expect(menu?.open).not.toHaveBeenCalled();
    expect(options.onOther).not.toHaveBeenCalled();
  });

  it("opens the menu otherwise", () => {
    const { shell, menu, options } = build();
    shell.handleEscape(key());
    expect(menu?.open).toHaveBeenCalledTimes(1);
    expect(options.onOther).not.toHaveBeenCalled();
    expect(options.onPickCancel).not.toHaveBeenCalled();
  });

  it("ignores a defaultPrevented event, passing it to onOther as 'none'", () => {
    const { shell, menu, options } = build();
    shell.handleEscape(key("Escape", true));
    expect(menu?.open).not.toHaveBeenCalled();
    expect(options.onOther).toHaveBeenCalledWith("none");
  });

  it("ignores keys other than Escape", () => {
    const { shell, menu, options } = build();
    shell.handleEscape(key("Enter"));
    expect(menu?.open).not.toHaveBeenCalled();
    expect(options.onOther).not.toHaveBeenCalled();
  });

  it("never opens a menu when there is none", () => {
    const { shell, options, createMenu } = build({}, null);
    shell.handleEscape(key());
    expect(shell.menu).toBeNull();
    expect(createMenu).not.toHaveBeenCalled();
    expect(options.onOther).toHaveBeenCalledWith("none");
  });

  it("cancels a pending pick when there is no menu", () => {
    const { shell, options } = build({ pick: () => true }, null);
    shell.handleEscape(key());
    expect(options.onPickCancel).toHaveBeenCalledTimes(1);
    expect(options.onOther).not.toHaveBeenCalled();
  });

  it("with no menu, leaves a pick alone while help is open", () => {
    const { shell, options } = build(
      { pick: () => true, helpOpen: () => true },
      null,
    );
    shell.handleEscape(key());
    expect(options.onPickCancel).not.toHaveBeenCalled();
    expect(options.onOther).toHaveBeenCalledWith("none");
  });

  it("with no menu, leaves a pick alone on the Escape that closed help", () => {
    const { shell, options } = build({ pick: () => true }, null);
    shell.handleEscape(key("Escape", true));
    expect(options.onPickCancel).not.toHaveBeenCalled();
    expect(options.onOther).toHaveBeenCalledWith("none");
  });
});

describe("handleBack", () => {
  it("steps back in the menu when it is open", () => {
    const { shell, menu } = build({}, fakeMenu(true));
    shell.handleBack();
    expect(menu?.back).toHaveBeenCalledTimes(1);
  });

  it("closes help when help is open and the menu is not", () => {
    const closeHelp = vi.fn();
    const { shell, menu } = build({ helpOpen: () => true, closeHelp });
    shell.handleBack();
    expect(closeHelp).toHaveBeenCalledTimes(1);
    expect(menu?.open).not.toHaveBeenCalled();
  });

  it("steps back in the menu before help when both are open", () => {
    const closeHelp = vi.fn();
    const { shell, menu } = build(
      { helpOpen: () => true, closeHelp },
      fakeMenu(true),
    );
    shell.handleBack();
    expect(menu?.back).toHaveBeenCalledTimes(1);
    expect(closeHelp).not.toHaveBeenCalled();
  });

  it("opens the menu otherwise", () => {
    const { shell, menu } = build();
    shell.handleBack();
    expect(menu?.open).toHaveBeenCalledTimes(1);
  });

  it("does nothing while blocked", () => {
    const closeHelp = vi.fn();
    const { shell, menu } = build(
      { blocked: () => true, helpOpen: () => true, closeHelp },
      fakeMenu(true),
    );
    shell.handleBack();
    expect(menu?.open).not.toHaveBeenCalled();
    expect(menu?.back).not.toHaveBeenCalled();
    expect(closeHelp).not.toHaveBeenCalled();
  });

  it("does nothing with no menu", () => {
    const closeHelp = vi.fn();
    const { shell } = build({ helpOpen: () => true, closeHelp }, null);
    shell.handleBack();
    expect(closeHelp).not.toHaveBeenCalled();
  });
});

describe("the menu", () => {
  it("is built on env.ui and disposed with the shell", () => {
    const { shell, menu, createMenu, ui } = build();
    expect(createMenu).toHaveBeenCalledTimes(1);
    expect(createMenu.mock.calls[0]?.[0]).toBe(ui);
    expect(shell.menu).toBe(menu);
    shell.dispose();
    expect(menu?.dispose).toHaveBeenCalledTimes(1);
  });

  it("gives every screen's About the version in package.json", () => {
    expect(build().seen()?.about.lines).toContain(ABOUT_COPY.version(version));
  });

  it("leaves the start-over items as no-ops when the screen does not give them", () => {
    const { seen } = build();
    expect(() => seen()?.on.restartFight()).not.toThrow();
    expect(() => seen()?.on.restartSummer()).not.toThrow();
  });

  it("passes where, arc, leaveNote and the handlers through", () => {
    const help = vi.fn();
    const e = fakeEnv();
    const { run } = fakeRun("life");
    let seen: GameMenuOptions | null = null;
    createScreenShell(
      e.env,
      run,
      {
        menu: { ...CONFIG, leaveNote: "Done.", on: { help } },
        otherOpen: () => false,
        pick: () => false,
        onPickCancel: () => {},
        onOther: () => {},
      },
      {
        createMenu: (_r, o) => {
          seen = o;
          return fakeMenu();
        },
      },
    );
    const o = seen as unknown as GameMenuOptions;
    expect(o.where).toEqual(CONFIG.where);
    expect(o.arc).toBe(CONFIG.arc);
    expect(o.leaveNote).toBe("Done.");
    o.on.help();
    expect(help).toHaveBeenCalled();
  });

  it("builds no facilitator block when facilitator mode is off", () => {
    const { seen } = build();
    expect(seen()?.facilitator).toBeUndefined();
  });
});

describe("lifetime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("disposes what it owns in reverse order, functions and objects alike", () => {
    const { shell } = build({}, null);
    const order: string[] = [];
    shell.own({ dispose: () => order.push("a") });
    shell.own(() => order.push("b"));
    shell.own({ dispose: () => order.push("c") });
    shell.dispose();
    expect(order).toEqual(["c", "b", "a"]);
  });

  it("aborts the signal before the first dispose", () => {
    const { shell } = build({}, null);
    let abortedAtFirst: boolean | null = null;
    shell.own(() => {
      abortedAtFirst = shell.signal.aborted;
    });
    expect(shell.signal.aborted).toBe(false);
    shell.dispose();
    expect(abortedAtFirst).toBe(true);
  });

  it("clears every panel slot and ui after the registered things", () => {
    const { shell, panels, ui, calls } = build({}, null);
    shell.own(() => calls.push("own"));
    shell.dispose();
    for (const s of SLOTS)
      expect(panels[s]?.replaceChildren).toHaveBeenCalledTimes(1);
    expect(ui.replaceChildren).toHaveBeenCalledTimes(1);
    expect(calls[0]).toBe("own");
    expect(calls).toHaveLength(1 + SLOTS.length + 1);
  });

  it("later runs the function once after the delay", () => {
    const { shell } = build({}, null);
    const fn = vi.fn();
    shell.later(fn, 100);
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("later never runs after dispose", () => {
    const { shell } = build({}, null);
    const fn = vi.fn();
    shell.later(fn, 100);
    shell.dispose();
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
    shell.later(fn, 10);
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
  });

  it("dispose twice does nothing the second time", () => {
    const { shell, panels, ui } = build({}, null);
    const d = vi.fn();
    shell.own(d);
    shell.dispose();
    shell.dispose();
    expect(d).toHaveBeenCalledTimes(1);
    expect(ui.replaceChildren).toHaveBeenCalledTimes(1);
    expect(panels.dock?.replaceChildren).toHaveBeenCalledTimes(1);
  });

  it("disposes a thing registered after dispose immediately", () => {
    const { shell } = build({}, null);
    shell.dispose();
    const d = vi.fn();
    shell.own({ dispose: d });
    expect(d).toHaveBeenCalledTimes(1);
  });

  it("returns what it was given, so a screen can write const v = shell.own(view)", () => {
    const { shell } = build({}, null);
    const v = { dispose() {} };
    expect(shell.own(v)).toBe(v);
  });

  it("keeps disposing the rest when one throws, then rethrows", () => {
    const { shell, ui } = build({}, null);
    const last = vi.fn();
    shell.own(last);
    shell.own(() => {
      throw new Error("boom");
    });
    expect(() => shell.dispose()).toThrow("boom");
    expect(last).toHaveBeenCalledTimes(1);
    expect(ui.replaceChildren).toHaveBeenCalledTimes(1);
  });
});

describe("nextWeek", () => {
  it("runs the week on, then goes where the campaign says (life)", () => {
    const e = fakeEnv();
    const { run, next } = fakeRun("life");
    const shell = createScreenShell(e.env, run, {
      menu: null,
      otherOpen: () => false,
      pick: () => false,
      onPickCancel: () => {},
      onOther: () => {},
    });
    shell.nextWeek();
    expect(next).toHaveBeenCalledTimes(1);
    expect(e.go).toHaveBeenCalledWith({ mode: "life", run });
    expect(next.mock.invocationCallOrder[0]).toBeLessThan(
      e.go.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("goes to the summary when the campaign is done", () => {
    const e = fakeEnv();
    const { run } = fakeRun("done");
    const shell = createScreenShell(e.env, run, {
      menu: null,
      otherOpen: () => false,
      pick: () => false,
      onPickCancel: () => {},
      onOther: () => {},
    });
    shell.nextWeek();
    expect(e.go).toHaveBeenCalledWith({ mode: "summary", run });
  });

  it("throws on a screen with no run", () => {
    const e = fakeEnv();
    const shell = createScreenShell(e.env, null, {
      menu: null,
      otherOpen: () => false,
      pick: () => false,
      onPickCancel: () => {},
      onOther: () => {},
    });
    expect(() => shell.nextWeek()).toThrow();
  });
});

describe("gameMenuOptions", () => {
  it("adds the facilitator block only when facilitator mode is on", () => {
    const go = vi.fn();
    expect(
      gameMenuOptions({ go, coach: memoryCoach() }, null, CONFIG, false)
        .facilitator,
    ).toBeUndefined();
    const f = gameMenuOptions(
      { go, coach: memoryCoach() },
      null,
      CONFIG,
      true,
    ).facilitator;
    expect(f?.session).toBeUndefined();
    f?.toTitle();
    expect(go).toHaveBeenCalledWith({ mode: "title" });
  });

  it("gives a run's session to the facilitator block", () => {
    const { run } = fakeRun("life");
    const f = gameMenuOptions(
      { go: vi.fn(), coach: memoryCoach() },
      run,
      CONFIG,
      true,
    ).facilitator;
    expect(f?.session?.fileName).toBeTruthy();
  });
});

describe("gameMenuOptions, the coach items", () => {
  it("adds the coach items to every screen's own, following the switch", () => {
    const coach = memoryCoach();
    const { items, on } = gameMenuOptions(
      { go: vi.fn(), coach },
      null,
      { ...CONFIG, items: () => ["help", "chooseArc", "changeDisease"] },
      false,
    );
    expect(items()).toEqual([
      "help",
      "coachOff",
      "coachStartOver",
      "chooseArc",
      "changeDisease",
    ]);
    on.coachOff();
    expect(items()).toContain("coachOn");
    expect(items()).not.toContain("coachOff");
  });

  it("turns the coach off and on, then tells the screen", () => {
    const coach = memoryCoach(dismissCoach(START_COACH, "pickSwarm"));
    const onCoachChange = vi.fn();
    const { on } = gameMenuOptions(
      { go: vi.fn(), coach },
      null,
      { ...CONFIG, onCoachChange },
      false,
    );
    on.coachOff();
    expect(coach.get().on).toBe(false);
    expect(onCoachChange).toHaveBeenCalledTimes(1);
    on.coachOn();
    expect(coach.get().on).toBe(true);
    expect(coach.get().seen).toEqual(["pickSwarm"]);
    expect(onCoachChange).toHaveBeenCalledTimes(2);
  });

  it("starts the coach over: nothing seen, and on", () => {
    const coach = memoryCoach(
      setCoachOn(dismissCoach(START_COACH, "pickSwarm"), false),
    );
    const { on } = gameMenuOptions({ go: vi.fn(), coach }, null, CONFIG, false);
    on.coachStartOver();
    expect(coach.get()).toEqual(START_COACH);
  });

  it("starts the coach over when the facilitator resets for a new player", () => {
    const coach = memoryCoach(dismissCoach(START_COACH, "pickSwarm"));
    const f = gameMenuOptions(
      { go: vi.fn(), coach },
      null,
      CONFIG,
      true,
    ).facilitator;
    f?.reset();
    expect(coach.get()).toEqual(START_COACH);
  });
});

describe("runMenuActions", () => {
  /** A summer run that records what it logs. */
  function summerRun(difficulty: "standard" | "harder") {
    const ui = vi.fn();
    const run = {
      arc: "summer",
      variant: "ar",
      seed: 42,
      difficulty,
      ui,
    } as unknown as Run;
    return { run, ui };
  }

  it("starts a harder summer over as a harder summer, same seed, past the intro", () => {
    const go = vi.fn();
    const { run } = summerRun("harder");
    runMenuActions({ go }, run, "ar").restartSummer();
    expect(go).toHaveBeenCalledWith({
      mode: "arcPlay",
      arc: "summer",
      variant: "ar",
      seed: 42,
      introSeen: true,
      difficulty: "harder",
    });
  });

  it("starts a debug campaign over as one, so the summer held meanwhile is kept", () => {
    const go = vi.fn();
    holdRun(createRun({ seed: 1, now: () => 0 }));
    runMenuActions({ go }, summerRun("harder").run, "ar").restartSummer();
    clearHeld();
    expect(go).toHaveBeenCalledWith({
      mode: "campaign",
      seed: 42,
      variant: "ar",
    });
  });

  it("logs a leave, then goes to the arc list or the title", () => {
    const go = vi.fn();
    const { run, ui } = summerRun("standard");
    const on = runMenuActions({ go }, run, "ar");
    on.chooseArc();
    expect(ui).toHaveBeenLastCalledWith("leave", "to the arc list");
    expect(go).toHaveBeenLastCalledWith({ mode: "arcs", variant: "ar" });
    on.changeDisease();
    expect(ui).toHaveBeenLastCalledWith("leave", "to the title");
    expect(go).toHaveBeenLastCalledWith({ mode: "title" });
  });

  it("without a run (an Arc 1 fight), leaves but never starts a summer over", () => {
    const go = vi.fn();
    const on = runMenuActions({ go }, null, "xl");
    on.restartSummer();
    expect(go).not.toHaveBeenCalled();
    on.chooseArc();
    expect(go).toHaveBeenLastCalledWith({ mode: "arcs", variant: "xl" });
    on.changeDisease();
    expect(go).toHaveBeenLastCalledWith({ mode: "title" });
  });
});

describe("leaveActions", () => {
  it("offers only the two leave items, so a finished summer's screen cannot restart it", () => {
    const go = vi.fn();
    const ui = vi.fn();
    const run = { variant: "ar", ui } as unknown as Run;
    const on = leaveActions({ go }, run, "ar");
    expect(Object.keys(on).sort()).toEqual(["changeDisease", "chooseArc"]);
    on.chooseArc();
    expect(ui).toHaveBeenLastCalledWith("leave", "to the arc list");
    expect(go).toHaveBeenLastCalledWith({ mode: "arcs", variant: "ar" });
  });
});
