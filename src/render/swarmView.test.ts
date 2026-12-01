import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadScenario } from "../sim/scenarios";
import type { BattleState } from "../sim/types";
import { createSwarmView } from "./swarmView";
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

describe("swarm view dispose", () => {
  it("leaves the scene and frees every swarm's cells, cargo and load label", () => {
    const base = loadScenario("first-board", 1) as BattleState;
    // Every swarm carries one germ, so each has a load label with its own texture.
    const state = {
      ...base,
      swarms: base.swarms.map((s) => ({ ...s, load: [{}] })),
    } as unknown as BattleState;
    const scene = fakeScene();
    const view = createSwarmView(scene as never, (c) => vec3(c.x, 0, c.y));
    view.update(state, true);
    expect(state.swarms.length).toBeGreaterThan(1);
    const owned = new Set([
      ...ownedBy(view.group),
      ...spriteMaterials(view.group),
    ]);
    // Shared cell and cargo geometry and the cargo material, then per swarm: its instanced mesh,
    // its material, the label material and the label texture.
    expect(owned.size).toBe(3 + 4 * state.swarms.length);
    const freed = watchFreed(owned);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    expect(() => view.dispose()).not.toThrow();
  });
});
