import * as THREE from "three";
import { basePlaneUnits, createGlowTexture } from "./tissueTexture";

export interface GlowView {
  readonly group: THREE.Group;
  /** Medication glow strength, 0..1. 0 hides it. */
  setGlow(glow: number): void;
  /** Slow breathing of the glow. */
  tick(dtSeconds: number): void;
  /** Leaves the scene and frees the plane, its material and its texture. */
  dispose(): void;
}

const MAX_OPACITY = 0.32;

export function createGlowView(
  scene: THREE.Scene,
  extent: { width: number; depth: number },
): GlowView {
  const group = new THREE.Group();
  scene.add(group);
  const units = basePlaneUnits({ width: extent.width, height: extent.depth });
  const mat = new THREE.MeshBasicMaterial({
    map: createGlowTexture(units),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0,
  });
  const geo = new THREE.PlaneGeometry(units, units);
  geo.rotateX(-Math.PI / 2);
  const plane = new THREE.Mesh(geo, mat);
  // Same height as the base (just above it) and the same centre, so there is no parallax gap.
  plane.position.y = -0.19;
  plane.visible = false;
  group.add(plane);
  let level = 0;
  let clock = 0;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const apply = () => {
    const breathe = calm.matches ? 1 : 0.9 + 0.1 * Math.sin(clock * 1.4);
    mat.opacity = MAX_OPACITY * level * breathe;
    plane.visible = level > 0.01;
  };
  return {
    group,
    setGlow(glow) {
      level = Math.min(1, Math.max(0, glow));
      apply();
    },
    tick(dt) {
      clock += dt;
      apply();
    },
    dispose() {
      scene.remove(group);
      geo.dispose();
      mat.map?.dispose();
      mat.dispose();
    },
  };
}
