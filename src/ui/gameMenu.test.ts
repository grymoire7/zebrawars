// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ABOUT_COPY, aboutCard } from "../app/aboutModel";
import { BACK_LABEL } from "../app/arcModel";
import { KEEP_PLAYING, MENU_LABEL, MENU_LABELS } from "../app/gameMenuModel";
import { createGameMenu, type GameMenu } from "./gameMenu";

const WHERE = { line: "Week 1 of 2", sub: "XL" };
const ABOUT = aboutCard("0.98.7", true);

describe("About in the game menu", () => {
  let menu: GameMenu | null = null;
  afterEach(() => {
    menu?.dispose();
    menu = null;
    document.body.replaceChildren();
  });

  const openAbout = () => {
    const root = document.createElement("div");
    document.body.append(root);
    const none = vi.fn();
    menu = createGameMenu(root, {
      where: WHERE,
      arc: "summer",
      items: () => ["help", "about"],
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
    const button = (label: string) =>
      [...root.querySelectorAll("button")].find((b) => b.textContent === label);
    menu.open();
    button(MENU_LABELS.about)!.click();
    return { root, button, menu };
  };

  it("shows the version and what the beta means, with Back focused", () => {
    const { root } = openAbout();
    expect(root.textContent).toContain("0.98.7");
    expect(root.textContent).toContain(ABOUT_COPY.beta);
    expect(document.activeElement?.textContent).toBe(BACK_LABEL);
  });

  it("is titled About, with none of the menu's own heading, until Back", () => {
    const { root, menu } = openAbout();
    const seen = () =>
      [...root.querySelectorAll<HTMLElement>("h2, p")]
        .filter((e) => !e.hidden)
        .map((e) => e.textContent);
    expect(seen()).toEqual([ABOUT_COPY.title, ...ABOUT.lines]);
    menu.back();
    expect(seen()).toEqual([MENU_LABEL, WHERE.line, WHERE.sub]);
  });

  const waysBack = {
    Back: (m: ReturnType<typeof openAbout>) => m.button(BACK_LABEL)!.click(),
    Escape: () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
    "browser Back": (m: ReturnType<typeof openAbout>) => m.menu.back(),
  };
  for (const [name, goBack] of Object.entries(waysBack))
    it(`${name} returns to the menu, on the About item`, () => {
      const m = openAbout();
      goBack(m);
      expect(m.menu.isOpen()).toBe(true);
      expect(m.root.textContent).not.toContain("0.98.7");
      expect(m.button(KEEP_PLAYING)).toBeDefined();
      expect(document.activeElement).toBe(m.button(MENU_LABELS.about));
    });

  it("a second Escape closes the menu", () => {
    const m = openAbout();
    waysBack.Escape();
    waysBack.Escape();
    expect(m.menu.isOpen()).toBe(false);
  });

  it("the menu opens on its items after being closed from About", () => {
    const m = openAbout();
    m.menu.close();
    m.menu.open();
    expect(m.button(KEEP_PLAYING)).toBeDefined();
    m.menu.back();
    expect(m.menu.isOpen()).toBe(false);
  });
});
