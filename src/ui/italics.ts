import { italicNames } from "../sim/germNames";
import { icon, ICON_NAMES, type IconName } from "./icons";

/** A piece of text, set in italics or not, or a picture. */
export interface TextRun {
  /** "" for a picture: a line's runs joined are what it says without its pictures. */
  readonly text: string;
  readonly italic: boolean;
  /** The picture to draw here. */
  readonly icon?: IconName;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const ICON_TOKENS = new Map<string, IconName>(
  ICON_NAMES.map((name) => [`[${name}]`, name]),
);

let names: readonly string[] | null = null;
let pattern: RegExp | null = null;

/**
 * Splits `text` into runs: the germ names in `italicNames` italic, each picture named in brackets
 * ("swarm[swarm]", straight after its word) an icon run, and the rest plain.
 */
export function italicRuns(text: string): TextRun[] {
  if (names === null || pattern === null) {
    // Longest first, so a full name wins over a shorter one it contains.
    names = [...italicNames()].sort((a, b) => b.length - a.length);
    const parts = [...ICON_TOKENS.keys(), ...names];
    pattern = new RegExp(`(${parts.map(escape).join("|")})`);
  }
  const known = names;
  return text
    .split(pattern)
    .filter((part) => part !== "")
    .map((part) => {
      const name = ICON_TOKENS.get(part);
      return name
        ? { text: "", italic: false, icon: name }
        : { text: part, italic: known.includes(part) };
    });
}

/** What `text` says without its pictures: the text content it has on screen. */
export const plainText = (text: string): string =>
  italicRuns(text)
    .map((r) => r.text)
    .join("");

/** A run of words as a DOM node. */
function wordNode(text: string, italic: boolean): Node {
  if (!italic) return document.createTextNode(text);
  const i = document.createElement("i");
  i.textContent = text;
  return i;
}

/**
 * `text` as DOM nodes, germ names in <i> and pictures as icons: for appending after other children.
 * A picture shares a no-wrap span with the word before it and any punctuation after it, since a
 * line may otherwise break on either side of a picture.
 */
export function italicNodes(text: string): Node[] {
  const nodes: Node[] = [];
  /** The no-wrap span of the word or picture just added, still open to what follows it. */
  let open: HTMLElement | null = null;
  const openSpan = (): HTMLElement => {
    const span = document.createElement("span");
    span.className = "zw-icon-word";
    nodes.push(span);
    return span;
  };
  const runs = italicRuns(text);
  runs.forEach((r, i) => {
    if (r.icon) {
      open ??= openSpan();
      open.append(icon(r.icon));
      return;
    }
    let rest = r.text;
    if (open) {
      const glued = /^\S*/.exec(rest)![0];
      if (glued) open.append(wordNode(glued, r.italic));
      rest = rest.slice(glued.length);
      open = null;
    }
    const word = runs[i + 1]?.icon ? /\S*$/.exec(rest)![0] : "";
    const before = rest.slice(0, rest.length - word.length);
    if (before) nodes.push(wordNode(before, r.italic));
    if (word) {
      open = openSpan();
      open.append(wordNode(word, r.italic));
    }
  });
  return nodes;
}

/**
 * Sets `el`'s text, with germ names in <i> and pictures as icons. Its textContent is
 * plainText(text). DOM text goes through here (italics.test.ts fails on a `.textContent =`
 * anywhere else), or through italicNodes when it is appended after other children; the test cannot
 * see a raw append(text).
 */
export function setItalicText(el: HTMLElement, text: string): void {
  el.replaceChildren(...italicNodes(text));
}
