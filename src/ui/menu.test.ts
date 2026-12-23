// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { REPLACE_CONFIRM, TITLE, TITLE_BETA, titleFor } from "../app/arcModel";
import { SKIN_INTRO_OPENER } from "../app/skinModel";
import { acnesName } from "../sim/germNames";
import { createMenu, type Menu, type MenuModel } from "./menu";

/** A question card shaped like the replace-confirm card (`confirmReplace` in menuScreens), safe button first. */
const twoButtonCard = (focusFirstButton: boolean): MenuModel => ({
  title: REPLACE_CONFIRM.title,
  paragraphs: [REPLACE_CONFIRM.text],
  focusFirstButton,
  scene: { wordmark: false },
  buttons: [
    { label: REPLACE_CONFIRM.keep, primary: true, onClick: () => {} },
    { label: REPLACE_CONFIRM.replace, onClick: () => {} },
  ],
});

describe("menu focus", () => {
  let menu: Menu | null = null;
  afterEach(() => {
    menu?.dispose();
    menu = null;
    document.body.replaceChildren();
  });

  const show = (model: MenuModel) => {
    const root = document.createElement("div");
    document.body.append(root);
    menu = createMenu(root);
    menu.show(model);
  };

  it("puts focus on the first (safe) button of a question card", () => {
    show(twoButtonCard(true));
    const focused = document.activeElement;
    expect(focused?.tagName).toBe("BUTTON");
    expect(focused?.textContent).toBe(REPLACE_CONFIRM.keep);
  });

  it("puts focus on the card itself when the card is not a question", () => {
    show(twoButtonCard(false));
    expect(document.activeElement?.getAttribute("role")).toBe("dialog");
  });
});

describe("the logo's Beta sticker", () => {
  afterEach(() => document.body.replaceChildren());

  const logo = (beta: boolean) => {
    const root = document.createElement("div");
    document.body.append(root);
    const menu = createMenu(root);
    menu.show({ title: titleFor(beta), scene: { wordmark: true, beta } });
    const heading = root.querySelector("h1")!;
    const seen = {
      sticker: heading.querySelector(".zs-beta") !== null,
      text: heading.textContent,
    };
    menu.dispose();
    return seen;
  };

  it("shows in a beta, and the heading says so in words", () => {
    expect(logo(true)).toEqual({ sticker: true, text: TITLE_BETA });
  });

  it("is gone after the beta", () => {
    expect(logo(false)).toEqual({ sticker: false, text: TITLE });
  });
});

describe("menu paragraphs", () => {
  afterEach(() => document.body.replaceChildren());
  it("set germ names in italics, keeping the paragraph's text", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const menu = createMenu(root);
    const text = SKIN_INTRO_OPENER(acnesName());
    menu.show({ title: "T", paragraphs: [text], scene: { wordmark: false } });
    const p = [...root.querySelectorAll("p")].find(
      (e) => e.textContent === text,
    );
    expect(p).toBeDefined();
    expect([...p!.querySelectorAll("i")].map((i) => i.textContent)).toEqual([
      acnesName(),
    ]);
    menu.dispose();
  });
});
