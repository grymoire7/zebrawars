import { historyStep, isGuardState } from "./navGuardModel";

/** The slice of `window.history` the guard needs, so it can be driven without a browser. */
export interface HistoryAdapter {
  /** The current entry's state. */
  state(): unknown;
  /** Pushes the guard entry (`GUARD_STATE`) at the current address. */
  push(): void;
  /** One step back; the browser answers with a popstate later. */
  back(): void;
  /** One step forward; the browser answers with a popstate later. */
  forward(): void;
  /** Rewrites the current entry's address, keeping its state. */
  replace(url: URL): void;
}

export interface HistoryGuard {
  /** Whether the screen now showing wants Back caught; pushes or pops the guard to match. */
  sync(want: boolean): void;
  /** Records the tidy address of the page's own entry and writes it to the current entry. */
  setUrl(url: URL): void;
  /** The popstate handler. */
  onPopState(): void;
}

/**
 * Back during play. Play screens sit on one extra history entry, the guard. Back pops it; we
 * answer with `onBack` (open or close the menu) and step forward onto it again, so the stack never
 * grows and Back never leaves play. Leaving for a menu screen pops it, so Back on the title is the
 * browser's own. The guard's own steps are swallowed when their popstate lands, and while one is
 * in flight `sync` only records what the screen wants: the landing settles the stack to match.
 *
 * Returning to the guard steps forward onto the entry Back left ahead rather than pushing a new
 * one (see `historyStep`): Chrome's Back button skips an entry pushed from without a user gesture.
 */
export function createHistoryGuard(
  adapter: HistoryAdapter,
  onBack: () => void,
  initialUrl: URL,
): HistoryGuard {
  let cleanUrl = initialUrl;
  let armed = false;
  /** The guard's own step is in flight; its popstate is not a Back. */
  let stepping = false;
  /** The guard entry sits one step ahead of the page's own entry. */
  let guardAhead = false;

  function reconcile() {
    if (stepping) return;
    const step = historyStep({
      wantGuard: armed,
      onGuardEntry: isGuardState(adapter.state()),
      guardAhead,
    });
    if (step === "push") {
      adapter.push();
      guardAhead = false;
    } else if (step === "forward") {
      stepping = true;
      adapter.forward();
    } else if (step === "pop") {
      stepping = true;
      adapter.back();
    }
  }

  return {
    setUrl(url) {
      cleanUrl = url;
      adapter.replace(url);
    },
    sync(want) {
      armed = want;
      reconcile();
    },
    onPopState() {
      // The only entries of this page are its own and the guard above it, so a popstate that
      // lands off the guard came from it, and leaves it ahead.
      const onGuard = isGuardState(adapter.state());
      guardAhead = !onGuard;
      if (stepping) {
        stepping = false;
        // The entry landed on may carry a stale address (a debug start), so tidy it.
        adapter.replace(cleanUrl);
      } else {
        if (!armed) return;
        if (!onGuard) onBack();
      }
      reconcile();
    },
  };
}
