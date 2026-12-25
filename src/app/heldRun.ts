import { rebuildRun, type Run } from "./run";
import {
  clearSummer,
  loadSummer,
  saveSummer,
  summerChangedElsewhere,
} from "./summerStore";

// The held summer: the Arc 2 run that Continue on the title picks up. It is saved in the browser
// each time it changes (summerStore.ts), so it outlives a reload or a closed tab, and the save goes
// when the run is let go. Only a held run is ever saved: a debug start is not, and it leaves the held
// summer and its save alone.

let held: Run | null = null;
/** The held run came from the save and has not changed since, so there is nothing to write. */
let untouched = false;

/** The summer waiting to be continued, if any. */
export const heldRun = (): Run | null => held;

/** Holds `run` and saves it, replacing any run already held. */
export function holdRun(run: Run): void {
  // First, so a save that then fails (full storage) does not bring the replaced summer back.
  clearHeld();
  keep(run);
  saveSummer(run);
}

/** Holds `run`, and saves it from its next change on. */
function keep(run: Run): void {
  held = run;
  untouched = false;
  run.onChange(() => {
    untouched = false;
    saveSummer(run);
  });
}

/**
 * Lets go of the held run and its save. Given a run, only if that is the one held (a finished
 * summary clears its own run and never a newer one).
 */
export function clearHeld(run?: Run): void {
  if (run !== undefined && held !== run) return;
  held?.onChange(null);
  held = null;
  clearSummer();
}

/** At startup: holds the summer an earlier page saved. A save that cannot be used is dropped. */
export function restoreHeld(): void {
  const saved = loadSummer();
  if (!saved) {
    clearSummer();
    return;
  }
  keep(rebuildRun(saved));
  untouched = true;
}

/**
 * Saves the held run as the page goes away. Every change is saved already; this keeps the time
 * played since, and is a second try if the last save failed. A tab left open behind another one
 * stays quiet, or it would bring back a summer finished there. So does a page that never picked the
 * summer up: a debug start, or a look at the title.
 */
export function saveHeldOnLeave(): void {
  if (held && !untouched && !summerChangedElsewhere()) saveSummer(held);
}
