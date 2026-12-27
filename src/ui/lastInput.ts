// Whether the player's last input was a key. Moves of focus and the word "Choose" follow it, so
// mouse and touch play never sees either (#135).

const MODIFIERS: ReadonlySet<string> = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
]);

let byKey = false;
const listeners = new Set<() => void>();

const set = (next: boolean) => {
  if (next === byKey) return;
  byKey = next;
  for (const fn of [...listeners]) fn();
};

/** The last input was a key, not a mouse, pen or finger. False before any input. */
export const lastInputWasKey = (): boolean => byKey;

/** Calls `fn` when the player changes between keys and a pointer; returns how to stop. */
export function onInputChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/**
 * Starts watching. Call it once, before any screen is built: the game menu stops the keys it sees
 * from going further, so this has to be first in line.
 */
export function trackInput(target: Window): void {
  target.addEventListener(
    "keydown",
    (e) => {
      if (!MODIFIERS.has(e.key)) set(true);
    },
    true,
  );
  target.addEventListener("pointerdown", () => set(false), true);
}
