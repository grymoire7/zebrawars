import { setItalicText } from "./italics";

// The board (#scene) as one Tab stop on the battle screen (#135). The canvas is shared with the
// other screens, so everything set here is taken off again on dispose.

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
): BoardStop {
  // Hidden from the page, but still read as the board's description.
  const keys = document.createElement("div");
  keys.id = "board-keys";
  keys.hidden = true;
  setItalicText(keys, BOARD_KEYS_TEXT);
  root.append(keys);
  const attributes = {
    tabindex: "0",
    // The arrow keys are the board's, not a screen reader's own.
    role: "application",
    "aria-roledescription": "board",
    "aria-label": BOARD_LABEL,
    "aria-describedby": keys.id,
  };
  for (const [name, value] of Object.entries(attributes))
    canvas.setAttribute(name, value);
  return {
    focus: () => canvas.focus({ preventScroll: true }),
    dispose() {
      canvas.blur();
      for (const name of Object.keys(attributes)) canvas.removeAttribute(name);
      keys.remove();
    },
  };
}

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
