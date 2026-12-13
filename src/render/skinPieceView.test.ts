import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SkinTile } from "../sim/skin/rules";
import { BEAD_OUTLINE, DOT_CAP, NEUTROPHIL_FLATTEN, dotRadius } from "./pieces";

// This test may not import three.js (lint), so it reads the scene graph by shape.
interface Disposable {
  addEventListener(type: "dispose", fn: () => void): void;
}
interface Node {
  readonly isMesh?: boolean;
  readonly isSprite?: boolean;
  readonly geometry?: Disposable;
  readonly material?: Disposable;
  readonly children: readonly Node[];
  readonly position: { x: number; y: number; z: number };
  readonly scale: { x: number; y: number; z: number };
}

// Reduced motion is read through calm(), so the test sets it directly.
let reduced = false;
vi.mock("./motion", () => ({ calm: () => reduced }));

const { createSkinPieceView } = await import("./skinPieceView");

beforeEach(() => {
  reduced = false;
});

/** A stand-in scene: just enough parenting for `add` and `remove`. */
function fakeScene() {
  const children: unknown[] = [];
  const scene = {
    children,
    add(g: { parent: unknown }) {
      g.parent = scene;
      children.push(g);
    },
    remove(g: { parent: unknown }) {
      children.splice(children.indexOf(g), 1);
      g.parent = null;
    },
  };
  return scene;
}

/** Tile (x, y) sits at world (x, 0, y), so a pile's tile reads straight off its position. */
const tilePosition = (c: { x: number; y: number }) =>
  ({ x: c.x, y: 0, z: c.y }) as never;

const EMPTY: SkinTile = { owner: null, dots: 0 };
const board = (patch: Record<number, SkinTile>): SkinTile[] =>
  Array.from({ length: 25 }, (_, i) => patch[i] ?? EMPTY);

function setup() {
  const scene = fakeScene();
  const view = createSkinPieceView(scene as never, tilePosition);
  const group = view.group as unknown as Node;
  /** The pile drawn on tile i, if any. */
  const pile = (i: number) =>
    group.children.find(
      (p) => p.position.x === i % 5 && p.position.z === Math.floor(i / 5),
    );
  const meshes = (p: Node) => p.children.filter((c) => c.isMesh);
  return { scene, view, group, pile, meshes };
}

describe("skin piece view", () => {
  it("draws at most DOT_CAP cells on a crowded tile, and no badge", () => {
    const { view, pile, meshes } = setup();
    view.show(board({ 6: { owner: "player", dots: 12 } }));
    const p = pile(6)!;
    expect(meshes(p)).toHaveLength(DOT_CAP);
    expect(p.children.filter((c) => c.isSprite)).toHaveLength(0);
    expect(p.children).toHaveLength(DOT_CAP);
  });

  it("draws a germ's dots as outlined beads, two meshes each", () => {
    const { view, pile, meshes } = setup();
    view.show(board({ 3: { owner: "germ", dots: 3 } }));
    expect(meshes(pile(3)!)).toHaveLength(6);
  });

  it("draws cells and beads at the shared dot radius for their count", () => {
    const { view, pile, meshes } = setup();
    view.show(
      board({
        0: { owner: "player", dots: 1 },
        1: { owner: "player", dots: 5 },
        2: { owner: "germ", dots: 1 },
        3: { owner: "germ", dots: 5 },
      }),
    );
    for (const [tile, n] of [
      [0, 1],
      [1, 5],
    ] as const)
      for (const cell of meshes(pile(tile)!))
        expect(cell.scale.x).toBeCloseTo(
          NEUTROPHIL_FLATTEN[0] * dotRadius(n),
          12,
        );
    for (const [tile, n] of [
      [2, 1],
      [3, 5],
    ] as const) {
      // Each bead is its fill, then its outline a little larger.
      const [fill, outline] = meshes(pile(tile)!);
      expect(fill!.scale.x).toBeCloseTo(dotRadius(n), 12);
      expect(outline!.scale.x).toBeCloseTo(dotRadius(n) + BEAD_OUTLINE, 12);
    }
  });

  it("draws nothing on empty or blocked tiles", () => {
    const { view, group } = setup();
    // A blocked tile is unowned with no dots.
    view.show(board({}));
    expect(group.children).toHaveLength(0);
  });

  it("keeps every pile at rest under reduced motion, even one that just popped", () => {
    const { view, group } = setup();
    view.show(
      board({ 0: { owner: "player", dots: 1 }, 7: { owner: "germ", dots: 2 } }),
      [0, 7],
    );
    reduced = true;
    for (let k = 0; k < 5; k++) {
      view.tick(0.05);
      for (const p of group.children) {
        expect(p.scale).toMatchObject({ x: 1, y: 1, z: 1 });
        expect(p.position.y).toBe(0);
      }
    }
  });

  it("pulses a popped pile when motion is allowed", () => {
    const { view, pile } = setup();
    view.show(board({ 0: { owner: "player", dots: 1 } }), [0]);
    view.tick(0.1);
    expect(pile(0)!.scale.x).toBeGreaterThan(1);
  });

  it("frees its geometry and materials and leaves the scene on dispose", () => {
    const { scene, view, group, pile } = setup();
    view.show(
      board({ 0: { owner: "player", dots: 1 }, 1: { owner: "germ", dots: 1 } }),
    );
    const owned = new Set<Disposable>();
    for (const p of [pile(0)!, pile(1)!])
      for (const c of p.children)
        if (c.isMesh) {
          owned.add(c.geometry!);
          owned.add(c.material!);
        }
    // One shared sphere, the cell material, the bead fill and the bead outline.
    expect(owned.size).toBe(4);
    const freed = new Set<Disposable>();
    for (const o of owned) o.addEventListener("dispose", () => freed.add(o));

    expect(scene.children).toContain(group);
    view.dispose();
    expect(scene.children).not.toContain(group);
    for (const o of owned) expect(freed.has(o)).toBe(true);
  });
});
