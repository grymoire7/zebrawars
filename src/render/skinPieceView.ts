import * as THREE from "three";
import { calm } from "./motion";
import {
  NEUTROPHIL_COLOR,
  NEUTROPHIL_FLATTEN,
  addBead,
  dotRadius,
  dotSlots,
} from "./pieces";
import { KIND_COLOR } from "./germView";
import { SKIN_SIZE } from "../sim/skin/boards";
import type { SkinTile } from "../sim/skin/rules";
import type { Coord } from "../sim/types";
import { hex } from "../theme/palette";

export interface SkinPieceView {
  readonly group: THREE.Group;
  /**
   * Rebuilds the cells on every tile: neutrophils as flat discs, the germ as outlined beads, so
   * the sides differ by shape as well as color. Tiles in `pop` do a short scale pulse.
   */
  show(tiles: readonly SkinTile[], pop?: readonly number[]): void;
  /** Pulse and idle bob; both are skipped under reduced motion. */
  tick(dtSeconds: number): void;
  dispose(): void;
}

const PULSE_SECONDS = 0.35;
const PULSE_SIZE = 0.45;

export function createSkinPieceView(
  scene: THREE.Scene,
  tilePosition: (c: Coord) => THREE.Vector3,
): SkinPieceView {
  const group = new THREE.Group();
  scene.add(group);

  const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
  const cellMat = new THREE.MeshStandardMaterial({
    color: NEUTROPHIL_COLOR,
    roughness: 0.6,
  });
  const beadMat = new THREE.MeshStandardMaterial({
    color: KIND_COLOR.strep,
    roughness: 0.6,
  });
  const outlineMat = new THREE.MeshBasicMaterial({
    color: hex("mark-halo"),
    side: THREE.BackSide,
  });

  interface Pile {
    readonly root: THREE.Group;
    readonly homeY: number;
    pulse: number;
  }
  let piles: Pile[] = [];
  let clock = 0;

  const clear = () => {
    group.clear();
    piles = [];
  };

  return {
    group,
    show(tiles, pop = []) {
      clear();
      tiles.forEach((tile, i) => {
        if (tile.owner === null || tile.dots <= 0) return;
        const root = new THREE.Group();
        root.position.copy(
          tilePosition({ x: i % SKIN_SIZE, y: Math.floor(i / SKIN_SIZE) }),
        );
        const r = dotRadius(tile.dots);
        for (const s of dotSlots(tile.dots)) {
          if (tile.owner === "player") {
            const cell = new THREE.Mesh(sphereGeo, cellMat);
            cell.position.set(s.x, 0.1, s.z);
            cell.scale.set(
              NEUTROPHIL_FLATTEN[0] * r,
              NEUTROPHIL_FLATTEN[1] * r,
              NEUTROPHIL_FLATTEN[2] * r,
            );
            root.add(cell);
          } else {
            addBead(root, beadMat, outlineMat, sphereGeo, s.x, 0.12, s.z, r);
          }
        }
        group.add(root);
        piles.push({
          root,
          homeY: root.position.y,
          pulse: pop.includes(i) ? 1 : 0,
        });
      });
    },
    tick(dt) {
      clock += dt;
      const still = calm();
      piles.forEach((p, k) => {
        p.pulse = still ? 0 : Math.max(0, p.pulse - dt / PULSE_SECONDS);
        p.root.scale.setScalar(1 + PULSE_SIZE * Math.sin(p.pulse * Math.PI));
        p.root.position.y =
          p.homeY + (still ? 0 : Math.sin(clock * 1.6 + k * 1.7) * 0.012);
      });
    },
    dispose() {
      clear();
      scene.remove(group);
      sphereGeo.dispose();
      cellMat.dispose();
      beadMat.dispose();
      outlineMat.dispose();
    },
  };
}
