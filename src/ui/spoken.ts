import { setItalicText } from "./italics";

/** Words only screen readers get. */
export function spokenOnly(text: string): HTMLElement {
  const said = document.createElement("span");
  said.className = "zw-sr-only";
  setItalicText(said, text);
  return said;
}

/**
 * Shows `text` and gives screen readers `spoken` in its place, for a terse line that needs a full
 * sentence. An aria-label cannot do this on a plain span: ARIA allows none without a role.
 */
export function setSpokenText(
  el: HTMLElement,
  text: string,
  spoken: string,
): void {
  const shown = document.createElement("span");
  shown.setAttribute("aria-hidden", "true");
  setItalicText(shown, text);
  el.replaceChildren(shown, spokenOnly(spoken));
}
