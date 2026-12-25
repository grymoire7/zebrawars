/** What browser Back (or the Android back gesture) does on a play screen. */
export type BackAction = "closeMenu" | "closeHelp" | "openMenu" | "none";

export function backAction(s: {
  readonly menuOpen: boolean;
  readonly helpOpen: boolean;
  /** A question that must be answered (the probe) is open: Back leaves it alone. */
  readonly blocked: boolean;
}): BackAction {
  if (s.blocked) return "none";
  if (s.menuOpen) return "closeMenu";
  if (s.helpOpen) return "closeHelp";
  return "openMenu";
}

/**
 * Whether a reload or tab close should ask "Leave site?": with a summer held for Continue (now
 * saved, so #72 removes the prompt) or an arc fight in play (not saved). The title with nothing
 * held, a finished summer and the debug entries ask nothing.
 */
export function shouldWarnOnLeave(s: {
  readonly held: boolean;
  readonly arcFightInPlay: boolean;
}): boolean {
  return s.held || s.arcFightInPlay;
}

/** The marker on the one history entry the guard keeps above the page's own. */
export const GUARD_STATE = { zebrawarsBackGuard: 1 } as const;

export function isGuardState(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as Record<string, unknown>).zebrawarsBackGuard === 1
  );
}

/**
 * What the guard must do with the history stack, given whether the screen wants Back caught,
 * whether the current entry is already the guard entry, and whether the guard entry still sits one
 * step ahead (Back took us off it). The stack never holds more than one.
 *
 * Returning to a guard left ahead steps forward onto it rather than pushing a new one. Chrome's
 * Back button skips an entry that a page pushed from without a user gesture, and a push from the
 * popstate of Back has no gesture, so a re-push would make the next Back skip the page's own entry
 * and leave the site.
 */
export function historyStep(s: {
  readonly wantGuard: boolean;
  readonly onGuardEntry: boolean;
  readonly guardAhead: boolean;
}): "push" | "forward" | "pop" | "none" {
  if (s.wantGuard) {
    if (s.onGuardEntry) return "none";
    return s.guardAhead ? "forward" : "push";
  }
  return s.onGuardEntry ? "pop" : "none";
}
