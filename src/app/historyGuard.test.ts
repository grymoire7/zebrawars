import { describe, expect, it } from "vitest";
import { createHistoryGuard, type HistoryAdapter } from "./historyGuard";
import { GUARD_STATE, isGuardState } from "./navGuardModel";

/**
 * An in-memory browser history. `back()` only queues a step, as a browser answers later; the test
 * calls `settle()` to apply each queued step and deliver its popstate to the guard. `userBack()`
 * is the user pressing Back: the same step, queued.
 */
function fakeHistory(start: string) {
  const entries: { state: unknown; url: string }[] = [
    { state: null, url: start },
  ];
  let index = 0;
  let pending = 0;
  let onPop: () => void = () => {};
  const adapter: HistoryAdapter = {
    state: () => entries[index].state,
    push() {
      entries.splice(index + 1, entries.length, {
        state: GUARD_STATE,
        url: entries[index].url,
      });
      index++;
    },
    back() {
      pending++;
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
    attach(f: () => void) {
      onPop = f;
    },
    userBack() {
      pending++;
    },
    /** Lands one queued step and delivers its popstate. */
    step() {
      if (pending === 0) return;
      pending--;
      if (index > 0) index--;
      onPop();
    },
    settle() {
      while (pending > 0) this.step();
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
    backs: () => backs,
    whenBack(f: () => void) {
      onBack = f;
    },
  };
}

describe("history guard", () => {
  it("arming pushes one guard entry, and arming twice does not push another", () => {
    const { h, guard } = setup();
    guard.sync(true);
    expect(h.entries).toHaveLength(2);
    expect(isGuardState(h.entries[1].state)).toBe(true);
    guard.sync(true);
    expect(h.entries).toHaveLength(2);
  });

  it("Back calls onBack once and pushes the guard again; the stack never grows", () => {
    const { h, guard, backs } = setup();
    guard.sync(true);
    for (let i = 1; i <= 3; i++) {
      h.userBack();
      h.settle();
      expect(backs()).toBe(i);
      expect(h.entries).toHaveLength(2);
      expect(h.index).toBe(1);
      expect(isGuardState(h.adapter.state())).toBe(true);
    }
  });

  it("leaving for a menu screen pops the guard, swallows the popstate and tidies the address", () => {
    const { h, guard, backs } = setup("http://x/?mode=battle&debug=1");
    guard.sync(true);
    guard.setUrl(new URL("http://x/"));
    guard.sync(false);
    h.settle();
    expect(backs()).toBe(0);
    expect(h.index).toBe(0);
    expect(h.entries[0].url).toBe("http://x/");
    expect(isGuardState(h.adapter.state())).toBe(false);
    expect(h.entries).toHaveLength(2); // the forward entry is left behind, not pushed on
  });

  it("two nested swallows tidy only after the last", () => {
    const { h, guard } = setup("http://x/?stale");
    guard.sync(true);
    guard.setUrl(new URL("http://x/tidy"));
    guard.sync(false);
    guard.sync(false); // the first pop has not landed: still on the guard entry
    h.entries[0].url = "http://x/?stale"; // the page entry keeps its stale address meanwhile
    h.step();
    expect(h.entries[0].url).toBe("http://x/?stale");
    h.step();
    expect(h.entries[0].url).toBe("http://x/tidy");
  });

  it("the tidy-up re-arms if a screen armed meanwhile", () => {
    const { h, guard } = setup();
    guard.sync(true);
    guard.sync(false); // pop queued
    guard.sync(true); // armed again before the pop lands (still on the guard entry: no push)
    h.settle();
    expect(h.index).toBe(1);
    expect(h.entries).toHaveLength(2);
    expect(isGuardState(h.adapter.state())).toBe(true);
  });

  it("Back on an unarmed screen is left alone", () => {
    const { h, guard, backs } = setup();
    guard.sync(false);
    h.userBack();
    h.settle();
    expect(backs()).toBe(0);
    expect(h.entries).toHaveLength(1);
  });

  it("a Back whose onBack arms a new screen pushes no second guard", () => {
    const { h, guard, whenBack } = setup();
    guard.sync(true);
    // The handler lands on a new play screen: it syncs, and sees the page entry, so pushes.
    whenBack(() => guard.sync(true));
    h.userBack();
    h.settle();
    expect(h.entries).toHaveLength(2);
    expect(h.index).toBe(1);
  });

  it("a Back whose onBack leaves for a menu screen pops and swallows, with no push", () => {
    const { h, guard, backs, whenBack } = setup();
    guard.sync(true);
    guard.setUrl(new URL("http://x/"));
    whenBack(() => guard.sync(false));
    h.userBack(); // pops the guard to the page entry; onBack runs on the page entry
    h.settle();
    expect(backs()).toBe(1);
    expect(h.index).toBe(0);
    expect(h.entries).toHaveLength(2);
    expect(isGuardState(h.adapter.state())).toBe(false);
  });
});
