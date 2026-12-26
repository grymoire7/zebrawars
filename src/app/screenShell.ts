import {
  createGameMenu,
  type GameMenu,
  type GameMenuOptions,
} from "../ui/gameMenu";
import { ABOUT } from "./about";
import type { ArcId, VariantId } from "./arcs";
import { restartRequest, screenAfterWeek } from "./arcModel";
import { restartCoach, setCoachOn, type CoachState } from "./coachModel";
import { facilitator, resetForNewPlayer } from "./facilitator";
import {
  escapeAction,
  type EscapeAction,
  type MenuItem,
  withCoachItems,
} from "./gameMenuModel";
import { backAction } from "./navGuardModel";
import { heldRun } from "./heldRun";
import type { Run } from "./run";
import type { ScreenEnv } from "./screen";
import { sessionOptions } from "./sessionOptions";

/** The part of a keyboard event the shell reads, so tests need no DOM. */
export interface ShellKeyEvent {
  readonly key: string;
  readonly defaultPrevented: boolean;
  preventDefault(): void;
}

/** Anything the shell can free: an object with `dispose()`, or a plain function. */
export type ShellOwned = { dispose(): void } | (() => void);

/**
 * What a screen fills in to get the game menu. The facilitator block (session, reset, toTitle) is
 * the shell's; a screen never writes it.
 */
export interface ShellMenuConfig {
  /** The two lines under the menu title (see `whereLines`). */
  readonly where: GameMenuOptions["where"];
  /** The arc the menu's confirms speak about (a battle with no run takes it from its arc fight). */
  readonly arc: ArcId;
  /** The items to offer, asked each time the menu opens. */
  readonly items: () => readonly MenuItem[];
  /** What each item but About does. The two start-over items default to doing nothing (a screen that never offers them). */
  readonly on: Partial<GameMenuOptions["on"]> & {
    readonly help: () => void;
  };
  /** A small line under the leave items (a finished summer). */
  readonly leaveNote?: string;
  /** The coach was switched or started over from the menu (a battle redraws its bubble). */
  readonly onCoachChange?: () => void;
}

/** What a screen gives the shell. */
export interface ShellOptions {
  /** The menu config, or null for a screen with no menu. The caller decides; the shell never does. */
  readonly menu: ShellMenuConfig | null;
  /** Something other than the menu or a pick owns Escape (an outcome card, a probe). */
  readonly otherOpen: () => boolean;
  /** A selection or pending choice that Escape cancels first. */
  readonly pick: () => boolean;
  /** A question that must be answered is open: Back leaves everything alone. */
  readonly blocked?: () => boolean;
  /** Help is open: it owns Escape, and Back closes it through `closeHelp`. */
  readonly helpOpen?: () => boolean;
  /** Back closes help. */
  readonly closeHelp?: () => void;
  /** Escape with a pick pending: the screen clears it. */
  readonly onPickCancel: () => void;
  /** An Escape result the shell does not act on (`none`): the screen may still react to it. */
  readonly onOther: (result: EscapeAction) => void;
}

/** What the shell builds things with; tests swap `createMenu` for a fake. */
export interface ShellDeps {
  readonly createMenu: (root: HTMLElement, opts: GameMenuOptions) => GameMenu;
}

export interface ScreenShell {
  /** Aborts first on dispose; pass it to the screen's own listeners. */
  readonly signal: AbortSignal;
  /** The game menu, or null when the screen has none. */
  readonly menu: GameMenu | null;
  /** Registers something to free on dispose (reverse order); returns it. Freed at once after dispose. */
  own<T extends ShellOwned>(thing: T): T;
  /** Runs `fn` once after `ms`, never after dispose. */
  later(fn: () => void, ms: number): void;
  /** Ends the week: `run.next()`, then the screen `screenAfterWeek` names. Needs a run. */
  nextWeek(): void;
  /** One Escape: closes the menu, cancels a pick, opens the menu, or hands the result back. */
  handleEscape(e: ShellKeyEvent): void;
  /** Browser Back: steps back in the menu, closes help, opens the menu, or does nothing. */
  handleBack(): void;
  /** Adds the window keydown for Escape, removed on dispose. The only part that touches the DOM. */
  listen(): void;
  /** Aborts the signal, frees what was owned in reverse, then clears every panel slot and `ui`. */
  dispose(): void;
}

/**
 * The menu every screen gets: the screen's items, the coach items (the shell's, from the app's
 * coach session) and, when facilitator mode is on, the facilitator block.
 */
export function gameMenuOptions(
  env: Pick<ScreenEnv, "go" | "coach">,
  run: Run | null,
  cfg: ShellMenuConfig,
  facilitatorOn: boolean = facilitator.on,
): GameMenuOptions {
  const none = () => {};
  const coachAction = (change: (s: CoachState) => CoachState) => () => {
    env.coach.set(change(env.coach.get()));
    cfg.onCoachChange?.();
  };
  return {
    where: cfg.where,
    leaveNote: cfg.leaveNote,
    arc: cfg.arc,
    // Asked each time the menu opens, so the switch reads the coach as it is then.
    items: () => withCoachItems(cfg.items(), env.coach.get().on),
    on: {
      help: cfg.on.help,
      restartFight: cfg.on.restartFight ?? none,
      restartSummer: cfg.on.restartSummer ?? none,
      coachOff: coachAction((s) => setCoachOn(s, false)),
      coachOn: coachAction((s) => setCoachOn(s, true)),
      coachStartOver: coachAction(restartCoach),
      chooseArc: cfg.on.chooseArc ?? none,
      changeDisease: cfg.on.changeDisease ?? none,
    },
    about: ABOUT,
    facilitator: facilitatorOn
      ? {
          session: run ? sessionOptions(run) : undefined,
          // A new player starts with the coach fresh too (storage is cleared with the rest).
          reset: () => {
            const held = resetForNewPlayer();
            coachAction(restartCoach)();
            return held;
          },
          toTitle: () => env.go({ mode: "title" }),
        }
      : undefined,
  };
}

/** The two leave items every play screen does alike. */
export type LeaveActions = Required<
  Pick<ShellMenuConfig["on"], "chooseArc" | "changeDisease">
>;

/** The menu items the life, skin and battle screens do alike. */
export type RunMenuActions = LeaveActions &
  Required<Pick<ShellMenuConfig["on"], "restartSummer">>;

/**
 * Leaving through the menu: log the leave (when there is a run), then go to the arc list for
 * `variant` or to the title. Nothing else, so a finished summer's screen can use it with no
 * start-over items.
 */
export function leaveActions(
  env: Pick<ScreenEnv, "go">,
  run: Run | null,
  variant: VariantId,
): LeaveActions {
  return {
    chooseArc: () => {
      run?.ui("leave", "to the arc list");
      env.go({ mode: "arcs", variant });
    },
    changeDisease: () => {
      run?.ui("leave", "to the title");
      env.go({ mode: "title" });
    },
  };
}

/**
 * The menu actions the life, skin and battle screens share: the leave items, and starting the
 * summer over with its seed and difficulty (`restartRequest`). With no run (an Arc 1 fight)
 * starting over does nothing; the leave items still go, to `variant`.
 */
export function runMenuActions(
  env: Pick<ScreenEnv, "go">,
  run: Run | null,
  variant: VariantId,
): RunMenuActions {
  return {
    // A new run with the same seed, held in place of this one (as the arc picker starts it).
    restartSummer: () => {
      if (!run) return;
      const held = heldRun();
      // A debug campaign starts over as one: as arc play it would replace the summer held meanwhile.
      if (held && held !== run)
        env.go({ mode: "campaign", seed: run.seed, variant: run.variant });
      else env.go(restartRequest(run));
    },
    ...leaveActions(env, run, variant),
  };
}

const PANEL_SLOTS = [
  "coach",
  "fightLabel",
  "status",
  "scroll",
  "bar",
  "dock",
] as const;

/**
 * What the four play screens share: the game menu, Escape and Back, "Next" after a week, and the
 * screen's lifetime. The shell never imports three.js; views are registered as `{ dispose() }`.
 */
export function createScreenShell(
  env: ScreenEnv,
  run: Run | null,
  options: ShellOptions,
  deps: ShellDeps = { createMenu: createGameMenu },
): ScreenShell {
  const ac = new AbortController();
  const owned: ShellOwned[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false;

  const free = (x: ShellOwned) => {
    if (typeof x === "function") x();
    else x.dispose();
  };

  const own = <T extends ShellOwned>(thing: T): T => {
    if (disposed) free(thing);
    else owned.push(thing);
    return thing;
  };

  const menu = options.menu
    ? own(deps.createMenu(env.ui, gameMenuOptions(env, run, options.menu)))
    : null;

  const shell: ScreenShell = {
    signal: ac.signal,
    menu,
    own,
    later(fn, ms) {
      if (disposed) return;
      const id = setTimeout(() => {
        timers.delete(id);
        if (!disposed) fn();
      }, ms);
      timers.add(id);
    },
    nextWeek() {
      if (!run) throw new Error("nextWeek needs a run");
      run.next();
      env.go(screenAfterWeek(run));
    },
    handleEscape(e) {
      if (e.key !== "Escape") return;
      const act = escapeAction({
        hasMenu: menu !== null,
        menuOpen: menu?.isOpen() ?? false,
        otherOpen:
          e.defaultPrevented ||
          options.otherOpen() ||
          (options.helpOpen?.() ?? false),
        pick: options.pick(),
      });
      if (act === "closeMenu") menu?.back();
      else if (act === "openMenu") menu?.open();
      else if (act === "cancelPick") options.onPickCancel();
      else options.onOther(act);
    },
    handleBack() {
      if (!menu) return;
      const act = backAction({
        menuOpen: menu.isOpen(),
        helpOpen: options.helpOpen?.() ?? false,
        blocked: options.blocked?.() ?? false,
      });
      if (act === "openMenu") menu.open();
      else if (act === "closeMenu") menu.back();
      else if (act === "closeHelp") options.closeHelp?.();
    },
    listen() {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") shell.handleEscape(e);
      };
      window.addEventListener("keydown", onKey, { signal: ac.signal });
      own(() => window.removeEventListener("keydown", onKey));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      for (const id of timers) clearTimeout(id);
      timers.clear();
      let failure: { error: unknown } | null = null;
      for (const x of owned.splice(0).reverse()) {
        try {
          free(x);
        } catch (error) {
          failure ??= { error };
        }
      }
      for (const slot of PANEL_SLOTS) env.panels[slot].replaceChildren();
      env.ui.replaceChildren();
      if (failure) throw failure.error;
    },
  };
  return shell;
}
