import { describe, expect, it } from "vitest";
import { createGranulomaView } from "./granulomaView";
import { fakeScene, ownedBy, vec3, watchFreed } from "./viewTestKit";

describe("granuloma view dispose", () => {
  it("leaves the scene and frees its geometry and every lump and core material", () => {
    const scene = fakeScene();
    const view = createGranulomaView(scene as never, (c) => vec3(c.x, 0, c.y));
    // One sealed over a germ (has a core) and one empty, so every material is attached.
    view.update({
      granulomas: [
        { id: "g1", at: { x: 1, y: 1 }, contents: [{}] },
        { id: "g2", at: { x: 2, y: 2 }, contents: [] },
      ],
    } as never);
    const owned = ownedBy(view.group);
    // One box geometry, two lump materials and the core material.
    expect(owned.size).toBe(4);
    const freed = watchFreed(owned);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    expect(() => view.dispose()).not.toThrow();
  });

  it("disposes before anything was drawn", () => {
    const scene = fakeScene();
    const view = createGranulomaView(scene as never, (c) => vec3(c.x, 0, c.y));
    expect(() => view.dispose()).not.toThrow();
    expect(scene.children).not.toContain(view.group);
  });
});
