import { setItalicText } from "./italics";

export interface Probe {
  /** Asks the question; `done` gets the answer text, or null if skipped. */
  ask(turn: number, done: (answer: string | null) => void): void;
  isOpen(): boolean;
  dispose(): void;
}

const CHOICES = [
  "Some germs get cleared or held",
  "Germs grow or spread",
  "Not sure",
] as const;

/** The facilitator's prediction probe: a tiny question before Play Turn. */
export function createProbe(root: HTMLElement): Probe {
  // Styles are classes in src/theme/styles.css ("Prediction probe"); only display stays inline.
  const backdrop = document.createElement("div");
  backdrop.className = "zw-dialog zw-probe";
  backdrop.style.display = "none";
  const card = document.createElement("div");
  card.className = "zw-dialog-card zw-probe-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "probe-title");
  card.tabIndex = -1;
  const title = document.createElement("h2");
  title.id = "probe-title";
  title.className = "zw-probe-title";
  setItalicText(title, "What will happen when you play the turn?");
  const text = document.createElement("input");
  text.type = "text";
  text.placeholder = "A few words, if you like";
  text.setAttribute("aria-label", "Your guess in a few words");
  text.maxLength = 140;
  text.className = "zw-probe-text";
  card.append(title);
  let done: ((a: string | null) => void) | null = null;
  const finish = (answer: string | null) => {
    backdrop.style.display = "none";
    const cb = done;
    done = null;
    cb?.(answer);
  };
  const choiceBtns = CHOICES.map((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "zw-btn zw-probe-btn zw-probe-choice";
    setItalicText(b, c);
    b.addEventListener("click", () => {
      const extra = text.value.trim();
      finish(extra ? `${c} | ${extra}` : c);
    });
    return b;
  });
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "zw-btn zw-btn--quiet zw-probe-btn zw-probe-skip";
  setItalicText(skip, "Skip");
  skip.addEventListener("click", () => finish(null));
  card.append(...choiceBtns, text, skip);
  backdrop.append(card);
  root.append(backdrop);

  return {
    ask(turn, cb) {
      done = cb;
      setItalicText(
        title,
        `Turn ${turn}: what will happen when you play the turn?`,
      );
      text.value = "";
      backdrop.style.display = "flex";
      choiceBtns[0].focus();
    },
    isOpen: () => done !== null,
    dispose: () => backdrop.remove(),
  };
}
