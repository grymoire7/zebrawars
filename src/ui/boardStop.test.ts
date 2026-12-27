// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBoardStop } from "./boardStop";

const WORDS = { label: "Some board", keys: "What its keys do." };

let canvas: HTMLCanvasElement;
let ui: HTMLElement;
beforeEach(() => {
  canvas = document.createElement("canvas");
  ui = document.createElement("div");
  document.body.append(ui, canvas);
});
afterEach(() => document.body.replaceChildren());

describe("the board as a Tab stop", () => {
  it("is one stop with a name and a description of its keys", () => {
    createBoardStop(canvas, ui, WORDS);
    expect(canvas.tabIndex).toBe(0);
    expect(canvas.getAttribute("aria-label")).toBe(WORDS.label);
    const id = canvas.getAttribute("aria-describedby")!;
    expect(document.getElementById(id)?.textContent).toBe(WORDS.keys);
  });

  it("leaves nothing on the canvas for the next screen", () => {
    const before = canvas.outerHTML;
    const stop = createBoardStop(canvas, ui, WORDS);
    stop.focus();
    expect(document.activeElement).toBe(canvas);
    stop.dispose();
    expect(canvas.outerHTML).toBe(before);
    expect(document.activeElement).not.toBe(canvas);
    expect(ui.children).toHaveLength(0);
  });

  it("a pointer press does not focus it, and takes focus off a control, until disposed", () => {
    const button = document.createElement("button");
    ui.append(button);
    const press = () => {
      button.focus();
      const e = new MouseEvent("mousedown", { cancelable: true });
      canvas.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const stop = createBoardStop(canvas, ui, WORDS);
    expect(press()).toBe(true);
    expect(document.activeElement).toBe(document.body);
    stop.dispose();
    expect(press()).toBe(false);
    expect(document.activeElement).toBe(button);
  });
});
