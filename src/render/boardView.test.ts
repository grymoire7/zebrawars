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
    const board = createBoard(5, 5);
    const heated = (levels: readonly number[]) => ({
      board: {
        ...board,
        tiles: board.tiles.map((t, i) => ({
          ...t,
          inflammation: levels[i] ?? 0,
        })),
      },
    });
    const view = createBoardView(scene as never, { board });

    // Gather every resource that is ever attached: each heat level, both chip looks, the option
    // mark, and the hover and selected ring of every tile.
    const owned = new Set<Disposable>();
    const collect = () =>
      view.group.traverse((o) => {
        const { geometry, material } = o as MeshLike;
        if (geometry) owned.add(geometry);
        if (material) owned.add(material);
        if (material?.map) owned.add(material.map);
      });
    view.update(heated([1, 2, 3]));
    view.setOptions([{ x: 0, y: 0 }]);
    view.setVessels([
      { x: 1, y: 1 },
      { x: 3, y: 3 },
    ]);
    view.setForecast([
      { at: { x: 1, y: 1 }, before: 0, after: 1, causes: [] },
      { at: { x: 2, y: 1 }, before: 0, after: 2, causes: [] },
    ]);
    collect();
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++) {
        view.setHover({ x, y });
        view.setSelected({ x, y });
        collect();
      }
    // Then leave most of them unattached, so dispose has to free the spares too.
    view.update(heated([1, 1, 1]));
    view.setForecast([]);
    view.setVessels([]);
    view.setHover({ x: 3, y: 2 });
    view.setSelected({ x: 1, y: 4 });
    const freed = new Set<Disposable>();
    for (const o of owned) o.addEventListener("dispose", () => freed.add(o));

    expect(children).toContain(view.group);
    view.dispose();
    expect(children).not.toContain(view.group);
    expect(owned.size).toBeGreaterThan(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
  });
});
