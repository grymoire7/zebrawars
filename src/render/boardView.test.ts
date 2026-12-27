import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBoard } from "../sim/board";
import { hex } from "../theme/palette";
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

/** A scene that takes the view and does nothing with it. */
const scene = { add() {}, remove() {} };

describe("boardView forecast flames", () => {
  interface Drawn {
    readonly visible: boolean;
    readonly renderOrder: number;
    readonly position: { readonly x: number; readonly y: number };
    readonly material?: { readonly depthTest?: boolean };
  }
  const flames = (view: ReturnType<typeof createBoardView>) => {
    const out: Drawn[] = [];
    view.group.traverse((o) => {
      const d = o as unknown as Drawn;
      if (d.visible && (d.renderOrder === -1 || d.renderOrder > 10))
        out.push(d);
    });
    return out;
  };
  it("draws a flame over the incoming ring on a door a group lands on, and flat elsewhere", () => {
    const view = createBoardView(scene as never, { board: createBoard(5, 5) });
    view.setForecast(
      [
        { at: { x: 1, y: 1 }, before: 0, after: 1, causes: [] },
        { at: { x: 0, y: 2 }, before: 0, after: 1, causes: [] },
      ],
      [],
      [{ x: 0, y: 2 }],
    );
    const [flat, raised] = flames(view).sort(
      (a, b) => b.position.x - a.position.x,
    );
    expect(flat).toMatchObject({ renderOrder: -1 });
    expect(raised!.renderOrder).toBeGreaterThan(10);
    expect(raised!.material?.depthTest).toBe(false);
    expect(raised!.position.y).toBeGreaterThan(flat!.position.y);
    // Without a ring it lies flat again.
    view.setForecast([{ at: { x: 0, y: 2 }, before: 0, after: 1, causes: [] }]);
    expect(flames(view).map((f) => f.renderOrder)).toEqual([-1]);
  });
});

describe("boardView marks without colour (#127)", () => {
  // The order colour is as light as healthy tissue, so in greyscale only a dark edge shows it.
  const DARK_EDGE = hex("mark-halo");
  interface Mark {
    readonly visible: boolean;
    readonly position: { readonly y: number };
    readonly children: readonly Mark[];
    readonly material?: { readonly color?: { getHex(): number } };
  }
  const colours = (view: ReturnType<typeof createBoardView>) => {
    const out: number[] = [];
    const walk = (m: Mark) => {
      if (!m.visible) return;
      if (m.material?.color) out.push(m.material.color.getHex());
      m.children.forEach(walk);
    };
    walk(view.group as unknown as Mark);
    return out;
  };
  const edges = (view: ReturnType<typeof createBoardView>) =>
    colours(view).filter((c) => c === DARK_EDGE).length;
  const newView = () =>
    createBoardView(scene as never, { board: createBoard(5, 5) });

  it("edges the selected swarm's frame, and not the hovered tile's", () => {
    const view = newView();
    view.setHover({ x: 1, y: 1 });
    expect(edges(view)).toBe(0);
    view.setSelected({ x: 2, y: 2 });
    expect(edges(view)).toBe(1);
    view.setSelected(null);
    expect(edges(view)).toBe(0);
  });

  it("edges each tile the selected swarm can move to", () => {
    const view = newView();
    view.setOptions([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(edges(view)).toBe(2);
    view.setOptions([]);
    expect(edges(view)).toBe(0);
  });
});
