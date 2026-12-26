import type { GermKindId } from "../sim/germs";
import { icon } from "./icons";
import { setItalicText } from "./italics";

/** The small picture that leads a line: an emoji, a pie filled to a share (0..1), or germs. */
export type TileIcon =
  | { readonly emoji: string }
  | { readonly pie: number }
  | { readonly germs: readonly GermKindId[] };

/** One short line of a week, read at a glance. */
export interface WeekTileLine {
  readonly icon: TileIcon;
  /** What the picture stands for, for screen readers. */
  readonly label: string;
  readonly text: string;
  /** A bar before the text, filled to `share` (0..1). */
  readonly meter?: { readonly share: number; readonly tone: "goal" | "tissue" };
}

export interface WeekTile {
  readonly head: string;
  readonly total: number;
  readonly lines: readonly WeekTileLine[];
}

export interface ScoreBadge {
  readonly text: string;
  /** Something to celebrate, so it stands out. */
  readonly isNew: boolean;
}

/** One side of the total, named in its colour under the bar. */
export interface ScoreSide {
  readonly label: string;
  readonly value: number;
  readonly caption: string;
}

/** A row of the details table; `group` marks a total, in that side's colour. */
export interface ScoreRow {
  readonly label: string;
  readonly values: readonly number[];
  readonly group?: "choices" | "outcome";
}

/** The finished campaign at a glance; the score's parts wait behind a button. */
export interface SummaryCardModel {
  readonly goals: {
    readonly met: number;
    readonly of: number;
    readonly text: string;
  };
  readonly closing: string;
  readonly weeks: readonly WeekTile[];
  readonly score: {
    /** Names the total for screen readers. */
    readonly label: string;
    readonly total: number;
    readonly badges: readonly ScoreBadge[];
    readonly choices: ScoreSide;
    readonly outcome: ScoreSide;
  };
  readonly details: {
    /** The details' title, and the label of the button that opens them. */
    readonly title: string;
    readonly back: string;
    readonly weeks: readonly string[];
    readonly rows: readonly ScoreRow[];
    readonly note: string;
  };
}

export interface InterludeButton {
  readonly label: string;
  /** `go` is the main action, `quiet` the least of them. */
  readonly tone?: "go" | "quiet";
  readonly onClick: () => void;
}

export interface InterludeModel {
  readonly title: string;
  /** A small marker under the title (the epilogue's draft note). */
  readonly tag?: string;
  readonly paragraphs?: readonly string[];
  readonly summary?: SummaryCardModel;
  /** Always in view, under whatever scrolls. */
  readonly buttons: readonly InterludeButton[];
}

export interface Interlude {
  show(model: InterludeModel): void;
  dispose(): void;
}

// Styles are classes in src/theme/styles.css ("Interlude cards").
const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text?: string,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) setItalicText(e, text);
  return e;
};

const hidden = <T extends Element>(e: T): T => {
  e.setAttribute("aria-hidden", "true");
  return e;
};

function iconView(i: TileIcon): HTMLElement {
  const box = hidden(el("span", "zw-int-icon"));
  if ("emoji" in i) setItalicText(box, i.emoji);
  else if ("germs" in i) box.append(...i.germs.map(icon));
  else {
    const pie = el("span", "zw-int-pie");
    pie.style.setProperty("--share", String(i.pie));
    box.append(pie);
  }
  return box;
}

function lineView(l: WeekTileLine): HTMLElement {
  const row = el("li", "zw-int-line");
  row.append(iconView(l.icon), el("span", "zw-sr-only", `${l.label}: `));
  if (l.meter) {
    const meter = hidden(
      el("span", `zw-int-meter zw-int-meter--${l.meter.tone}`),
    );
    meter.style.setProperty("--share", String(l.meter.share));
    row.append(meter);
  }
  row.append(el("span", "", l.text));
  return row;
}

function weekView(w: WeekTile): HTMLElement {
  const box = el("section", "zw-int-box");
  const head = el("h3", "zw-int-weekhead");
  head.append(el("span", "", w.head), el("span", "", String(w.total)));
  const lines = el("ul", "zw-int-lines");
  lines.append(...w.lines.map(lineView));
  box.append(head, lines);
  return box;
}

function scoreView(s: SummaryCardModel["score"]): HTMLElement {
  const box = el("section", "zw-int-box");
  const top = el("div", "zw-int-scoretop");
  top.append(
    el("span", "zw-sr-only", `${s.label}: `),
    el("span", "zw-int-total", String(s.total)),
    ...s.badges.map((b) =>
      el(
        "span",
        "zw-int-badge" + (b.isNew ? " zw-int-badge--new" : ""),
        b.text,
      ),
    ),
  );
  const bar = hidden(el("div", "zw-int-split"));
  const sides = el("div", "zw-int-sides");
  for (const [name, side] of [
    ["choices", s.choices],
    ["outcome", s.outcome],
  ] as const) {
    const part = el("span", `zw-int-part zw-int-part--${name}`);
    part.style.flexGrow = String(side.value);
    bar.append(part);
    const text = el("div");
    text.append(
      el(
        "div",
        `zw-int-side zw-int-side--${name}`,
        `${side.label} ${side.value}`,
      ),
      el("div", "zw-int-caption", side.caption),
    );
    sides.append(text);
  }
  box.append(top, bar, sides);
  return box;
}

function detailsTable(d: SummaryCardModel["details"]): HTMLElement {
  const table = el("table", "zw-int-table");
  const headRow = table.createTHead().insertRow();
  headRow.append(el("td"));
  for (const w of d.weeks) {
    const th = el("th", "", w);
    th.scope = "col";
    headRow.append(th);
  }
  const body = table.createTBody();
  for (const r of d.rows) {
    const row = body.insertRow();
    if (r.group) row.className = `zw-int-side zw-int-side--${r.group}`;
    const th = el("th", "", r.label);
    th.scope = "row";
    row.append(th, ...r.values.map((v) => el("td", "", String(v))));
  }
  return table;
}

function goalsView(g: SummaryCardModel["goals"]): HTMLElement {
  const box = el("div", "zw-int-goals");
  const stars = "★".repeat(g.met) + "☆".repeat(Math.max(0, g.of - g.met));
  box.append(hidden(el("span", "", stars)), el("span", "", g.text));
  return box;
}

/**
 * A calm card over the body view: the campaign summary and the epilogue. Its buttons are pinned
 * under the part that scrolls, so they are in view however long the card is (#26).
 */
export function createInterlude(root: HTMLElement): Interlude {
  const backdrop = el("div", "zw-dialog zw-int");
  backdrop.style.display = "none";
  const card = el("div", "zw-dialog-card zw-int-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "interlude-title");
  backdrop.append(card);
  root.append(backdrop);
  // A press beside the card must not take the focus, and with it Escape and the scroll keys, away.
  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) e.preventDefault();
  });
  // Takes the focus when a card opens, so the arrow and page keys scroll it at once.
  const body = el("div", "zw-int-body");
  body.tabIndex = -1;
  const foot = el("div", "zw-int-foot");
  card.append(body, foot);
  /** Leaves the score details; null while the card itself is up. */
  let leaveDetails: (() => void) | null = null;
  card.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !leaveDetails) return;
    e.preventDefault();
    leaveDetails();
  });

  const titleView = (text: string) => {
    const title = el("h2", "zw-int-title", text);
    title.id = "interlude-title";
    return title;
  };
  const fill = (
    content: readonly HTMLElement[],
    buttons: readonly InterludeButton[],
  ) => {
    body.replaceChildren(...content);
    body.scrollTop = 0;
    foot.replaceChildren();
    for (const b of buttons) {
      const btn = el(
        "button",
        "zw-btn zw-btn--touch zw-int-btn" +
          (b.tone ? ` zw-btn--${b.tone}` : ""),
        b.label,
      );
      btn.type = "button";
      btn.addEventListener("click", b.onClick);
      foot.append(btn);
    }
  };

  const showDetails = (m: InterludeModel, d: SummaryCardModel["details"]) => {
    leaveDetails = () => showCard(m)?.focus();
    fill(
      [titleView(d.title), detailsTable(d), el("p", "zw-int-p", d.note)],
      [{ label: d.back, tone: "go", onClick: leaveDetails }],
    );
    body.focus();
  };

  /** Draws the card; returns the button that opens the score details, if it has one. */
  const showCard = (m: InterludeModel): HTMLButtonElement | null => {
    leaveDetails = null;
    const head = el("div", "zw-int-head");
    head.append(titleView(m.title));
    const content: HTMLElement[] = [head];
    if (m.tag) content.push(el("div", "zw-int-tag", m.tag));
    content.push(...(m.paragraphs ?? []).map((t) => el("p", "zw-int-p", t)));
    let open: HTMLButtonElement | null = null;
    if (m.summary) {
      const s = m.summary;
      head.append(goalsView(s.goals));
      const weeks = el("div", "zw-int-weeks");
      weeks.append(...s.weeks.map(weekView));
      open = el("button", "zw-int-link", s.details.title);
      open.type = "button";
      open.addEventListener("click", () => showDetails(m, s.details));
      content.push(
        el("p", "zw-int-p", s.closing),
        weeks,
        scoreView(s.score),
        open,
      );
    }
    fill(content, m.buttons);
    return open;
  };

  return {
    show(m) {
      showCard(m);
      backdrop.style.display = "flex";
      body.focus();
    },
    dispose: () => backdrop.remove(),
  };
}
