import type { AboutCard } from "../app/aboutModel";
import { BACK_LABEL } from "../app/arcModel";
import type { ArcId } from "../app/arcs";
import { copyText, downloadText } from "./download";
import type { SessionDebug } from "./debugPanel";
import {
  BROUGHT_LABEL,
  COPIED_LINE,
  COPY_BLOCKED_LINE,
  COPY_LABEL,
  EXPORT_LABEL,
  FACILITATOR_HEADING,
  PROBE_LABEL,
  RESET_CONFIRM,
  RESET_LABEL,
  SAVED_LINE,
  clearedLine,
  exportFirst,
} from "../app/facilitatorModel";
import {
  KEEP_PLAYING,
  MENU_LABEL,
  MENU_LABELS,
  startOverConfirm,
  trapIndex,
  type MenuItem,
  type StartOverConfirm,
} from "../app/gameMenuModel";
import { setItalicText } from "./italics";
import { holdModal, releaseModal, returnFocus } from "./modal";

export interface GameMenuOptions {
  /** Under the title; `line` also describes the dialog. */
  readonly where: { readonly line: string; readonly sub: string };
  /** A small line under the leave items, when there is something to say (a finished summer). */
  readonly leaveNote?: string;
  readonly arc: ArcId;
  /** The items to offer, asked each time the menu opens (a fight that has ended drops one). */
  readonly items: () => readonly MenuItem[];
  /** What each item does; the two start-over items run only after their confirm. */
  readonly on: Record<Exclude<MenuItem, "about">, () => void>;
  /** What the About item shows, in the menu's own card. */
  readonly about: AboutCard;
  readonly facilitator?: FacilitatorMenu;
}

/** The "For the facilitator" block; present only with ?facilitator=1. */
export interface FacilitatorMenu {
  /** The run's switches and log; absent on a screen with no run (the single Arc 1 fight). */
  readonly session?: SessionDebug;
  /** Clears best scores, first-time help and the held summer; true if a summer was held. */
  reset(): boolean;
  /** Leaves for the title after a reset. */
  toTitle(): void;
}

export interface GameMenu {
  open(): void;
  close(): void;
  /** One step back (Escape, browser Back): from About to the items, otherwise closes the menu. */
  back(): void;
  isOpen(): boolean;
  /** Removes the button and the dialog, and the key listener. */
  dispose(): void;
}

// Styles are classes in src/theme/styles.css ("Game menu"); only the backdrop's display stays inline.
function text(tag: "div" | "p" | "h2", className: string, content: string) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  setItalicText(e, content);
  return e;
}

function checkRow(label: string, on: boolean, change: (v: boolean) => void) {
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.checked = on;
  cb.className = "zw-gm-check";
  cb.addEventListener("change", () => change(cb.checked));
  const row = document.createElement("label");
  row.className = "zw-gm-checkrow";
  row.append(cb, label);
  return row;
}

/** `className` adds to the shared look: zw-gm-btn--strong (the safe choice) or zw-gm-btn--grow. */
function button(label: string, className: string, onClick: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `zw-btn zw-btn--touch zw-gm-btn ${className}`.trim();
  setItalicText(b, label);
  b.addEventListener("click", onClick);
  return b;
}

/**
 * The in-game menu: a corner button and the dialog it opens (Keep playing, then the items the
 * screen offers). About swaps in place, and one step back returns to the items. Starting a fight
 * or a summer over asks first, in the card itself; choosing another arc or changing disease asks
 * nothing, since the run waits. The button is the first child of `root` so it leads the tab order,
 * and it sits above the screen overlays (outcome, interlude, brought strip) but under the dialogs
 * (help, probe, this menu). While the menu is open it owns the keyboard: Escape steps back (`back`)
 * and Tab cycles inside.
 */
export function createGameMenu(
  root: HTMLElement,
  opts: GameMenuOptions,
): GameMenu {
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "zw-btn zw-gm-trigger";
  trigger.setAttribute("aria-label", MENU_LABEL);
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  const icon = text("div", "zw-gm-icon", "☰");
  icon.setAttribute("aria-hidden", "true");
  // The word shows only wide (a media query in styles.css).
  const word = text("div", "zw-gm-word", MENU_LABEL);
  word.setAttribute("aria-hidden", "true");
  trigger.append(icon, word);

  const backdrop = document.createElement("div");
  backdrop.className = "zw-dialog zw-gm";
  backdrop.style.display = "none";
  const card = document.createElement("div");
  card.className = "zw-dialog-card zw-gm-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "game-menu-title");
  card.setAttribute("aria-describedby", "game-menu-where");
  card.tabIndex = -1;
  const title = text("h2", "zw-gm-title", MENU_LABEL);
  title.id = "game-menu-title";
  const where = text("p", "zw-gm-p", opts.where.line);
  where.id = "game-menu-where";
  const sub = text("p", "zw-gm-p zw-gm-small", opts.where.sub);

  const note = opts.leaveNote
    ? text("p", "zw-gm-p zw-gm-small", opts.leaveNote)
    : null;
  const list = document.createElement("div");
  list.className = "zw-gm-list";

  let keep = button(KEEP_PLAYING, "zw-gm-btn--strong", () => api.close());
  const buttons = (): HTMLButtonElement[] => [
    ...list.querySelectorAll<HTMLButtonElement>("button, input"),
  ];

  let aboutOpen = false;
  /** About takes over the card's title and hides the lines about where the player is. */
  const setAboutOpen = (open: boolean) => {
    aboutOpen = open;
    setItalicText(title, open ? opts.about.title : MENU_LABEL);
    where.hidden = open;
    sub.hidden = open;
  };
  /** Where focus returns from About. */
  let aboutItem: HTMLButtonElement | null = null;
  /** Keep playing, then the screen's items; the leave note follows the leave items. */
  const showItems = () => {
    setAboutOpen(false);
    keep = button(KEEP_PLAYING, "zw-gm-btn--strong", () => api.close());
    const rows: HTMLElement[] = [keep];
    for (const item of opts.items()) {
      if (item === "about") {
        aboutItem = button(MENU_LABELS.about, "", showAbout);
        rows.push(aboutItem);
        continue;
      }
      const confirms = item === "restartFight" || item === "restartSummer";
      rows.push(
        button(MENU_LABELS[item], "", () => {
          if (confirms) return showConfirm(item);
          api.close();
          opts.on[item]();
        }),
      );
      if (item === "changeDisease" && note) rows.push(note);
    }
    rows.push(...facilitatorRows());
    list.replaceChildren(...rows);
    card.setAttribute("aria-describedby", "game-menu-where");
  };

  const showAbout = () => {
    setAboutOpen(true);
    const about = document.createElement("div");
    about.className = "zw-gm-list";
    about.id = "game-menu-about";
    about.append(...opts.about.lines.map((l) => text("p", "zw-gm-p", l)));
    const back = button(BACK_LABEL, "zw-gm-btn--strong", () => api.back());
    list.replaceChildren(about, back);
    card.setAttribute("aria-describedby", about.id);
    card.scrollTop = 0;
    back.focus({ preventScroll: true });
  };

  /** A line the facilitator block reports into (saved, copied); cleared when the list is rebuilt. */
  const status = text("p", "zw-gm-status", "");
  status.setAttribute("role", "status");

  /** The facilitator block: the two switches, the log, and Reset for a new player. */
  const facilitatorRows = (): HTMLElement[] => {
    const f = opts.facilitator;
    if (!f) return [];
    setItalicText(status, "");
    const rows: HTMLElement[] = [
      text("div", "zw-gm-fachead", FACILITATOR_HEADING),
    ];
    const s = f.session;
    if (s) {
      const logRow = document.createElement("div");
      logRow.className = "zw-gm-logrow";
      const exp = button(EXPORT_LABEL, "zw-gm-btn--grow", () => {
        downloadText(s.fileName, s.exportJson());
        setItalicText(status, SAVED_LINE);
      });
      const copy = button(COPY_LABEL, "zw-gm-btn--grow", () => {
        void copyText(s.exportJson()).then((ok) => {
          setItalicText(status, ok ? COPIED_LINE : COPY_BLOCKED_LINE);
        });
      });
      logRow.append(exp, copy);
      rows.push(
        checkRow(PROBE_LABEL, s.probe, s.onProbe),
        checkRow(BROUGHT_LABEL, s.brought, s.onBrought),
        logRow,
        status,
      );
    }
    rows.push(button(RESET_LABEL, "", () => showResetConfirm()));
    return rows;
  };

  /**
   * A confirm swaps in place: the safe button first, bold and focused. A facilitator whose answer
   * would lose a run also gets the export-first line and button, between the two answers.
   */
  const ask = (
    c: StartOverConfirm,
    canExport: boolean,
    onGo: () => void,
    onKeep: () => void,
  ) => {
    const q = text("p", "zw-gm-p zw-gm-q", c.question);
    q.id = "game-menu-confirm";
    const detail = text("p", "zw-gm-p", c.detail);
    keep = button(c.keep, "zw-gm-btn--strong", onKeep);
    const rows: HTMLElement[] = [q, detail, keep];
    const first = exportFirst(true, canExport);
    const s = opts.facilitator?.session;
    if (first && s) {
      setItalicText(status, "");
      rows.push(
        text("p", "zw-gm-p", first.line),
        button(first.button, "", () => {
          downloadText(s.fileName, s.exportJson());
          setItalicText(status, SAVED_LINE);
        }),
        status,
      );
    }
    rows.push(button(c.go, "", onGo));
    list.replaceChildren(...rows);
    card.setAttribute("aria-describedby", "game-menu-confirm");
    keep.focus({ preventScroll: true });
  };

  const showConfirm = (item: "restartFight" | "restartSummer") =>
    ask(
      startOverConfirm(item, opts.arc),
      item === "restartSummer" && !!opts.facilitator,
      () => {
        api.close();
        opts.on[item]();
      },
      () => api.close(),
    );

  /** Reset for a new player: Cancel returns to the menu; Clear reports what it cleared. */
  const showResetConfirm = () =>
    ask(
      RESET_CONFIRM,
      true,
      () => {
        const f = opts.facilitator;
        if (!f) return;
        const line = text("p", "zw-gm-p zw-gm-q", clearedLine(f.reset()));
        line.id = "game-menu-cleared";
        const toTitle = button("Go to the title", "zw-gm-btn--strong", () => {
          api.close();
          f.toTitle();
        });
        list.replaceChildren(line, toTitle);
        card.setAttribute("aria-describedby", "game-menu-cleared");
        toTitle.focus({ preventScroll: true });
      },
      () => {
        showItems();
        keep.focus({ preventScroll: true });
      },
    );

  card.append(title, where, sub, list);
  backdrop.append(card);
  root.append(backdrop);
  root.prepend(trigger);

  let isOpen = false;
  let returnTo: HTMLElement | null = null;
  const api: GameMenu = {
    open() {
      if (isOpen) return;
      isOpen = true;
      const was = document.activeElement as HTMLElement | null;
      returnTo = was && was !== document.body ? was : null;
      backdrop.style.display = "flex";
      holdModal(backdrop);
      trigger.setAttribute("aria-expanded", "true");
      showItems();
      card.scrollTop = 0;
      keep.focus({ preventScroll: true });
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      backdrop.style.display = "none";
      releaseModal(backdrop);
      trigger.setAttribute("aria-expanded", "false");
      returnFocus(returnTo?.isConnected ? returnTo : trigger);
    },
    back() {
      if (!aboutOpen) return api.close();
      showItems();
      aboutItem?.focus();
    },
    isOpen: () => isOpen,
    dispose() {
      window.removeEventListener("keydown", onKey, true);
      releaseModal(backdrop);
      trigger.remove();
      backdrop.remove();
    },
  };

  trigger.addEventListener("click", api.open);
  backdrop.addEventListener("pointerdown", (e) => {
    if (e.target === backdrop) api.close();
  });
  // In the capture phase, so while the menu is open nothing behind it (battle shortcuts, an
  // outcome card's Escape) sees the key.
  const onKey = (e: KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      api.back();
    } else if (e.key === "Tab") {
      e.preventDefault();
      e.stopImmediatePropagation();
      const stops = buttons().filter((b) => b.getClientRects().length > 0);
      const at = trapIndex(
        stops.indexOf(document.activeElement as HTMLButtonElement),
        stops.length,
        e.shiftKey,
      );
      stops[at]?.focus();
    } else {
      e.stopImmediatePropagation();
    }
  };
  window.addEventListener("keydown", onKey, true);
  return api;
}
