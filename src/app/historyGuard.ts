import { historyStep, isGuardState } from "./navGuardModel";

/** The slice of `window.history` the guard needs, so it can be driven without a browser. */
export interface HistoryAdapter {
  /** The current entry's state. */
  state(): unknown;
  /** Pushes the guard entry (`GUARD_STATE`) at the current address. */
  push(): void;
  /** One step back; the browser answers with a popstate later. */
  back(): void;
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
 * answer with `onBack` (open or close the menu) and push it again, so the stack never grows and
 * Back never leaves play. Leaving for a menu screen pops it (one `back`, whose popstate is
 * swallowed), so Back on the title is the browser's own.
 */
export function createHistoryGuard(
  adapter: HistoryAdapter,
  onBack: () => void,
  initialUrl: URL,
): HistoryGuard {
  let cleanUrl = initialUrl;
  let armed = false;
  let swallow = 0;

  return {
    setUrl(url) {
      cleanUrl = url;
      adapter.replace(url);
    },
    sync(want) {
      armed = want;
      const step = historyStep({
        wantGuard: want,
        onGuardEntry: isGuardState(adapter.state()),
      });
      if (step === "push") adapter.push();
      else if (step === "pop") {
        swallow++;
        adapter.back();
      }
    },
    onPopState() {
      if (swallow > 0) {
        swallow--;
        if (swallow > 0) return;
        // Back on the page's own entry: its address may be stale (a debug start), so tidy it.
        adapter.replace(cleanUrl);
        if (armed) adapter.push();
        return;
      }
      if (!armed) return;
      onBack();
      // A Back that changed screens has already set the guard up for the new one.
      if (armed && !isGuardState(adapter.state())) adapter.push();
    },
  };
}
