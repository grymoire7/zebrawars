import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAIR_MARK, pairMarkText } from "../app/info";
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

describe("the big-germ mark (#92)", () => {
  const germ = (id: string, size: number) => ({
    id,
    kind: "aspergillus" as const,
    size,
    at: { x: 0, y: 0 },
    hidden: false,
  });
  const marked = (view: ReturnType<typeof createGermView>) => {
    const ids: string[] = [];
    view.group.traverse((o) => {
      if (o.name === PAIR_MARK && o.visible)
        ids.push(o.parent!.userData.germId);
    });
    return ids.sort();
  };

  const setUp = (bigGermSize: number | null) => {
    const view = createGermView(fakeScene() as never, (c) => vec3(c.x, 0, c.y));
    view.update({
      settings: { bigGermSize },
      germs: [germ("p1", 2), germ("p2", 3), germ("p3", 4)],
    } as never);
    return view;
  };

  it("marks the germs at or above the big size", () => {
    expect(marked(setUp(3))).toEqual(["p2", "p3"]);
  });

  it("marks nothing with big germs off", () => {
    expect(marked(setUp(null))).toEqual([]);
  });

  it("drops the mark when a bite shrinks the germ below the big size, and restores it", () => {
    const view = setUp(3);
    view.setSize("p2", 2);
    expect(marked(view)).toEqual(["p3"]);
    view.setSize("p2", 3);
    expect(marked(view)).toEqual(["p2", "p3"]);
  });

  const tagText = (view: ReturnType<typeof createGermView>, id: string) => {
    let text: string | undefined;
    view.group.traverse((o) => {
      if (o.name === PAIR_MARK && o.parent!.userData.germId === id)
        text = o.userData.text;
    });
    return text;
  };

  it("counts the swarms ordered onto a big germ on its tag (#93), through a redraw", () => {
    const view = setUp(3);
    expect(tagText(view, "p2")).toBe(pairMarkText(0));
    view.setPairs(new Map([["p2", 1]]));
    expect(tagText(view, "p2")).toBe(pairMarkText(1));
    expect(tagText(view, "p3")).toBe(pairMarkText(0));
    view.update({
      settings: { bigGermSize: 3 },
      germs: [germ("p1", 2), germ("p2", 3), germ("p3", 4)],
    } as never);
    expect(tagText(view, "p2")).toBe(pairMarkText(1));
    view.setPairs(new Map([["p2", 2]]));
    expect(tagText(view, "p2")).toBe(pairMarkText(2));
  });
});
