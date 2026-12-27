import type { PaletteName } from "../theme/palette";
import { setItalicText } from "./italics";
import { spokenOnly } from "./spoken";

// The pinned status strip (B1a design, section 2). A pure render from a StatusModel: every cell
// has a word label, a value and a state word, so colour is never the only signal. Tapping a cell
// writes its one-sentence explanation into the line under the strip; tapping again clears it.

/** A meter bar. A solid part up to `solid`, and a ghost part from `solid` up to `ghost`. */
export type StatusBar =
  | {
      readonly kind: "fill";
      /** Fractions of the whole, 0..1. */
      readonly solid: number;
      readonly ghost: number;
      /** A notch at this fraction (the tissue level where backup is called). */
      readonly notch?: number;
    }
  | {
      readonly kind: "segments";
      readonly count: number;
      /** Segment counts, 0..count. */
      readonly solid: number;
      readonly ghost: number;
    };

export interface StatusCell {
  readonly id: string;
  /** The word label, e.g. "Tissue". */
  readonly label: string;
  /** A shorter label for narrow phones (e.g. "Meds"). The accessible name uses the one on screen. */
  readonly short?: string;
  /** The value text, e.g. "18/20". */
  readonly value: string;
  /** The state word, e.g. "healthy". Always in the accessible name. */
  readonly state: string;
  /**
   * Whether the state word is also printed in the cell. Left out (false) when the value and the bar
   * already say it, so a calm cell stays quiet; a cell that needs attention shows its word.
   */
  readonly showState?: boolean;
  readonly bar: StatusBar | null;
  readonly color: PaletteName;
  /** A bar colour (a hex string) that replaces `color`'s, for a bar that shades with risk. */
  readonly barTone?: string;
  /** One plain sentence, shown when the cell is tapped and part of the accessible name. */
  readonly explain: string;
}

export interface StatusModel {
  readonly cells: readonly StatusCell[];
}

export interface StatusStrip {
  update(model: StatusModel): void;
  clear(): void;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** What a cell says after its printed words, for screen readers only. */
const spokenRest = (c: StatusCell): string =>
  `${c.showState === false ? `, ${c.state}` : ""}. ${c.explain}`;

function buildBar(
  bar: StatusBar,
  color: PaletteName,
  barTone?: string,
): HTMLElement {
  const track = document.createElement("div");
  track.className = `zw-bar zw-bar-${bar.kind}`;
  track.setAttribute("aria-hidden", "true");
  // The tone and the fractions come from state, so they go in as custom properties (styles.css).
  track.style.setProperty("--zw-seg", barTone ?? `var(--zw-${color})`);
  const pct = (e: HTMLElement, x: number) =>
    e.style.setProperty("--pct", `${clamp01(x) * 100}%`);
  if (bar.kind === "fill") {
    const ghost = document.createElement("div");
    ghost.className = "zw-bar-ghost";
    pct(ghost, bar.ghost);
    const solid = document.createElement("div");
    solid.className = "zw-bar-solid";
    pct(solid, bar.solid);
    track.append(ghost, solid);
    if (bar.notch !== undefined) {
      const notch = document.createElement("div");
      notch.className = "zw-bar-notch";
      pct(notch, bar.notch);
      track.append(notch);
    }
    return track;
  }
  for (let i = 0; i < bar.count; i++) {
    const seg = document.createElement("span");
    seg.className =
      i < bar.solid
        ? "zw-seg zw-seg-solid"
        : i < bar.ghost
          ? "zw-seg zw-seg-ghost"
          : "zw-seg";
    track.append(seg);
  }
  return track;
}

/** Fills a cell button from its model. Rebuilt in place so focus survives a redraw. */
function fillCell(btn: HTMLButtonElement, c: StatusCell, open: boolean): void {
  const label = document.createElement("span");
  label.className = "zw-cell-label";
  if (c.short) {
    const full = document.createElement("span");
    full.className = "zw-label-full";
    setItalicText(full, c.label);
    const short = document.createElement("span");
    short.className = "zw-label-short";
    setItalicText(short, c.short);
    label.append(full, short);
  } else setItalicText(label, c.label);
  const value = document.createElement("span");
  value.className = "zw-cell-value";
  value.append(c.value);
  if (c.showState !== false) {
    const state = document.createElement("span");
    state.className = "zw-cell-state";
    setItalicText(state, c.state);
    value.append(" ", state);
  }
  // No aria-label: the button's own words are its accessible name, so it always starts with what is
  // on screen, which someone using voice control will say (WCAG 2.5.3, #127).
  value.append(spokenOnly(spokenRest(c)));
  btn.replaceChildren(label, " ", value);
  if (c.bar) btn.append(buildBar(c.bar, c.color, c.barTone));
  btn.setAttribute("aria-pressed", String(open));
}

/** Mounts the strip into `mount` (the #status element). Nothing here touches sim state. */
export function createStatusStrip(mount: HTMLElement): StatusStrip {
  const grid = document.createElement("div");
  grid.className = "zw-status-grid";
  const info = document.createElement("div");
  info.className = "zw-status-info";
  info.setAttribute("aria-live", "polite");
  info.hidden = true;
  mount.replaceChildren(grid, info);

  let model: StatusModel | null = null;
  let openId: string | null = null;
  let ids = "";
  const buttons = new Map<string, HTMLButtonElement>();

  const showInfo = () => {
    const c = model?.cells.find((x) => x.id === openId);
    info.hidden = !c;
    setItalicText(info, c ? c.explain : "");
  };

  const toggle = (id: string) => {
    openId = openId === id ? null : id;
    render();
  };

  function render() {
    if (!model) return;
    const next = model.cells.map((c) => c.id).join();
    if (next !== ids) {
      ids = next;
      buttons.clear();
      grid.replaceChildren();
      for (const c of model.cells) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "zw-cell";
        b.dataset.cell = c.id;
        b.addEventListener("click", () => toggle(c.id));
        buttons.set(c.id, b);
        grid.append(b);
      }
    }
    if (openId && !model.cells.some((c) => c.id === openId)) openId = null;
    grid.dataset.cols = String(model.cells.length);
    for (const c of model.cells) {
      const b = buttons.get(c.id);
      if (b) fillCell(b, c, c.id === openId);
    }
    showInfo();
  }

  return {
    update(m) {
      model = m;
      render();
    },
    clear() {
      model = null;
      ids = "";
      openId = null;
      buttons.clear();
      mount.replaceChildren();
    },
  };
}
