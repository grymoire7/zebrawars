import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBoard } from "../sim/board";
import { createBoardView } from "./boardView";

// This test may not import three.js (lint), so it reads the meshes by shape.
interface Disposable {
  addEventListener(type: "dispose", fn: () => void): void;
}
interface MeshLike {
  readonly geometry?: Disposable;
  readonly material?: Disposable & { readonly map?: Disposable | null };
}

// No DOM here: a canvas whose 2D context accepts any drawing call, enough to build the textures.
const anything: unknown = new Proxy(() => anything, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : anything),
  apply: () => anything,
  set: () => true,
});
const fakeCanvas = () => ({ width: 0, height: 0, getContext: () => anything });

beforeEach(() => {
  vi.stubGlobal("document", { createElement: fakeCanvas });
  vi.stubGlobal("window", {
    location: { search: "" },
    matchMedia: () => ({ matches: true }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("boardView dispose", () => {
  it("leaves the scene and frees every geometry, material and texture it made", () => {
    // A stand-in scene: just enough parenting for `add` and `removeFromParent`.
    const children: unknown[] = [];
    const scene = {
      add(g: { parent: unknown }) {
        g.parent = scene;
        children.push(g);
      },
      remove(g: unknown) {
        children.splice(children.indexOf(g), 1);
      },
    };
    const view = createBoardView(scene as never, { board: createBoard(5, 5) });
    // Bring up the lazily made marks too, so they are counted.
    view.setOptions([{ x: 0, y: 0 }]);
    view.setForecast([{ at: { x: 1, y: 1 }, before: 0, after: 2, causes: [] }]);
    view.setHover({ x: 2, y: 2 });

    const freed = new Set<Disposable>();
    const owned = new Set<Disposable>();
    view.group.traverse((o) => {
      const { geometry, material } = o as MeshLike;
      if (geometry) owned.add(geometry);
      if (material) owned.add(material);
      if (material?.map) owned.add(material.map);
    });
    for (const o of owned) o.addEventListener("dispose", () => freed.add(o));

    expect(children).toContain(view.group);
    view.dispose();
    expect(children).not.toContain(view.group);
    expect(owned.size).toBeGreaterThan(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
  });
});
