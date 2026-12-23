import { setItalicText } from "./italics";

/** The hidden tab that brings an over-the-board card back after looking at the board (`.zw-tab`). */
export function createCardTab(
  label: string,
  onClick: () => void,
): HTMLButtonElement {
  const tab = document.createElement("button");
  tab.type = "button";
  tab.className = "zw-btn zw-btn--touch zw-btn--go zw-tab";
  tab.style.display = "none";
  setItalicText(tab, label);
  tab.addEventListener("click", onClick);
  return tab;
}
