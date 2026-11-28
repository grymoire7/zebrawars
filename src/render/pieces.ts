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

/** A lone dot's radius; dots that share a tile shrink so they never touch (see `dotSlots`). */
const SOLO_RADIUS = 0.11;
/** Up to four dots: the centre and three ring slots that are not neighbours on the ring. */
const FEW_RADIUS = 0.095;
/** Five or more: ring neighbours sit 2 * RING_RADIUS * sin(PI / 7) (about 0.226) apart. */
const MANY_RADIUS = 0.08;

/** The radius each of `n` dots on one tile is drawn at. */
export function dotRadius(n: number): number {
  if (n <= 1) return SOLO_RADIUS;
  return n <= 4 ? FEW_RADIUS : MANY_RADIUS;
}

/** How far a drawn dot reaches from its centre: a flattened cell or an outlined bead, whichever is wider. */
export function dotHalfExtent(n: number): number {
  const r = dotRadius(n);
  return Math.max(NEUTROPHIL_FLATTEN[0] * r, r + BEAD_OUTLINE);
}

const RING_RADIUS = 0.26;
const RING_SLOTS = DOT_CAP - 1;
/** Ring places in arrival order: the first three are never ring neighbours, so a few dots spread out. */
const RING_ORDER = [0, 2, 4, 1, 3, 5, 6];

/** Slot i, in tile-local units: the centre, then seven around a ring. */
function slot(i: number): { x: number; z: number } {
  if (i === 0) return { x: 0, z: 0 };
  const a = -Math.PI / 2 + (RING_ORDER[i - 1]! * 2 * Math.PI) / RING_SLOTS;
  return { x: Math.cos(a) * RING_RADIUS, z: Math.sin(a) * RING_RADIUS };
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
