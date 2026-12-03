import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadScenario } from "../sim/scenarios";
import type { BattleState, Order } from "../sim/types";
import { createOrderView } from "./orderView";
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

describe("order view dispose", () => {
  it("leaves the scene and frees its geometry and materials but not the shared tag", () => {
    const state = loadScenario("first-board", 1) as BattleState;
    const scene = fakeScene();
    const view = createOrderView(scene as never, (c) => vec3(c.x, 0, c.y));
    const orders: Order[] = [
      { type: "engulf", swarmId: "s1", pathogenId: "p1", from: { x: 1, y: 3 } },
      { type: "move", swarmId: "s3", to: { x: 5, y: 4 } },
      { type: "hold", swarmId: "s2" },
      { type: "wallOff", swarmId: "s4" },
    ] as Order[];
    view.update(
      state,
      orders,
      [{ pathogenId: "p1" }, { pathogenId: "p2" }] as never,
      ["s1"],
      { targets: [{ x: 2, y: 2 }], queued: { x: 3, y: 3 } },
    );
    const owned = ownedBy(view.group);
    expect(owned.size).toBeGreaterThan(10);
    const tags = spriteMaterials(view.group);
    expect(tags.size).toBeGreaterThan(0);
    const freed = watchFreed([...owned, ...tags]);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    // The "charge" tag material comes from the shared label cache and must survive.
    for (const t of tags) expect(freed.has(t)).toBe(false);
    expect(() => view.dispose()).not.toThrow();
  });
});
