import { setItalicText } from "./italics";

export interface BroughtView {
  readonly icon: string;
  readonly title: string;
  readonly detail: string;
}

export interface BroughtStrip {
  /** `soft`: a lighter, friendlier look for a skirmish. */
  show(heading: string, items: readonly BroughtView[], soft?: boolean): void;
  hide(): void;
  dispose(): void;
}

/** The "you brought" strip: how the week shaped this fight. Dismissible by any tap, never blocks the board. */
export function createBroughtStrip(
  root: HTMLElement,
  onDismiss: () => void,
): BroughtStrip {
  // Styles are classes in src/theme/styles.css ("You brought strip"); only display stays inline.
  const box = document.createElement("div");
  box.className = "zw-brought";
  box.style.display = "none";
  box.setAttribute("role", "region");
  box.setAttribute("aria-label", "What you brought into this fight");
  const head = document.createElement("div");
  head.className = "zw-brought-head";
  const title = document.createElement("strong");
  title.className = "zw-brought-title";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "zw-btn zw-brought-close";
  setItalicText(close, "Got it");
  close.addEventListener("click", onDismiss);
  // Any tap dismisses, on the strip or off it (the tap still reaches whatever is under it), so
  // a thumb anywhere on the screen will do. The listener is only live while the strip shows.
  // One on a strip too long for the screen scrolls it instead; its button still closes it.
  const anyTap = (e: PointerEvent) => {
    if (box.scrollHeight > box.clientHeight && box.contains(e.target as Node))
      return;
    onDismiss();
  };
  const listen = (on: boolean) => {
    if (on) document.addEventListener("pointerdown", anyTap, { capture: true });
    else document.removeEventListener("pointerdown", anyTap, { capture: true });
  };
  head.append(title, close);
  const chips = document.createElement("div");
  chips.className = "zw-brought-chips";
  box.append(head, chips);
  root.append(box);

  return {
    show(heading, items, soft = false) {
      setItalicText(
        title,
        soft ? heading.charAt(0).toUpperCase() + heading.slice(1) : heading,
      );
      box.classList.toggle("zw-brought--soft", soft);
      chips.replaceChildren(
        ...items.map((it) => {
          const c = document.createElement("div");
          c.className = "zw-brought-chip";
          const icon = document.createElement("span");
          setItalicText(icon, it.icon);
          icon.setAttribute("aria-hidden", "true");
          icon.className = "zw-brought-icon";
          const text = document.createElement("span");
          const t = document.createElement("div");
          setItalicText(t, it.title);
          t.className = "zw-brought-chiptitle";
          const d = document.createElement("div");
          setItalicText(d, it.detail);
          d.className = "zw-brought-detail";
          text.append(t, d);
          c.append(icon, text);
          return c;
        }),
      );
      box.style.display = "flex";
      listen(false);
      // Skip the tap that is already in flight, so showing it never dismisses it at once.
      setTimeout(() => {
        if (box.style.display !== "none") listen(true);
      }, 0);
    },
    hide() {
      box.style.display = "none";
      listen(false);
    },
    dispose() {
      listen(false);
      box.remove();
    },
  };
}
