import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firstBoardFixed } from "../sim/battle/testSupport";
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
    const base = firstBoardFixed(1);
    // Every swarm carries one germ, so each has a load label with its own texture. The first
    // walls off, so both busy badges (fork and hourglass) are in use.
    const state = {
      ...base,
      swarms: base.swarms.map((s, i) => ({
        ...s,
        load: [{}],
        ...(i === 0 ? { busyTurns: 1, busyReason: "walledOff" } : {}),
      })),
    } as unknown as BattleState;
    const scene = fakeScene();
    const view = createSwarmView(scene as never, (c) => vec3(c.x, 0, c.y));
    view.update(state, true);
    expect(state.swarms.length).toBeGreaterThan(1);
    const owned = new Set([
      ...ownedBy(view.group),
      ...spriteMaterials(view.group),
    ]);
    // Shared cell and cargo geometry, the cargo material and the two busy badges (material and
    // texture each), then per swarm: its instanced mesh, its material, the label material and
    // the label texture.
    expect(owned.size).toBe(7 + 4 * state.swarms.length);
    const freed = watchFreed(owned);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    expect(() => view.dispose()).not.toThrow();
  });
});

describe("busy badge (#102)", () => {
  /** The swarm ids whose busy badge shows, and the badge picture each one shows. */
  const badges = (group: unknown) =>
    (group as { children: SpriteLike[] }).children
      .filter((c) => c.name.startsWith("busy:") && c.visible)
      .map((c) => [c.name.slice(5), c.material] as const);
  interface SpriteLike {
    name: string;
    visible: boolean;
    material: unknown;
  }

  it("marks a swarm that cannot take orders, and clears once it is free", () => {
    const base = firstBoardFixed(1);
    const [a, b] = base.swarms;
    const busy = (reasons: Record<string, "digesting" | "walledOff">) =>
      ({
        ...base,
        swarms: base.swarms.map((s) =>
          reasons[s.id] ? { ...s, busyTurns: 1, busyReason: reasons[s.id] } : s,
        ),
      }) as BattleState;
    const view = createSwarmView(fakeScene() as never, (c) =>
      vec3(c.x, 0, c.y),
    );
    view.update(base, true);
    expect(badges(view.group)).toEqual([]);

    view.update(busy({ [a!.id]: "digesting", [b!.id]: "walledOff" }));
    const shown = badges(view.group);
    expect(shown.map(([id]) => id).sort()).toEqual([a!.id, b!.id].sort());
    // Digesting and walling off wear different badges.
    expect(shown[0]![1]).not.toBe(shown[1]![1]);

    view.update(base);
    expect(badges(view.group)).toEqual([]);
    view.dispose();
  });
});
