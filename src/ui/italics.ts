import { italicNames } from "../sim/germNames";

/** A piece of text, set in italics or not. */
export interface TextRun {
  readonly text: string;
  readonly italic: boolean;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Splits `text` into runs, the germ names in `italicNames` italic and the rest plain. */
export function italicRuns(text: string): TextRun[] {
  // Longest first, so a full name wins over a shorter one it contains.
  const names = [...italicNames()].sort((a, b) => b.length - a.length);
  if (names.length === 0) return text === "" ? [] : [{ text, italic: false }];
  const pattern = new RegExp(`(${names.map(escape).join("|")})`);
  return text
    .split(pattern)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, italic: names.includes(part) }));
}

/** Sets `el`'s text, with germ names in <i>. Its textContent is `text` exactly. */
export function setItalicText(el: HTMLElement, text: string): void {
  el.replaceChildren(
    ...italicRuns(text).map((r) => {
      if (!r.italic) return document.createTextNode(r.text);
      const i = document.createElement("i");
      i.textContent = r.text;
      return i;
    }),
  );
}
