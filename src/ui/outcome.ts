import { germName, germSub } from "../sim/germNames";
import { canReplay, type SkirmishOutcome } from "../sim/skirmish";
import type { BattleGrade, BattleOutcome, BattleStatus } from "../sim/types";
import { createCardTab } from "./cardTab";
import { SHOW_LAST_TURN_LABEL } from "./hud";
import { setItalicText } from "./italics";
import { holdModal, releaseModal } from "./modal";

export interface OutcomeHandlers {
  onPlayAgain(): void;
  onNewSeed(): void;
  onReplay(): void;
  /** Campaign only: on to the next week (or the summary). */
  onNext?(): void;
}

/** Campaign context for the overlay: what carries into next week and what it may mean. */
export interface OutcomeExtra {
  readonly nextLabel: string;
  readonly kept: number;
  readonly dropped: number;
  readonly energyNext: number;
  readonly lastWeek: boolean;
  /** The luck line: the week's odds beside what happened. */
  readonly luck?: string;
  /** "Your plan and your routine were strong": a careful week that was still a hard fight. */
  readonly stillHard?: string;
  /** The "This week" block: Lived, Odds, Fight and Score. */
  readonly week?: readonly { readonly label: string; readonly text: string }[];
}

/** One row of Part B's before and now table. */
export interface CompareRow {
  readonly label: string;
  readonly before: string;
  readonly now: string;
}

/**
 * Arc 1's outcome card: no energy, carry or turns-played lines, the arc's own words instead of
 * the grade summary, and Part A's readings beside Part B's (or one line if Part A was skipped).
 */
export interface ArcCard {
  readonly summary?: string;
  readonly rows: readonly CompareRow[];
  /** Shown when there are no rows. */
  readonly note?: string;
}

/**
 * Which card a full battle ends on. A standalone battle offers play again and a new seed; a
 * campaign week carries its extra and goes Next; an arc's single battle goes Next under the arc's
 * label, with a before-and-now card only in the Arc 1 tutorial.
 */
export type OutcomeCard =
  | { readonly kind: "standalone" }
  | { readonly kind: "week"; readonly extra: OutcomeExtra }
  | { readonly kind: "arc"; readonly label: string; readonly card?: ArcCard };

export interface OutcomeOverlay {
  show(outcome: BattleOutcome, status: BattleStatus, card: OutcomeCard): void;
  /** A skirmish's card: gentle copy, an energy line, never carry rows or reasons. */
  showSkirmish(outcome: SkirmishOutcome, extra?: OutcomeExtra): void;
  hide(): void;
}

export const GRADE: Record<BattleGrade, { title: string; summary: string }> = {
  cleared: {
    title: "All clear",
    summary:
      "Your neutrophils cleared every germ from the board. Nothing is left to carry forward.",
  },
  contained: {
    title: "Contained",
    summary:
      "The germs are held, not gone. Anything sealed away stays with you, so keep an eye on it.",
  },
  neededBackup: {
    title: "Backup arrived",
    summary:
      "This one needed extra help, and help arrived. That is what backup is for.",
  },
};

/** A skirmish ends gently: short, warm, never frightening. */
export const SKIRMISH_COPY = {
  cleared: {
    title: "All quiet",
    summary: "All quiet again. Your body handled it.",
  },
  notCleared: {
    title: "Still stirring",
    summary: "Something is still stirring, you may feel worn out tomorrow.",
  },
} as const;

/** What a skirmish card says and which of its buttons show; pure so it needs no DOM. */
export function skirmishCard(
  outcome: SkirmishOutcome,
  extra?: OutcomeExtra,
): {
  title: string;
  summary: string;
  replay: boolean;
  next: string | undefined;
  stats: string;
} {
  const g = SKIRMISH_COPY[outcome.grade];
  return {
    title: g.title,
    summary: g.summary,
    replay: canReplay(outcome),
    next: extra?.nextLabel,
    stats:
      extra && !extra.lastWeek
        ? START_NEXT(extra.energyNext).trim()
        : ENERGY_LEFT(outcome.energy),
  };
}

export const ENDED = {
  noFreeGerms: "No loose germs were left.",
  maxTurns: "The turns ran out.",
} as const;

/**
 * What a full battle's heading says. A battle that ended because tissue reached the backup line
 * says "Backup arrived." with a kind line; no blame, backup is part of the plan.
 */
export function outcomeHeading(
  grade: BattleGrade,
  reason: BattleStatus["reason"],
): { title: string; summary: string } {
  if (reason === "backup") {
    return {
      title: "Backup arrived.",
      summary:
        "Your care team stepped in, which is exactly what backup is for. You did your part, and this fight is over.",
    };
  }
  return GRADE[grade];
}

export const BACKUP_REASON = {
  tissue: "The tissue was worn down by heat and infection.",
  freeGerms: "Some germs were still loose when the battle ended.",
} as const;

export const TISSUE_LEFT = (health: number, max: number): string =>
  `Tissue ${health} of ${max}`;
export const TISSUE_UNHARMED = " (unharmed)";
export const tissueLost = (lost: number): string => ` (${lost} lost)`;
export const TURNS_PLAYED = (turns: number): string =>
  `. Turns played: ${turns}.`;
export const START_NEXT = (energy: number): string =>
  ` You start next with ${energy} energy.`;
export const ENERGY_LEFT = (energy: number): string =>
  `Energy left: ${energy}.`;

/** What a full battle's card says and shows; pure so it needs no DOM. */
export interface OutcomeCardView {
  title: string;
  summary: string;
  reasons: string[];
  /** The "Carrying forward" rows. */
  showCarryRows: boolean;
  /** The "what that means" box (a campaign week). */
  showMeaning: boolean;
  /** Part B's before and now table. */
  showCompare: boolean;
  /** The Next button's label; undefined when Next is hidden. */
  next: string | undefined;
  again: boolean;
  fresh: boolean;
  replay: boolean;
  stats: { visible: boolean; text: string };
}

export function outcomeCardView(
  outcome: BattleOutcome,
  status: BattleStatus,
  card: OutcomeCard,
): OutcomeCardView {
  const g = outcomeHeading(outcome.grade, status.reason);
  const extra = card.kind === "week" ? card.extra : undefined;
  const arcCard = card.kind === "arc" ? card.card : undefined;
  const reasons = [
    status.reason && status.reason !== "backup" ? ENDED[status.reason] : "",
    ...outcome.backupReasons.map((r) => BACKUP_REASON[r]),
  ].filter(Boolean);
  const { tissue } = outcome;
  const standalone = card.kind === "standalone";
  return {
    title: g.title,
    summary: arcCard?.summary ?? g.summary,
    reasons,
    showCarryRows: !arcCard,
    showMeaning: !!extra,
    showCompare: !!arcCard,
    next:
      card.kind === "week"
        ? card.extra.nextLabel
        : card.kind === "arc"
          ? card.label
          : undefined,
    again: standalone,
    fresh: standalone,
    replay: true,
    stats: {
      visible: !arcCard,
      text:
        TISSUE_LEFT(tissue.health, tissue.max) +
        (tissue.lost > 0 ? tissueLost(tissue.lost) : TISSUE_UNHARMED) +
        TURNS_PLAYED(outcome.turnsPlayed) +
        (extra && !extra.lastWeek
          ? START_NEXT(extra.energyNext)
          : ` ${ENERGY_LEFT(outcome.energy)}`),
    },
  };
}

/** The overlay's button labels; Next takes its label from the card. */
export const OUTCOME_BUTTONS = {
  again: "Play again (same seed)",
  fresh: "New seed",
  replay: SHOW_LAST_TURN_LABEL,
  peek: "Look at the board",
  next: "Next",
  showResults: "Show results",
} as const;

/** The "Carrying forward" rows: one per reservoir, naming where it is held. */
export const CARRY = {
  head: "Carrying forward",
  none: "Carrying forward: nothing.",
  where: {
    swarm: "still carried by a swarm",
    granuloma: "walled off in a granuloma",
    hidden: "a hidden germ, not yet found",
  },
} as const;

/** The "what that means" box under a campaign week's carry rows. */
export const MEANING = {
  clearNext: "Nothing is left over, so next week starts clear.",
  clearLast: "Nothing is left over to carry forward.",
  rideAlong: (kept: number, lastWeek: boolean): string =>
    `${kept} will ride along into ${lastWeek ? "the days after" : "next week"}, hidden again.`,
  symptoms:
    "What that means: they may show up as symptoms, like a low fever, a sore spot, or feeling tired. If you notice one, the doctor can take a look.",
  settle: (dropped: number): string => `${dropped} more settle on their own.`,
} as const;

/** Part B's before and now table's column heads. */
export const COMPARE_HEAD = { before: "Before", now: "Now" } as const;

export const WEEK_HEAD = "This week";

/** Calls `fn` on an unhandled Escape (not `defaultPrevented`); the listener goes away when `signal` aborts. */
export function onEscape(
  target: EventTarget,
  fn: () => void,
  signal?: AbortSignal,
): void {
  target.addEventListener(
    "keydown",
    (e) => {
      if ((e as KeyboardEvent).key === "Escape" && !e.defaultPrevented) fn();
    },
    { signal },
  );
}

/** `signal` removes the Escape listener and lets go of the board when the screen is disposed. */
export function createOutcomeOverlay(
  root: HTMLElement,
  handlers: OutcomeHandlers,
  signal?: AbortSignal,
): OutcomeOverlay {
  // Styles are classes in src/theme/styles.css ("Outcome card"); only display toggles stay inline.
  const el = (tag: string, className: string) => {
    const e = document.createElement(tag);
    e.className = className;
    return e;
  };
  const backdrop = el("div", "zw-dialog");
  backdrop.style.display = "none";

  const card = el("div", "zw-dialog-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "outcome-title");
  card.tabIndex = -1;

  const title = el("h2", "zw-out-title");
  title.id = "outcome-title";
  const summary = el("p", "zw-out-p");
  const reasons = el("ul", "zw-out-list");
  const carry = document.createElement("div");
  const compare = document.createElement("div");
  const stats = el("p", "zw-out-p");
  const luck = el("p", "zw-out-p");
  const weekHead = el("div", "zw-out-weekhead");
  setItalicText(weekHead, WEEK_HEAD);
  const week = el("div", "zw-out-box");

  const buttons = el("div", "zw-out-buttons");
  const button = (text: string, onClick: () => void, primary = false) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className =
      "zw-btn zw-btn--touch zw-out-btn" +
      (primary ? " zw-btn--go zw-out-btn--go" : "");
    setItalicText(b, text);
    b.addEventListener("click", onClick);
    return b;
  };
  const again = button(OUTCOME_BUTTONS.again, handlers.onPlayAgain, true);
  const fresh = button(OUTCOME_BUTTONS.fresh, handlers.onNewSeed);
  const replay = button(OUTCOME_BUTTONS.replay, handlers.onReplay);
  const peek = button(OUTCOME_BUTTONS.peek, () => setCollapsed(true));
  const next = button(OUTCOME_BUTTONS.next, () => handlers.onNext?.(), true);
  buttons.append(next, again, fresh, replay, peek);
  card.append(
    title,
    summary,
    luck,
    reasons,
    compare,
    carry,
    stats,
    week,
    buttons,
  );
  backdrop.append(card);

  // A small tab to bring the card back after looking at the final board.
  const tab = createCardTab(OUTCOME_BUTTONS.showResults, () =>
    setCollapsed(false),
  );
  root.append(backdrop, tab);

  /** Fills a section, hiding it when empty: an empty child would still take a gap in the card's column. */
  const section = (el: HTMLElement, children: Node[] = []) => {
    el.replaceChildren(...children);
    el.style.display = children.length > 0 ? "" : "none";
  };

  let open = false;
  function setCollapsed(collapsed: boolean) {
    backdrop.style.display = open && !collapsed ? "flex" : "none";
    tab.style.display = open && collapsed ? "" : "none";
    if (open && !collapsed) holdModal(backdrop);
    else releaseModal(backdrop);
    if (open && !collapsed) card.focus();
    else if (open) tab.focus();
  }

  signal?.addEventListener("abort", () => releaseModal(backdrop));

  // A tap outside the card looks at the board, like Escape.
  backdrop.addEventListener("pointerdown", (e) => {
    if (e.target === backdrop && open) setCollapsed(true);
  });

  onEscape(
    window,
    () => {
      if (open) setCollapsed(true);
    },
    signal,
  );

  const meaning = (extra: OutcomeExtra) => {
    const box = el("div", "zw-out-box zw-out-meaning");
    if (extra.kept === 0) {
      setItalicText(
        box,
        extra.lastWeek ? MEANING.clearLast : MEANING.clearNext,
      );
      return box;
    }
    const lines = [
      MEANING.rideAlong(extra.kept, extra.lastWeek),
      MEANING.symptoms,
    ];
    if (extra.dropped > 0) lines.push(MEANING.settle(extra.dropped));
    box.replaceChildren(
      ...lines.map((t) => {
        const p = document.createElement("div");
        setItalicText(p, t);
        return p;
      }),
    );
    return box;
  };

  const rows = (outcome: BattleOutcome) => {
    const head = el("div", "zw-out-carryhead");
    if (outcome.reservoirs.length === 0) {
      setItalicText(head, CARRY.none);
      return [head];
    }
    setItalicText(head, CARRY.head);
    const list = el("ul", "zw-out-list");
    for (const r of outcome.reservoirs) {
      const li = document.createElement("li");
      setItalicText(
        li,
        `${germName(r.kind)}, size ${r.size}: ${CARRY.where[r.source]}`,
      );
      const sub = el("div", "zw-out-sub");
      setItalicText(sub, germSub(r.kind));
      li.append(sub);
      list.append(li);
    }
    return [head, list];
  };

  const table = (card: ArcCard) => {
    if (card.rows.length === 0) {
      const p = el("p", "zw-out-p");
      setItalicText(p, card.note ?? "");
      return [p];
    }
    const t = el("table", "zw-out-table");
    const cell = (tag: "th" | "td", text: string) => {
      const c = document.createElement(tag);
      setItalicText(c, text);
      return c;
    };
    const head = document.createElement("tr");
    head.append(
      cell("th", ""),
      cell("th", COMPARE_HEAD.before),
      cell("th", COMPARE_HEAD.now),
    );
    t.append(
      head,
      ...card.rows.map((r) => {
        const tr = document.createElement("tr");
        tr.append(cell("th", r.label), cell("td", r.before), cell("td", r.now));
        return tr;
      }),
    );
    return [t];
  };

  const fill = (extra?: OutcomeExtra) => {
    setItalicText(
      luck,
      [extra?.luck, extra?.stillHard].filter(Boolean).join(" "),
    );
    luck.style.display = luck.textContent ? "" : "none";
    week.replaceChildren(
      ...(extra?.week
        ? [
            weekHead,
            ...extra.week.map((r) => {
              const row = el("div", "zw-out-row");
              const label = el("span", "zw-out-label");
              setItalicText(label, r.label);
              const text = el("span", "zw-out-text");
              setItalicText(text, r.text);
              row.append(label, text);
              return row;
            }),
          ]
        : []),
    );
    week.style.display = extra?.week ? "" : "none";
    open = true;
    setCollapsed(false);
  };

  return {
    show(outcome, status, card) {
      const v = outcomeCardView(outcome, status, card);
      const extra = card.kind === "week" ? card.extra : undefined;
      const arcCard = card.kind === "arc" ? card.card : undefined;
      setItalicText(title, v.title);
      setItalicText(summary, v.summary);
      section(compare, v.showCompare && arcCard ? table(arcCard) : []);
      section(
        reasons,
        v.reasons.map((t) => {
          const li = document.createElement("li");
          setItalicText(li, t);
          return li;
        }),
      );
      section(carry, [
        ...(v.showCarryRows ? rows(outcome) : []),
        ...(v.showMeaning && extra ? [meaning(extra)] : []),
      ]);
      next.style.display = v.next !== undefined ? "" : "none";
      again.style.display = v.again ? "" : "none";
      fresh.style.display = v.fresh ? "" : "none";
      replay.style.display = v.replay ? "" : "none";
      if (v.next !== undefined) setItalicText(next, v.next);
      stats.style.display = v.stats.visible ? "" : "none";
      setItalicText(stats, v.stats.text);
      fill(extra);
    },
    showSkirmish(outcome, extra) {
      const c = skirmishCard(outcome, extra);
      setItalicText(title, c.title);
      setItalicText(summary, c.summary);
      section(compare);
      section(reasons);
      section(carry);
      next.style.display = extra ? "" : "none";
      again.style.display = extra ? "none" : "";
      fresh.style.display = extra ? "none" : "";
      replay.style.display = c.replay ? "" : "none";
      if (c.next !== undefined) setItalicText(next, c.next);
      stats.style.display = "";
      setItalicText(stats, c.stats);
      fill(extra);
    },
    hide() {
      open = false;
      setCollapsed(false);
    },
  };
}
