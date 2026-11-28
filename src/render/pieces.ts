import * as THREE from "three";
import { hex } from "../theme/palette";

/** Neutrophil cell look, shared by the lung swarm view and the skin game. */
export const NEUTROPHIL_COLOR = hex("swarm");
/** The x, y, z scale applied to each (unit-size) cell. */
export const NEUTROPHIL_FLATTEN: readonly [number, number, number] = [
  1.3, 0.6, 1.3,
];

/** How much larger the back-face outline sphere is than its bead. */
export const BEAD_OUTLINE = 0.022;

/** Adds one bead (a filled sphere plus its inverted-hull outline) to `body`. */
export function addBead(
  body: THREE.Group,
  fill: THREE.Material,
  outline: THREE.Material,
  sphere: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  r: number,
): void {
  const m = new THREE.Mesh(sphere, fill);
  m.position.set(x, y, z);
  m.scale.setScalar(r);
  body.add(m);
  const o = new THREE.Mesh(sphere, outline);
  o.position.set(x, y, z);
  o.scale.setScalar(r + BEAD_OUTLINE);
  body.add(o);
}

/** Most dots a tile shows. */
export const DOT_CAP = 8;

const RING_RADIUS = 0.22;
const OUTER_RADIUS = 0.33;

/** Slot i, in tile-local units: a centre, then six on a ring, then one on the outer ring. */
function slot(i: number): { x: number; z: number } {
  if (i === 0) return { x: 0, z: 0 };
  if (i <= 6) {
    const a = ((i - 1) * Math.PI) / 3;
    return { x: Math.cos(a) * RING_RADIUS, z: Math.sin(a) * RING_RADIUS };
  }
  const a = Math.PI / 6;
  return { x: Math.cos(a) * OUTER_RADIUS, z: Math.sin(a) * OUTER_RADIUS };
}

/**
 * Where to put `n` dots on a tile. The first k positions are the same whatever n >= k, so a dot
 * never jumps when another arrives; beyond DOT_CAP no more are placed.
 */
export function dotSlots(n: number): readonly { x: number; z: number }[] {
  return Array.from({ length: Math.min(Math.max(n, 0), DOT_CAP) }, (_, i) =>
    slot(i),
  );
}
