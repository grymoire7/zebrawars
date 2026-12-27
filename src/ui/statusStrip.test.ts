// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createStatusStrip, type StatusCell } from "./statusStrip";

const cell = (over: Partial<StatusCell> = {}): StatusCell => ({
  id: "medication",
  label: "Medication",
  short: "Meds",
  value: "3/3",
  state: "full",
  showState: false,
  bar: null,
  color: "med",
  explain: "Doses taken over the last 3 days.",
  ...over,
});

function button(c: StatusCell): HTMLButtonElement {
  const mount = document.createElement("div");
  createStatusStrip(mount).update({ cells: [c] });
  return mount.querySelector("button")!;
}

/** What the button is called when `hidden` is the label the layout does not show. */
function nameWithout(b: HTMLButtonElement, hidden: string): string {
  // An aria-label would replace the words on screen, whichever of them the layout shows.
  expect(b.hasAttribute("aria-label")).toBe(false);
  const copy = b.cloneNode(true) as HTMLElement;
  copy.querySelector(hidden)?.remove();
  return copy.textContent;
}

describe("a status cell's accessible name (#127)", () => {
  it("starts with the words on screen, whichever label the layout shows", () => {
    const b = button(cell());
    expect(nameWithout(b, ".zw-label-short")).toBe(
      "Medication 3/3, full. Doses taken over the last 3 days.",
    );
    expect(nameWithout(b, ".zw-label-full")).toBe(
      "Meds 3/3, full. Doses taken over the last 3 days.",
    );
  });

  it("does not say a state word twice when the cell prints it", () => {
    const b = button(cell({ short: undefined, showState: true }));
    expect(b.textContent).toBe(
      "Medication 3/3 full. Doses taken over the last 3 days.",
    );
  });
});
