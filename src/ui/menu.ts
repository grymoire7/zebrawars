import {
  createTitleScene,
  betaBadgeMarkup,
  wordmarkMarkup,
  type TitleScene,
} from "./titleScene";
import type { MenuItem, MenuModel } from "./menuModel";
import { createCardTab } from "./cardTab";
import { setItalicText } from "./italics";
import { holdModal, releaseModal } from "./modal";

export type { MenuItem, MenuModel } from "./menuModel";

export interface Menu {
  show(model: MenuModel): void;
  /** Hides the card (and its tab) without removing it; `show` brings it back. */
  hide(): void;
  dispose(): void;
}

// Styles are classes in src/theme/styles.css ("Menu cards", then the title scene's `zs-` rules).
const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) setItalicText(e, text);
  return e;
};

/**
 * A full-window card for the title, the pickers and the arc-complete screen. It covers the board
 * (nothing is playing behind it) and scrolls on a short phone.
 */
export function createMenu(root: HTMLElement): Menu {
  const backdrop = el("div", "zw-menu");
  backdrop.style.display = "none";
  const card = el("div", "zw-menu-card");
  // The bright title scene behind the card, and the styling that goes with it (see `zs-` in src/theme/styles.css).
  let scene: TitleScene | null = null;
  let sceneOn = false;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "menu-title");
  card.tabIndex = -1;
  backdrop.append(card);
  // The tab that brings an over-the-board card back after looking at the board.
  const tab = createCardTab("", () => setCollapsed(false));
  root.append(backdrop, tab);
  const setCollapsed = (collapsed: boolean) => {
    backdrop.style.display = collapsed ? "none" : "flex";
    tab.style.display = collapsed ? "" : "none";
    if (collapsed) releaseModal(backdrop);
    else holdModal(backdrop);
    (collapsed ? tab : card).focus();
  };

  const button = (
    label: string,
    primary: boolean,
    onClick: () => string | void,
    report: (line: string) => void = () => {},
  ) => {
    const b = el(
      "button",
      "zw-btn" +
        (primary ? " zw-btn--go" : "") +
        (sceneOn
          ? " zs-btn" + (primary ? " zs-primary" : "")
          : " zw-btn--touch zw-menu-btn" + (primary ? " zw-menu-btn--go" : "")),
      label,
    );
    b.type = "button";
    b.addEventListener("click", () => {
      const line = onClick();
      if (typeof line === "string") report(line);
    });
    return b;
  };

  const itemView = (it: MenuItem): HTMLElement => {
    const box = el("div", "zw-menu-item");
    const note = el("div", "zw-menu-note");
    note.setAttribute("role", "status");
    const text = (parent: HTMLElement) => {
      parent.append(
        el(
          "span",
          sceneOn
            ? "zs-l"
            : "zw-menu-l" + (it.small ? "" : " zw-menu-l--strong"),
          it.label,
        ),
      );
      if (it.sub)
        parent.append(el("span", sceneOn ? "zs-s" : "zw-menu-s", it.sub));
    };
    if (it.onClick) {
      const b = el(
        "button",
        "zw-btn" +
          (it.primary ? " zw-btn--go" : "") +
          (it.small ? " zw-btn--quiet" : "") +
          (sceneOn
            ? " zs-btn" +
              (it.primary ? " zs-primary" : "") +
              (it.small ? " zs-small" : "")
            : " zw-menu-choice" + (it.small ? " zw-menu-choice--small" : "")),
      );
      b.type = "button";
      text(b);
      const run = it.onClick;
      b.addEventListener("click", () => {
        const line = run();
        if (typeof line === "string") setItalicText(note, line);
      });
      box.append(b, note);
    } else {
      const g = el("div", sceneOn ? "zs-btn zs-off" : "zw-menu-off");
      g.setAttribute("aria-disabled", "true");
      text(g);
      box.append(g);
    }
    (it.lines ?? []).forEach((l, i) =>
      box.append(
        el("div", "zw-menu-line" + (i === 0 ? " zw-menu-line--lead" : ""), l),
      ),
    );
    return box;
  };

  return {
    show(m) {
      sceneOn = !!m.scene;
      if (sceneOn && !scene) scene = createTitleScene(root, backdrop);
      if (!sceneOn && scene) {
        scene.dispose();
        scene = null;
      }
      const over = !sceneOn && !!m.overBoard;
      // Reset from the base each time so classes from an earlier model never pile up.
      backdrop.className =
        "zw-menu" + (sceneOn ? " zs-menu" : over ? " zw-menu--over" : "");
      card.className =
        "zw-menu-card" + (sceneOn ? " zs-card" : over ? " zw-dialog-card" : "");
      const title = el(
        "h1",
        sceneOn ? "" : "zw-menu-title" + (over ? " zw-menu-title--over" : ""),
        m.title,
      );
      title.id = "menu-title";
      if (m.scene?.wordmark) {
        // The logo is a picture; the heading keeps the words for screen readers.
        title.className = "zs-wm";
        title.innerHTML = `<span class="zs-sr"></span>${wordmarkMarkup()}${m.scene.beta ? betaBadgeMarkup() : ""}`;
        setItalicText(title.firstElementChild as HTMLElement, m.title);
      } else if (sceneOn) {
        title.className = "zs-title";
      }
      const kids: HTMLElement[] = [title];
      if (m.tagline)
        kids.push(el("p", sceneOn ? "zs-tag" : "zw-menu-tag", m.tagline));
      for (const p of m.paragraphs ?? []) {
        const para = el("p", "zw-menu-p");
        setItalicText(para, p);
        kids.push(para);
      }
      if (m.heading)
        kids.push(el("h2", sceneOn ? "" : "zw-menu-h2", m.heading));
      kids.push(...(m.items ?? []).map(itemView));
      const buttons = [
        ...(m.buttons ?? []),
        ...(m.overBoard
          ? [{ label: m.overBoard.look, onClick: () => setCollapsed(true) }]
          : []),
      ];
      let firstButton: HTMLButtonElement | null = null;
      if (buttons.length) {
        const row = el("div", "zw-menu-row");
        const report = el("p", "zw-menu-report");
        report.setAttribute("role", "status");
        for (const b of buttons) {
          const btn = button(
            b.label,
            "primary" in b && !!b.primary,
            b.onClick,
            (line) => {
              setItalicText(report, line);
            },
          );
          firstButton ??= btn;
          row.append(btn);
        }
        row.append(report);
        kids.push(row);
      }
      setItalicText(tab, m.overBoard?.show ?? "");
      card.replaceChildren(...kids);
      tab.style.display = "none";
      backdrop.style.display = "flex";
      holdModal(backdrop);
      const first = m.focusFirstButton ? firstButton : null;
      (first ?? card).focus();
    },
    hide() {
      backdrop.style.display = "none";
      releaseModal(backdrop);
      tab.style.display = "none";
    },
    dispose() {
      scene?.dispose();
      scene = null;
      releaseModal(backdrop);
      backdrop.remove();
      tab.remove();
    },
  };
}
