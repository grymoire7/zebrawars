import * as THREE from "three";

// Helpers for the view dispose tests. Test files may not import three.js (lint), so this module
// holds the one thing they need from it (a real vector) and reads scene graphs by shape. Nothing
// in the app imports it.

export interface Disposable {
  addEventListener(type: "dispose", fn: () => void): void;
}

interface Node {
  readonly isMesh?: boolean;
  readonly isInstancedMesh?: boolean;
  readonly isSprite?: boolean;
  readonly geometry?: Disposable;
  readonly material?: unknown;
  traverse(fn: (o: Node) => void): void;
}

/** A world point whose methods (`add`, `clone`, `lerp`) the views call. */
export const vec3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A stand-in scene: just enough parenting for `add` and `remove`. */
export function fakeScene() {
  const children: unknown[] = [];
  const scene = {
    children,
    add(g: { parent: unknown }) {
      g.parent = scene;
      children.push(g);
    },
    remove(g: { parent: unknown }) {
      const i = children.indexOf(g);
      if (i >= 0) children.splice(i, 1);
      g.parent = null;
    },
  };
  return scene;
}

/**
 * A canvas whose 2D context accepts any drawing call, enough to build a texture without a DOM.
 * Text measures roughly as the 40px bold label font does, so a label's width follows its text.
 */
const pen: unknown = new Proxy(() => pen, {
  get: (_, key) =>
    key === "measureText"
      ? (text: string) => ({ width: text.length * 20 })
      : key === Symbol.toPrimitive
        ? () => 0
        : pen,
  apply: () => pen,
  set: () => true,
});
const fakeCanvas = () => ({ width: 0, height: 0, getContext: () => pen });
export const fakeDocument = { createElement: fakeCanvas };
export const fakeWindow = {
  location: { search: "" },
  matchMedia: () => ({ matches: false }),
};

const materialsOf = (m: unknown): (Disposable & { map?: Disposable })[] =>
  (Array.isArray(m) ? m : [m]) as (Disposable & { map?: Disposable })[];

/**
 * Everything a group's meshes use right now: geometry, material, its texture, and each instanced
 * mesh itself (its instance buffers are freed by its own dispose). Sprites are left out: their
 * materials are usually the shared label cache, so a test names the ones a view owns.
 */
export function ownedBy(group: object): Set<Disposable> {
  const owned = new Set<Disposable>();
  (group as Node).traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) owned.add(o as unknown as Disposable);
    owned.add(o.geometry!);
    for (const m of materialsOf(o.material)) {
      owned.add(m);
      if (m.map) owned.add(m.map);
    }
  });
  return owned;
}

/** The materials (and their textures) of every sprite in the group. */
export function spriteMaterials(group: object): Set<Disposable> {
  const found = new Set<Disposable>();
  (group as Node).traverse((o) => {
    if (!o.isSprite) return;
    for (const m of materialsOf(o.material)) {
      found.add(m);
      if (m.map) found.add(m.map);
    }
  });
  return found;
}

/** Listens for each one's `dispose` event; the returned set fills as they are freed. */
export function watchFreed(things: Iterable<Disposable>): Set<Disposable> {
  const freed = new Set<Disposable>();
  for (const t of things) t.addEventListener("dispose", () => freed.add(t));
  return freed;
}
