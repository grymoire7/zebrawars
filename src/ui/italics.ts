import { italicNames } from "../sim/germNames";

/** A piece of text, set in italics or not. */
export interface TextRun {
  readonly text: string;
  readonly italic: boolean;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let names: readonly string[] | null = null;
let pattern: RegExp | null = null;

/** Splits `text` into runs, the germ names in `italicNames` italic and the rest plain. */
export function italicRuns(text: string): TextRun[] {
  if (names === null) {
    // Longest first, so a full name wins over a shorter one it contains.
    names = [...italicNames()].sort((a, b) => b.length - a.length);
    pattern =
      names.length > 0 ? new RegExp(`(${names.map(escape).join("|")})`) : null;
  }
  if (pattern === null) return text === "" ? [] : [{ text, italic: false }];
  const known = names;
  return text
    .split(pattern)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, italic: known.includes(part) }));
}

/** `text` as DOM nodes, germ names in <i>: for appending after other children. */
export function italicNodes(text: string): Node[] {
  return italicRuns(text).map((r) => {
    if (!r.italic) return document.createTextNode(r.text);
    const i = document.createElement("i");
    i.textContent = r.text;
    return i;
  });
}

/**
 * Sets `el`'s text, with germ names in <i>. Its textContent is `text` exactly. DOM text goes
 * through here (italics.test.ts fails on a `.textContent =` anywhere else), or through
 * italicNodes when it is appended after other children; the test cannot see a raw append(text).
 */
export function setItalicText(el: HTMLElement, text: string): void {
  el.replaceChildren(...italicNodes(text));
}
