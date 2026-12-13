import { describe, expect, it } from "vitest";
import { createHistoryGuard, type HistoryAdapter } from "./historyGuard";
import { GUARD_STATE, isGuardState } from "./navGuardModel";

/**
 * An in-memory browser history that behaves like Chrome's. Entry 0 is another site, the one the
 * page was reached from; the page's own entry is entry 1. `back()` and `forward()` only queue a
 * step, as a browser answers later; the test calls `settle()` to apply each queued step and
 * deliver its popstate to the guard.
 *
 * `userBack()` is the user pressing the browser's Back button, and it follows Chrome's history
 * manipulation intervention: a push made without a user gesture marks the entry it was pushed from,
 * and the Back button skips marked entries (`history.back()` does not). Arm inside `gesture()` to
 * stand for the click that started play. A step that lands on entry 0 has left the page (`left`).
 */
function fakeHistory(start: string) {
  const entries: { state: unknown; url: string; skippable: boolean }[] = [
    { state: null, url: "http://elsewhere/", skippable: false },
    { state: null, url: start, skippable: false },
  ];
  let index = 1;
  let inGesture = false;
  let left = false;
  const queue: ("back" | "userBack" | "forward")[] = [];
  let onPop: () => void = () => {};
  const adapter: HistoryAdapter = {
    state: () => entries[index].state,
    push() {
      if (!inGesture) entries[index].skippable = true;
      entries.splice(index + 1, entries.length, {
        state: GUARD_STATE,
        url: entries[index].url,
        skippable: false,
      });
      index++;
    },
    back() {
      queue.push("back");
    },
    forward() {
      queue.push("forward");
    },
    replace(url) {
      entries[index].url = url.href;
    },
  };
  return {
    adapter,
    entries,
    get index() {
      return index;
    },
    /** Whether a step has taken the tab off the page. */
    get left() {
      return left;
    },
    attach(f: () => void) {
      onPop = f;
    },
    /** Runs `f` as a user gesture (a click), so pushes in it mark nothing. */
    gesture(f: () => void) {
      inGesture = true;
      try {
        f();
      } finally {
        inGesture = false;
      }
    },
    userBack() {
      queue.push("userBack");
    },
    /** Lands one queued step and delivers its popstate. */
    step() {
      const kind = queue.shift();
      if (kind === undefined || left) return;
      let to: number;
      if (kind === "forward") to = Math.min(index + 1, entries.length - 1);
      else {
        to = Math.max(index - 1, 0);
        // The Back button passes over marked entries; history.back() does not.
        if (kind === "userBack") while (to > 0 && entries[to].skippable) to--;
      }
      if (to === index) return;
      index = to;
      if (index === 0) {
        left = true;
        return;
      }
      onPop();
    },
    settle() {
      while (queue.length > 0) this.step();
    },
  };
}

function setup(start = "http://x/?mode=battle") {
  const h = fakeHistory(start);
  let backs = 0;
  let onBack: () => void = () => {};
  const guard = createHistoryGuard(
    h.adapter,
    () => {
      backs++;
      onBack();
    },
    new URL(start),
  );
  h.attach(guard.onPopState);
  return {
    h,
    guard,
    /** Arms as the click that starts play does. */
    arm() {
      h.gesture(() => guard.sync(true));
    },
    backs: () => backs,
    whenBack(f: () => void) {
      onBack = f;
    },
  };
}

describe("history guard", () => {
  it("arming pushes one guard entry, and arming twice does not push another", () => {
    const { h, arm } = setup();
    arm();
    expect(h.entries).toHaveLength(3);
    expect(isGuardState(h.entries[2].state)).toBe(true);
    arm();
    expect(h.entries).toHaveLength(3);
  });

  it("Back after Back with no click between still calls onBack, and never leaves the page", () => {
    const { h, arm, backs } = setup();
    arm();
    for (let i = 1; i <= 3; i++) {
      h.userBack();
      h.settle();
      expect(h.left).toBe(false);
      expect(backs()).toBe(i);
      expect(h.entries).toHaveLength(3);
      expect(h.index).toBe(2);
      expect(isGuardState(h.adapter.state())).toBe(true);
    }
  });

  it("leaving for a menu screen pops the guard, swallows the popstate and tidies the address", () => {
    const { h, guard, arm, backs } = setup("http://x/?mode=battle&debug=1");
    arm();
    guard.setUrl(new URL("http://x/"));
    guard.sync(false);
    h.settle();
    expect(backs()).toBe(0);
    expect(h.index).toBe(1);
    expect(h.entries[1].url).toBe("http://x/");
    expect(isGuardState(h.adapter.state())).toBe(false);
    expect(h.entries).toHaveLength(3); // the forward entry is left behind, not pushed on
  });

  it("leaving twice before the pop lands pops once, and tidies the address", () => {
    const { h, guard, arm, backs } = setup("http://x/?stale");
    arm();
    guard.setUrl(new URL("http://x/tidy"));
    guard.sync(false);
    guard.sync(false); // the first pop has not landed: still on the guard entry
    h.settle();
    expect(h.left).toBe(false);
    expect(backs()).toBe(0);
    expect(h.index).toBe(1);
    expect(h.entries[1].url).toBe("http://x/tidy");
  });

  it("the tidy-up re-arms if a screen armed meanwhile, and Back still opens the menu", () => {
    const { h, guard, arm, backs } = setup();
    arm();
    guard.sync(false); // pop queued
    guard.sync(true); // armed again before the pop lands (still on the guard entry: no push)
    h.settle();
    expect(h.index).toBe(2);
    expect(h.entries).toHaveLength(3);
    expect(isGuardState(h.adapter.state())).toBe(true);
    h.userBack();
    h.settle();
    expect(h.left).toBe(false);
    expect(backs()).toBe(1);
  });

  it("Back on an unarmed screen is the browser's own", () => {
    const { h, guard, backs } = setup();
    guard.sync(false);
    h.userBack();
    h.settle();
    expect(backs()).toBe(0);
    expect(h.left).toBe(true);
  });

  it("a Back whose onBack arms a new screen keeps one guard, and the next Back still reaches it", () => {
    const { h, guard, arm, backs, whenBack } = setup();
    arm();
    // The handler lands on a new play screen: it syncs, and sees the page entry.
    whenBack(() => guard.sync(true));
    h.userBack();
    h.settle();
    expect(h.entries).toHaveLength(3);
    expect(h.index).toBe(2);
    h.userBack();
    h.settle();
    expect(h.left).toBe(false);
    expect(backs()).toBe(2);
  });

  it("a Back whose onBack leaves for a menu screen stays on the page entry", () => {
    const { h, guard, arm, backs, whenBack } = setup();
    arm();
    guard.setUrl(new URL("http://x/"));
    whenBack(() => guard.sync(false));
    h.userBack(); // pops the guard to the page entry; onBack runs on the page entry
    h.settle();
    expect(backs()).toBe(1);
    expect(h.index).toBe(1);
    expect(h.entries).toHaveLength(3);
    expect(isGuardState(h.adapter.state())).toBe(false);
  });
});
