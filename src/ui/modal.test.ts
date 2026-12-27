// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ABOUT } from "../app/about";
import { skirmishFromBattle } from "../sim/skirmish";
import { createGameMenu } from "./gameMenu";
import { createHelp } from "./help";
import { createInterlude } from "./interlude";
import { createMenu } from "./menu";
import { holdModal, onBoardFreed, releaseModal } from "./modal";
import { createOutcomeOverlay, OUTCOME_BUTTONS } from "./outcome";
import { createProbe, SKIP_LABEL } from "./probe";

let app: HTMLElement;
let ui: HTMLElement;
/** A control behind the cards, as on the side panel. */
let behind: HTMLButtonElement;

beforeEach(() => {
  ui = document.createElement("div");
  ui.id = "ui";
  app = document.createElement("div");
  app.id = "app";
  behind = document.createElement("button");
  app.append(behind);
  document.body.append(ui, app);
});
afterEach(() => document.body.replaceChildren());

const press = (label: string) =>
  [...ui.querySelectorAll("button")]
    .find((b) => b.textContent === label)!
    .click();
const escape = () =>
  window.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
  );

describe("the board and side panel behind a card", () => {
  it("stay inert until every card that holds them is closed", () => {
    const [a, b] = [0, 1].map(() => document.createElement("div"));
    holdModal(a);
    holdModal(b);
    releaseModal(a);
    expect(app.inert).toBe(true);
    releaseModal(b);
    expect(app.inert).toBe(false);
  });

  it("count one card once, however often it holds", () => {
    const a = document.createElement("div");
    holdModal(a);
    holdModal(a);
    releaseModal(a);
    expect(app.inert).toBe(false);
  });

  it("tell a listener once the last card is closed, after it has put focus back", async () => {
    const freed = vi.fn();
    const stop = onBoardFreed(freed);
    const [a, b] = [0, 1].map(() => document.createElement("div"));
    holdModal(a);
    holdModal(b);
    releaseModal(a);
    await Promise.resolve();
    expect(freed).not.toHaveBeenCalled();
    releaseModal(b);
    expect(freed).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(freed).toHaveBeenCalledTimes(1);
    releaseModal(b); // held nothing
    await Promise.resolve();
    expect(freed).toHaveBeenCalledTimes(1);
    stop();
  });

  it("leave the overlays usable", () => {
    const a = document.createElement("div");
    holdModal(a);
    expect(ui.inert).toBe(false);
    releaseModal(a);
  });
});

const LOOK = "Look";
const SHOW = "Show";
const outcome = () => {
  const ac = new AbortController();
  const noop = () => {};
  const overlay = createOutcomeOverlay(
    ui,
    { onPlayAgain: noop, onNewSeed: noop, onReplay: noop },
    ac.signal,
  );
  const result = skirmishFromBattle({
    grade: "cleared",
    backupReasons: [],
    freeGerms: 0,
    reservoirs: [],
    tissue: { health: 90, max: 100, lost: 10 },
    energy: 6,
    turnsPlayed: 3,
  });
  return {
    open: () => overlay.showSkirmish(result),
    close: () => overlay.hide(),
    dispose: () => ac.abort(),
  };
};
const storyCard = () => {
  const menu = createMenu(ui);
  return {
    open: () =>
      menu.show({ title: "T", overBoard: { look: LOOK, show: SHOW } }),
    close: () => menu.hide(),
    dispose: () => menu.dispose(),
  };
};
const gameMenu = () => {
  const none = vi.fn();
  return createGameMenu(ui, {
    where: { line: "Week 1 of 2", sub: "XL" },
    arc: "summer",
    items: () => ["help"],
    on: {
      help: none,
      restartFight: none,
      restartSummer: none,
      coachOff: none,
      coachOn: none,
      coachStartOver: none,
      chooseArc: none,
      changeDisease: none,
    },
    about: ABOUT,
  });
};
const probe = () => {
  const p = createProbe(ui);
  return {
    open: () => p.ask(2, () => {}),
    close: () => press(SKIP_LABEL),
    dispose: () => p.dispose(),
  };
};
const interlude = () => {
  const card = createInterlude(ui);
  return {
    open: () => card.show({ title: "T", buttons: [] }),
    dispose: () => card.dispose(),
  };
};
/** Every card that covers the board: how it opens and closes, and how its screen disposes it. */
const CARDS: Record<
  string,
  () => { open(): void; close?(): void; dispose(): void }
> = {
  "How to play": () => createHelp(ui),
  "the game menu": gameMenu,
  "the outcome card": outcome,
  "a menu card": storyCard,
  "an interlude": interlude,
  "the probe": probe,
};

for (const [name, create] of Object.entries(CARDS))
  describe(name, () => {
    it("makes the board inert only while it is open", () => {
      const card = create();
      expect(app.inert).toBe(false);
      card.open();
      expect(app.inert).toBe(true);
      if (card.close) {
        card.close();
        expect(app.inert).toBe(false);
      }
      card.dispose();
    });

    it("releases the board when its screen is disposed", () => {
      const card = create();
      card.open();
      card.dispose();
      expect(app.inert).toBe(false);
    });
  });

describe("looking at the board", () => {
  for (const [name, create, look, show] of [
    [
      "the outcome card",
      outcome,
      OUTCOME_BUTTONS.peek,
      OUTCOME_BUTTONS.showResults,
    ],
    ["a menu card", storyCard, LOOK, SHOW],
  ] as const)
    it(`${name} releases the board, and takes it again when it comes back`, () => {
      const card = create();
      card.open();
      press(look);
      expect(app.inert).toBe(false);
      press(show);
      expect(app.inert).toBe(true);
      card.dispose();
    });
});

describe("closing a dialog", () => {
  for (const [name, create] of [
    ["How to play", () => createHelp(ui)],
    ["the game menu", gameMenu],
  ] as const)
    it(`${name} returns focus to a control behind it, usable again by then`, () => {
      const card = create();
      behind.focus();
      card.open();
      expect(document.activeElement).not.toBe(behind);
      // A browser refuses focus inside an inert part; happy-dom does not, so look at the moment.
      let inertAtFocus: boolean | null = null;
      behind.addEventListener("focus", () => (inertAtFocus = app.inert));
      card.close();
      expect(document.activeElement).toBe(behind);
      expect(inertAtFocus).toBe(false);
      card.dispose();
    });
});

describe("closing a dialog after a card opened under it", () => {
  // Playback runs on under How to play and the menu, so the fight can end there.
  for (const [name, create] of [
    ["How to play", () => createHelp(ui)],
    ["the game menu", gameMenu],
  ] as const)
    it(`${name} moves focus to that card, not to the board it covers`, () => {
      const dialog = create();
      const card = outcome();
      behind.focus();
      dialog.open();
      const inDialog = document.activeElement as HTMLElement;
      card.open();
      const opened = document.activeElement;
      inDialog.focus();
      dialog.close();
      expect(app.inert).toBe(true);
      expect(document.activeElement).toBe(opened);
      dialog.dispose();
      card.dispose();
    });
});

describe("Escape on the probe", () => {
  it("skips the question, and keeps the key from what is behind", () => {
    const p = createProbe(ui);
    const done = vi.fn();
    p.ask(2, done);
    // dispatchEvent is false when a listener called preventDefault.
    expect(escape()).toBe(false);
    expect(done.mock.calls).toEqual([[null]]);
    expect(p.isOpen()).toBe(false);
    p.dispose();
  });

  it("does nothing when no question is open, or after dispose", () => {
    const p = createProbe(ui);
    expect(escape()).toBe(true);
    const done = vi.fn();
    p.ask(2, done);
    p.dispose();
    expect(escape()).toBe(true);
    expect(done).not.toHaveBeenCalled();
  });

  it("leaves an Escape that closed a dialog over it alone", () => {
    const help = createHelp(ui);
    const p = createProbe(ui);
    p.ask(2, () => {});
    help.open();
    escape();
    expect(help.isOpen()).toBe(false);
    expect(p.isOpen()).toBe(true);
    help.dispose();
    p.dispose();
  });
});
