import * as THREE from "three";
import { labelMaterial, sizeLabel } from "./labels";
import { calm } from "./motion";
import {
  NEUTROPHIL_COLOR,
  NEUTROPHIL_FLATTEN,
  addBead,
  dotSlots,
} from "./pieces";
import { KIND_COLOR } from "./pathogenView";
import { SKIN_SIZE } from "../sim/skin/boards";
import type { SkinTile } from "../sim/skin/rules";
import type { Coord } from "../sim/types";
import { hex } from "../theme/palette";

export interface SkinPieceView {
  readonly group: THREE.Group;
  /**
   * Rebuilds the cells on every tile. `marks[i]` is tile i's badge text (empty for none; a blocked
   * tile's mark means none either). Tiles in `pop` do a short scale pulse.
   */
  show(
    tiles: readonly SkinTile[],
    marks: readonly string[],
    pop?: readonly number[],
  ): void;
  /** Pulse and idle bob; both are skipped under reduced motion. */
  tick(dtSeconds: number): void;
  dispose(): void;
}

const CELL_RADIUS = 0.11;
const BADGE_HEIGHT = 0.3;
const PULSE_SECONDS = 0.35;
const PULSE_SIZE = 0.45;
const BLOCKED_MARK = "■";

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
    show(tiles, marks, pop = []) {
      clear();
      tiles.forEach((tile, i) => {
        if (tile.owner === null || tile.dots <= 0) return;
        const mark = marks[i] ?? "";
        if (mark === BLOCKED_MARK) return;
        const root = new THREE.Group();
        root.position.copy(
          tilePosition({ x: i % SKIN_SIZE, y: Math.floor(i / SKIN_SIZE) }),
        );
        for (const s of dotSlots(tile.dots)) {
          if (tile.owner === "player") {
            const cell = new THREE.Mesh(sphereGeo, cellMat);
            cell.position.set(s.x, 0.1, s.z);
            cell.scale.set(
              NEUTROPHIL_FLATTEN[0] * CELL_RADIUS,
              NEUTROPHIL_FLATTEN[1] * CELL_RADIUS,
              NEUTROPHIL_FLATTEN[2] * CELL_RADIUS,
            );
            root.add(cell);
          } else {
            addBead(
              root,
              beadMat,
              outlineMat,
              sphereGeo,
              s.x,
              0.12,
              s.z,
              CELL_RADIUS,
            );
          }
        }
        if (mark !== "") {
          const badge = new THREE.Sprite(
            labelMaterial(mark, {
              background: "rgba(20,22,28,0.92)",
            }),
          );
          badge.position.set(-0.3, 0.3, 0.32);
          badge.renderOrder = 12;
          sizeLabel(badge, BADGE_HEIGHT);
          root.add(badge);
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
    // Label materials come from labels.ts's shared cache, so they are left alone.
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
