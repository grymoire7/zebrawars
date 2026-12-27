import { setItalicText } from "./italics";

// The board (#scene) as one Tab stop on the battle screen (#135) and the skin screen (#137). The
// canvas is shared with the other screens, so everything set here is taken off again on dispose.

/** What a screen reader says of the board: its name, then its keys. */
export interface BoardStopWords {
  readonly label: string;
  readonly keys: string;
}

export const BOARD_LABEL = "Battle board";
export const BOARD_KEYS_TEXT =
  "Arrow keys move the cursor. Enter acts on its tile. T goes to the next useful tile, and Shift+T to the previous one. 1 to 9 pick a swarm. P plays the turn.";

export interface BoardStop {
  focus(): void;
  dispose(): void;
}

export function createBoardStop(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  words: BoardStopWords,
): BoardStop {
  // Hidden from the page, but still read as the board's description.
  const keys = document.createElement("div");
  keys.id = "board-keys";
  keys.hidden = true;
  setItalicText(keys, words.keys);
  root.append(keys);
  const attributes = {
    tabindex: "0",
    // The arrow keys are the board's, not a screen reader's own.
    role: "application",
    "aria-roledescription": "board",
    "aria-label": words.label,
    "aria-describedby": keys.id,
  };
  for (const [name, value] of Object.entries(attributes))
    canvas.setAttribute(name, value);
  // A touch plays the board; it must not pan or zoom it.
  canvas.style.touchAction = "none";
  // A press does not focus the board, and takes focus off whatever has it.
  const onPress = (e: MouseEvent) => {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
  };
  canvas.addEventListener("mousedown", onPress);
  return {
    // Scrolls to the board where the page scrolls (the very narrow layout, styles.css).
    focus: () => canvas.focus(),
    dispose() {
      canvas.removeEventListener("mousedown", onPress);
      canvas.style.touchAction = "";
      canvas.blur();
      for (const name of Object.keys(attributes)) canvas.removeAttribute(name);
      keys.remove();
    },
  };
}

/** Board keys work wherever focus is but in a dialog, and leave Ctrl, Cmd and Alt to the browser. */
export const boardKeysOn = (e: KeyboardEvent): boolean =>
  !document.activeElement?.closest('[role="dialog"]') &&
  !e.ctrlKey &&
  !e.metaKey &&
  !e.altKey;

/** The browser reports a mouse at rest again when the page changes under it. */
export const pointerAtRest = (e: PointerEvent): boolean =>
  e.isTrusted && !e.movementX && !e.movementY;

/** Focus is on nothing the player can use: the page itself, or a control now gone, hidden or disabled. */
export function focusLost(): boolean {
  const e = document.activeElement;
  return (
    !e ||
    e === document.body ||
    e.matches(":disabled") ||
    e.getClientRects().length === 0
  );
}
