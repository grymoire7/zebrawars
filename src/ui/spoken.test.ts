// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { setSpokenText } from "./spoken";

describe("setSpokenText", () => {
  it("shows one text and gives screen readers the other, with no aria-label", () => {
    const e = document.createElement("span");
    setSpokenText(e, "Next: nothing", "No more germs are due to arrive.");
    const [shown, said] = [...e.children];
    expect(shown!.textContent).toBe("Next: nothing");
    expect(shown!.getAttribute("aria-hidden")).toBe("true");
    expect(said!.textContent).toBe("No more germs are due to arrive.");
    expect(said!.className).toBe("zw-sr-only");
    expect(e.hasAttribute("aria-label")).toBe(false);
  });
});
