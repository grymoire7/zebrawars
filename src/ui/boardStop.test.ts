// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BOARD_KEYS_TEXT, BOARD_LABEL, createBoardStop } from "./boardStop";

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
    createBoardStop(canvas, ui);
    expect(canvas.tabIndex).toBe(0);
    expect(canvas.getAttribute("aria-label")).toBe(BOARD_LABEL);
    const id = canvas.getAttribute("aria-describedby")!;
    expect(document.getElementById(id)?.textContent).toBe(BOARD_KEYS_TEXT);
  });

  it("leaves nothing on the canvas for the next screen", () => {
    const before = canvas.outerHTML;
    const stop = createBoardStop(canvas, ui);
    stop.focus();
    expect(document.activeElement).toBe(canvas);
    stop.dispose();
    expect(canvas.outerHTML).toBe(before);
    expect(document.activeElement).not.toBe(canvas);
    expect(ui.children).toHaveLength(0);
  });
});
