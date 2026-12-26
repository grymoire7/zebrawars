// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ABOUT_COPY } from "./aboutModel";
import { BACK_LABEL } from "./arcModel";
import { MENU_LABELS } from "./gameMenuModel";
import { mountMenu } from "./menuScreens";
import type { Screen, ScreenEnv } from "./screen";

// A version no release has, so a card showing it can only have read it from package.json.
vi.mock("../../package.json", () => ({ version: "0.98.7" }));

describe("About on the title", () => {
  let screen: Screen | null = null;
  afterEach(() => {
    screen?.dispose();
    screen = null;
    document.body.replaceChildren();
  });

  const mount = (mode: "title" | "about") => {
    const ui = document.createElement("div");
    document.body.append(ui);
    const go = vi.fn();
    screen = mountMenu({ ui, go } as unknown as ScreenEnv, { mode });
    const press = (label: string) =>
      [...ui.querySelectorAll("button")]
        .find((b) => b.textContent === label)!
        .click();
    return { ui, go, press, screen };
  };
  const escape = () =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

  it("opens from the title", () => {
    const { go, press } = mount("title");
    press(MENU_LABELS.about);
    expect(go.mock.calls).toEqual([[{ mode: "about" }]]);
  });

  it("shows the version in package.json and what the beta means", () => {
    const { ui } = mount("about");
    expect(ui.textContent).toContain("0.98.7");
    expect(ui.textContent).toContain(ABOUT_COPY.beta);
  });

  it("closes to the title with Back, browser Back and Escape", () => {
    const { go, press, screen } = mount("about");
    press(BACK_LABEL);
    screen.back?.();
    escape();
    expect(go.mock.calls).toEqual(Array(3).fill([{ mode: "title" }]));
  });

  it("stops listening for Escape once it is gone", () => {
    const { go, screen } = mount("about");
    screen.dispose();
    escape();
    expect(go).not.toHaveBeenCalled();
  });

  it("leaves Escape and browser Back alone on the title itself", () => {
    const { go, screen } = mount("title");
    escape();
    expect(go).not.toHaveBeenCalled();
    expect(screen.back).toBeUndefined();
  });
});
