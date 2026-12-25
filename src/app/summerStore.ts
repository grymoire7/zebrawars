// The held summer's save, kept in localStorage under one key so it survives a reload or a closed
// tab. Like best scores, every storage access is wrapped: a missing, blocked, full or throwing
// storage behaves as "nothing saved" and the game plays on. When to save is heldRun.ts's business.

import { browserStorage } from "./browserStorage";
import type { Run } from "./run";
import { readSavedRun, savedRunOf, type SavedRun } from "./savedRun";

export const SUMMER_KEY = "zebrawars.summer";

/** The text this page last stored; null when it stored none, cleared it, or the last save failed. */
let written: string | null = null;

/** Saves `run`, over any summer saved before. Never throws. */
export function saveSummer(run: Run): void {
  written = null;
  try {
    const storage = browserStorage();
    if (!storage) return;
    const text = JSON.stringify(savedRunOf(run));
    storage.setItem(SUMMER_KEY, text);
    written = text;
  } catch {
    // Blocked or full storage: the summer still lasts as long as the page.
  }
}

/** Whether another tab has saved or cleared the summer since this page saved it. */
export function summerChangedElsewhere(): boolean {
  try {
    return (
      written !== null && browserStorage()?.getItem(SUMMER_KEY) !== written
    );
  } catch {
    return false;
  }
}

/** The saved summer; null when there is none, another build wrote it, or it is broken. */
export function loadSummer(): SavedRun | null {
  try {
    return readSavedRun(browserStorage()?.getItem(SUMMER_KEY) ?? null);
  } catch {
    return null;
  }
}

export function clearSummer(): void {
  written = null;
  try {
    browserStorage()?.removeItem(SUMMER_KEY);
  } catch {
    // Blocked storage has nothing of ours to clear.
  }
}
