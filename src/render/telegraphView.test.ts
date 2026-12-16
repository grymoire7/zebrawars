import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadScenario } from "../sim/scenarios";
import type { BattleState } from "../sim/types";
import { createTelegraphView } from "./telegraphView";
import {
  fakeDocument,
  fakeScene,
  fakeWindow,
  ownedBy,
  spriteMaterials,
  vec3,
  watchFreed,
} from "./viewTestKit";

beforeEach(() => {
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("window", fakeWindow);
});
afterEach(() => vi.unstubAllGlobals());

const mark = (over: Record<string, unknown>) => ({
  germId: "p1",
  type: "grow",
  from: { x: 1, y: 1 },
  to: null,
  sizeBefore: 1,
  sizeAfter: 2,
  childSize: 0,
  blockedBy: null,
  cancelledBy: null,
  cancelledByCharge: null,
  cancelledByBite: null,
  ...over,
});

describe("telegraph view dispose", () => {
  it("leaves the scene and frees its geometry and materials but not the shared labels", () => {
    const state: BattleState = {
      ...(loadScenario("first-board", 1) as BattleState),
      arrivals: [{ turn: 0, kind: "strep", size: 2, door: { x: 0, y: 0 } }],
    };
    const scene = fakeScene();
    const view = createTelegraphView(scene as never, (c) => vec3(c.x, 0, c.y));
    // One of every kind of mark, blocked and open, so every shape and material is attached.
    const to = { x: 3, y: 1 };
    const arrive = (kind: string, blockedBy: string | null) =>
      mark({ type: "arrive", germId: "arrive:0", kind, blockedBy });
    view.update(state, [
      mark({ type: "grow" }),
      mark({ type: "stall" }),
      mark({ type: "spread", to }),
      mark({ type: "spread", to, blockedBy: "s1" }),
      mark({ type: "spore", to }),
      mark({ type: "spore", to, blockedBy: "s1" }),
      arrive("strep", null),
      arrive("staph", "s1"),
      arrive("burkholderia", null),
      arrive("aspergillus", null),
    ] as never);
    const owned = ownedBy(view.group);
    expect(owned.size).toBeGreaterThan(15);
    const labels = spriteMaterials(view.group);
    expect(labels.size).toBeGreaterThan(0);
    const freed = watchFreed([...owned, ...labels]);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    // Label materials come from the shared label cache and must survive.
    for (const l of labels) expect(freed.has(l)).toBe(false);
    expect(() => view.dispose()).not.toThrow();
  });
});
