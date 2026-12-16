import * as THREE from "three";
import { labelMaterial, sizeLabel } from "./labels";
import {
  GERM_KINDS,
  type GermShape,
  type GermKindDef,
  type GermKindId,
} from "../sim/germs";
import type { BattleState, Coord, Germ, GermId } from "../sim/types";
import { hex, PALETTE } from "../theme/palette";
import { calm } from "./motion";
import { addBead } from "./pieces";
import { PAIR_MARK, pairMarkText } from "../app/info";

export interface GermView {
  readonly group: THREE.Group;
  /**
   * Rebuilds tokens from the germs given (state's by default). Reads only; never mutates it.
   * Playback passes extra not-yet-born germs so it can grow them in.
   */
  update(state: BattleState, germs?: readonly Germ[]): void;
  /** Playback pose: uniform scale, vertical squash and a world offset from the tile. */
  setPose(
    id: GermId,
    scale: number,
    squash: number,
    dx: number,
    dy: number,
    dz: number,
  ): void;
  /** Shows a different size (body scale and size badge) without rebuilding everything. */
  setSize(id: GermId, size: number): void;
  /** Resets every pose to rest. */
  clearPoses(): void;
  /** Germs that will grow next turn swell slowly (a static token under reduced motion). */
  setGrowing(ids: readonly GermId[]): void;
  /**
   * How many swarms the pending orders send onto each big germ (#93): its pair tag reads
   * pairMarkText of the count. Kept through update; an empty map puts every tag back to "pair".
   */
  setPairs(ordered: ReadonlyMap<GermId, number>): void;
  /** Gentle idle bob so tokens read as alive. */
  tick(dtSeconds: number): void;
  /**
   * Leaves the scene and frees the geometry and materials it made. The size badges come from the
   * shared label cache (labels.ts), so they are left alone.
   */
  dispose(): void;
}

// Colour names the germ, shape names the growth shape, and the rim names sealed vs leaky.
// Staph is teal, not strep's orange, so the two round bacteria differ in hue as well as the rim.
export const KIND_COLOR: Record<GermKindId, number> = {
  strep: hex("strep"),
  staph: hex("staph"),
  burkholderia: hex("burkholderia"),
  aspergillus: hex("aspergillus"),
};
const RIM_COLOR = hex("sealed-rim");
const BADGE_HEIGHT = 0.34;
/** The big-germ mark's height (#92): a PAIR_MARK pill in the swarm colour beside the size badge. */
const PAIR_HEIGHT = 0.3;

// A rod: three beads in a straight line (drawn for kinds with look "rod").
const ROD: readonly (readonly [number, number, number, number])[] = [
  [-0.2, 0.15, 0, 0.12],
  [0, 0.15, 0, 0.12],
  [0.2, 0.15, 0, 0.12],
];
// Fixed offsets (unit-ish sphere packing) so every bacterium cluster looks the same.
const CLUSTER: readonly (readonly [number, number, number, number])[] = [
  [0, 0.2, 0, 0.17],
  [0.17, 0.12, 0.05, 0.13],
  [-0.15, 0.13, 0.08, 0.13],
  [0.04, 0.12, -0.17, 0.13],
  [-0.08, 0.12, -0.12, 0.11],
  [0.12, 0.13, 0.15, 0.12],
  [-0.16, 0.1, -0.02, 0.1],
  [0.02, 0.32, 0.04, 0.1],
];

const SPIKES = 12;
const bodyScale = (size: number) => 0.7 + 0.2 * Math.min(size, 3);

export function createGermView(
  scene: THREE.Scene,
  tilePosition: (c: Coord) => THREE.Vector3,
): GermView {
  const group = new THREE.Group();
  scene.add(group);

  const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
  const spikeGeo = new THREE.ConeGeometry(0.05, 0.3, 6);
  spikeGeo.translate(0, 0.15, 0);
  const rimGeo = new THREE.TorusGeometry(0.4, 0.045, 8, 28);
  rimGeo.rotateX(Math.PI / 2);
  const mats: Record<GermKindId, THREE.MeshStandardMaterial> = {
    strep: new THREE.MeshStandardMaterial({
      color: KIND_COLOR.strep,
      roughness: 0.6,
    }),
    staph: new THREE.MeshStandardMaterial({
      color: KIND_COLOR.staph,
      roughness: 0.6,
    }),
    burkholderia: new THREE.MeshStandardMaterial({
      color: KIND_COLOR.burkholderia,
      roughness: 0.6,
    }),
    aspergillus: new THREE.MeshStandardMaterial({
      color: KIND_COLOR.aspergillus,
      roughness: 0.7,
    }),
  };
  // Inverted hull: a slightly larger back-face copy in the halo colour reads as a thin dark
  // silhouette outline, so tokens stay readable on hot tiles.
  const outlineMat = new THREE.MeshBasicMaterial({
    color: hex("mark-halo"),
    side: THREE.BackSide,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: RIM_COLOR,
    roughness: 0.3,
    metalness: 0.4,
  });

  interface Token {
    readonly root: THREE.Group;
    readonly body: THREE.Group;
    readonly badge: THREE.Sprite;
    readonly pair: THREE.Sprite;
    readonly home: THREE.Vector3;
    size: number;
  }
  const tokens = new Map<GermId, Token>();
  const bodies: THREE.Object3D[] = [];
  let clock = 0;
  let growing = new Set<GermId>();
  /** The battle settings' big germ size, from the last update; null = big germs off. */
  let bigGermSize: number | null = null;
  /** Swarms ordered onto each big germ (setPairs). */
  let pairs: ReadonlyMap<GermId, number> = new Map();

  /** Points a token's pair tag at the text for its germ's count of ordered swarms. */
  const tagPair = (pair: THREE.Sprite, id: GermId) => {
    const text = pairMarkText(pairs.get(id) ?? 0);
    if (pair.userData.text === text) return;
    pair.userData.text = text;
    pair.material = labelMaterial(text, {
      color: PALETTE.swarm,
      background: "rgba(20,22,28,0.92)",
    });
    sizeLabel(pair, PAIR_HEIGHT);
  };

  const addSphere = (
    body: THREE.Group,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    r: number,
  ) => addBead(body, mat, outlineMat, sphereGeo, x, y, z, r);

  const buildBody = (kind: GermKindId, shape: GermShape): THREE.Group => {
    const body = new THREE.Group();
    const mat = mats[kind];
    if (shape === "bacterium") {
      const beads =
        (GERM_KINDS[kind] as GermKindDef).look === "rod" ? ROD : CLUSTER;
      for (const [x, y, z, r] of beads) addSphere(body, mat, x, y, z, r);
    } else {
      addSphere(body, mat, 0, 0.2, 0, 0.15);
      // Spikes fan out over the upper hemisphere (golden-angle spiral).
      for (let i = 0; i < SPIKES; i++) {
        const tilt = Math.acos(1 - (i + 0.5) / SPIKES);
        const spin = i * 2.399963;
        const spike = new THREE.Mesh(spikeGeo, mat);
        spike.position.set(0, 0.2, 0);
        spike.rotation.set(0, 0, 0);
        spike.quaternion.setFromEuler(
          new THREE.Euler(
            Math.sin(tilt) * Math.sin(spin) * 1.0,
            0,
            -Math.sin(tilt) * Math.cos(spin) * 1.0,
          ),
        );
        // Longer spikes on the sides, short on top, for a clearly spiky outline.
        const sy = 0.9 + 1.1 * Math.sin(tilt);
        spike.scale.set(1, sy, 1);
        body.add(spike);
        const edge = new THREE.Mesh(spikeGeo, outlineMat);
        edge.position.copy(spike.position);
        edge.quaternion.copy(spike.quaternion);
        edge.scale.set(1.7, sy * 1.08, 1.7);
        body.add(edge);
      }
    }
    return body;
  };

  const sizeToken = (t: Token, size: number) => {
    t.size = size;
    t.body.scale.setScalar(bodyScale(size));
    t.badge.material = labelMaterial(String(size), {
      background: "rgba(20,22,28,0.92)",
      round: true,
    });
    sizeLabel(t.badge, BADGE_HEIGHT);
    t.pair.visible = bigGermSize !== null && size >= bigGermSize;
  };

  const buildToken = (p: Germ): Token => {
    const def = GERM_KINDS[p.kind];
    const root = new THREE.Group();
    const body = buildBody(p.kind, def.shape);
    root.add(body);
    bodies.push(body);
    if (def.wall === "sealed") {
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = 0.05;
      root.add(rim);
    }
    const badge = new THREE.Sprite();
    badge.position.set(-0.3, 0.3, 0.32);
    badge.renderOrder = 12;
    root.add(badge);
    const pair = new THREE.Sprite();
    pair.name = PAIR_MARK;
    pair.position.set(0.32, 0.62, 0.32);
    pair.renderOrder = 12;
    tagPair(pair, p.id);
    root.add(pair);
    root.userData.germId = p.id;
    const home = tilePosition(p.at);
    root.position.copy(home);
    const t: Token = { root, body, badge, pair, home, size: p.size };
    sizeToken(t, p.size);
    return t;
  };

  const clear = () => {
    group.clear();
    bodies.length = 0;
    tokens.clear();
  };

  return {
    group,
    update(state, germs = state.germs) {
      clear();
      bigGermSize = state.settings.bigGermSize;
      for (const p of germs) {
        if (p.hidden) continue;
        const t = buildToken(p);
        tokens.set(p.id, t);
        group.add(t.root);
      }
    },
    setPose(id, scale, squash, dx, dy, dz) {
      const t = tokens.get(id);
      if (!t) return;
      t.root.visible = scale > 0.001;
      t.root.scale.set(
        scale / Math.sqrt(squash),
        scale * squash,
        scale / Math.sqrt(squash),
      );
      t.root.position.set(t.home.x + dx, t.home.y + dy, t.home.z + dz);
    },
    setSize(id, size) {
      const t = tokens.get(id);
      if (t && t.size !== size) sizeToken(t, size);
    },
    clearPoses() {
      for (const t of tokens.values()) {
        t.root.visible = true;
        t.root.scale.setScalar(1);
        t.root.position.copy(t.home);
      }
    },
    setGrowing(ids) {
      growing = new Set(ids);
    },
    setPairs(ordered) {
      pairs = ordered;
      for (const [id, t] of tokens) tagPair(t.pair, id);
    },
    tick(dt) {
      clock += dt;
      for (const [id, t] of tokens) {
        const swell = growing.has(id) && !calm();
        const f = swell ? 1 + 0.045 * Math.sin(clock * 2.2) : 1;
        t.body.scale.setScalar(bodyScale(t.size) * f);
      }
      bodies.forEach((b, i) => {
        b.position.y = calm() ? 0 : Math.sin(clock * 1.6 + i * 1.7) * 0.012;
      });
    },
    dispose() {
      clear();
      scene.remove(group);
      sphereGeo.dispose();
      spikeGeo.dispose();
      rimGeo.dispose();
      for (const m of Object.values(mats)) m.dispose();
      outlineMat.dispose();
      rimMat.dispose();
    },
  };
}
