import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGermView } from "./germView";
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

describe("germ view dispose", () => {
  it("leaves the scene and frees its geometry and materials but not the shared badges", () => {
    const scene = fakeScene();
    const view = createGermView(scene as never, (c) => vec3(c.x, 0, c.y));
    // Every kind at once, so every kind material, the rim and the outline are attached.
    view.update({
      settings: { bigGermSize: null },
      germs: KINDS.map((kind, i) => ({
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

describe("a big germ's token", () => {
  it("carries only its size badge: the number is the big-germ cue", () => {
    const view = createGermView(fakeScene() as never, (c) => vec3(c.x, 0, c.y));
    view.update({
      settings: { bigGermSize: 3 },
      germs: [
        {
          id: "p1",
          kind: "aspergillus",
          size: 4,
          at: { x: 0, y: 0 },
          hidden: false,
        },
      ],
    } as never);
    let sprites = 0;
    view.group.traverse((o) => {
      if ((o as { isSprite?: boolean }).isSprite) sprites++;
    });
    expect(sprites).toBe(1);
  });
});

describe("a germ view without badges", () => {
  it("draws each germ, with its shell's ring, and no size badge", () => {
    const parts = (kind: (typeof KINDS)[number], badges: boolean) => {
      const view = createGermView(
        fakeScene() as never,
        (c) => vec3(c.x, 0, c.y),
        { badges },
      );
      view.update({
        settings: { bigGermSize: null },
        germs: [{ id: "p1", kind, size: 1, at: { x: 0, y: 0 }, hidden: false }],
      } as never);
      let sprites = 0;
      let meshes = 0;
      view.group.traverse((o) => {
        if ((o as { isSprite?: boolean }).isSprite) sprites++;
        if ((o as { isMesh?: boolean }).isMesh) meshes++;
      });
      return { sprites, meshes };
    };
    for (const kind of KINDS) {
      const pictured = parts(kind, false);
      const onBoard = parts(kind, true);
      expect(onBoard.sprites).toBe(1);
      expect(pictured).toEqual({ sprites: 0, meshes: onBoard.meshes });
    }
  });
});
