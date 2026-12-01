import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPathogenView } from "./pathogenView";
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

const KINDS = ["strep", "staph", "burkholderia", "aspergillus"] as const;

describe("pathogen view dispose", () => {
  it("leaves the scene and frees its geometry and materials but not the shared badges", () => {
    const scene = fakeScene();
    const view = createPathogenView(scene as never, (c) => vec3(c.x, 0, c.y));
    // Every kind at once, so every kind material, the rim and the outline are attached.
    view.update({
      pathogens: KINDS.map((kind, i) => ({
        id: `p${i}`,
        kind,
        size: i + 1,
        at: { x: i, y: 0 },
        hidden: false,
      })),
    } as never);
    const owned = ownedBy(view.group);
    // Sphere, spike and rim geometry; four kind materials, the outline and the rim material.
    expect(owned.size).toBe(9);
    const badges = spriteMaterials(view.group);
    expect(badges.size).toBeGreaterThan(0);
    const freed = watchFreed([...owned, ...badges]);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    // Badge materials and their textures come from the shared label cache and must survive.
    for (const b of badges) expect(freed.has(b)).toBe(false);
    expect(() => view.dispose()).not.toThrow();
  });
});
