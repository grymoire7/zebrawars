import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PARAMS } from "../sim/params";
import { germKind, type GermKindId } from "../sim/germs";
import type { BattleState, Coord } from "../sim/types";
import { createGlowView } from "./glowView";
import { createBoardView } from "./boardView";
import { KIND_COLOR } from "./germView";
import { hex } from "../theme/palette";

/** The body inset for the life screen: the slab at reduced detail, the glow, and preview dots. */
export interface InsetView {
  /** Medication level, 0..1. The shown glow eases toward it (or snaps under reduced motion). */
  setGlow(level: number): void;
  /** Dots drifting in from the nearest board edge toward `entry`; null clears them. */
  setPreview(
    p: {
      readonly kind: GermKindId;
      /** Each dot cycles through these (the lake brings two kinds); defaults to `kind`. */
      readonly kinds?: readonly GermKindId[];
      readonly count: number;
      readonly entry: Coord;
    } | null,
  ): void;
  /** Carried reservoirs the sim reports; hidden ones are faint rings. */
  setReservoirs(
    list: readonly {
      readonly kind: GermKindId;
      readonly hidden: boolean;
      readonly at?: Coord;
    }[],
  ): void;
  /** The glow level on screen right now (for tests and the live label). */
  shownGlow(): number;
  tick(dtSeconds: number): void;
  dispose(): void;
}

const MAX_DOTS = 40;
const DOT = 0.11;
const RIM_COLOR = hex("sealed-rim");
/** A reservoir marker next to a preview dot of the same shape (their geometry is about 1 across). */
const MARKER_SCALE = 0.35;
const GLOW_RATE = 0.35;
const DRIFT_SPEED = 0.22;
const SPREAD = 0.8;

/** Spiky mold silhouette as one geometry so a whole stream is a single instanced draw. */
function moldGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.55, 8, 6)];
  const up = new THREE.Vector3(0, 1, 0);
  const spikes = 9;
  for (let i = 0; i < spikes; i++) {
    const y = 1 - (2 * (i + 0.5)) / spikes;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    const dir = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const cone = new THREE.ConeGeometry(0.2, 0.7, 5);
    cone.translate(0, 0.65, 0);
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    parts.push(cone);
  }
  return mergeGeometries(parts) ?? parts[0];
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function createInsetView(
  root: THREE.Scene,
  state: BattleState,
): InsetView {
  const { board } = state;
  const board3 = createBoardView(root, state);
  const extent = { width: board.width, depth: board.height };
  // Two stacked layers and a curve (level^1.6) so a dropped dose reads at a glance in the inset.
  const glows = [createGlowView(root, extent), createGlowView(root, extent)];
  const showGlow = (level: number) => {
    for (const view of glows) view.setGlow(level ** 1.6);
  };
  const group = new THREE.Group();
  root.add(group);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  const dummy = new THREE.Object3D();
  const bodyMat = (kind: GermKindId) =>
    new THREE.MeshStandardMaterial({
      color: KIND_COLOR[kind],
      roughness: 0.6,
      emissive: KIND_COLOR[kind],
      emissiveIntensity: 0.25,
    });
  // One instanced draw per germ: colour names the germ, the shape names the form.
  const beadGeo = new THREE.SphereGeometry(0.8, 10, 8);
  const rodGeo = new THREE.CapsuleGeometry(0.55, 1.1, 4, 10);
  rodGeo.rotateZ(Math.PI / 2);
  const bodies: Record<GermKindId, THREE.InstancedMesh> = {
    strep: new THREE.InstancedMesh(beadGeo, bodyMat("strep"), MAX_DOTS),
    staph: new THREE.InstancedMesh(beadGeo, bodyMat("staph"), MAX_DOTS),
    // A stretched capsule lying along x: the rod.
    burkholderia: new THREE.InstancedMesh(
      rodGeo,
      bodyMat("burkholderia"),
      MAX_DOTS,
    ),
    aspergillus: new THREE.InstancedMesh(
      moldGeometry(),
      bodyMat("aspergillus"),
      MAX_DOTS,
    ),
  };
  const bodyList = Object.values(bodies);
  const rimGeo = new THREE.TorusGeometry(1.05, 0.14, 6, 18);
  rimGeo.rotateX(Math.PI / 2);
  const rims = new THREE.InstancedMesh(
    rimGeo,
    new THREE.MeshStandardMaterial({
      color: RIM_COLOR,
      roughness: 0.3,
      metalness: 0.4,
    }),
    MAX_DOTS,
  );
  for (const m of [...bodyList, rims]) {
    m.count = 0;
    m.frustumCulled = false;
    group.add(m);
  }

  let preview: {
    dots: readonly { kind: GermKindId; sealed: boolean }[];
    count: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    side: THREE.Vector3;
  } | null = null;
  let clock = 0;

  const place = (t: number, i: number, sc: number) => {
    if (!preview) return;
    const jitter = hash(i + 1) - 0.5;
    const lift = hash(i + 91);
    const k = Math.min(1, Math.max(0, t));
    const grow = Math.sin(Math.PI * k) ** 0.6;
    dummy.position
      .copy(preview.from)
      .lerp(preview.to, k)
      .addScaledVector(preview.side, jitter * SPREAD * 2 * (1 - 0.5 * k));
    dummy.position.y = 0.18 + lift * 0.25;
    dummy.rotation.set(0, hash(i + 5) * 6.28, 0);
    dummy.scale.setScalar(DOT * (0.4 + 0.6 * grow) * sc * 1.6);
    dummy.updateMatrix();
  };

  const draw = () => {
    for (const m of [...bodyList, rims]) m.count = 0;
    if (!preview) return;
    const used = {
      strep: 0,
      staph: 0,
      burkholderia: 0,
      aspergillus: 0,
      rims: 0,
    };
    for (let i = 0; i < preview.count; i++) {
      const dot = preview.dots[i % preview.dots.length];
      // Reduced motion: dots sit evenly along the path instead of drifting.
      const t = calm.matches
        ? (i + 0.5) / preview.count
        : (i / preview.count + clock * DRIFT_SPEED) % 1;
      place(t, i, 1);
      bodies[dot.kind].setMatrixAt(used[dot.kind]++, dummy.matrix);
      if (dot.sealed) rims.setMatrixAt(used.rims++, dummy.matrix);
    }
    for (const k of Object.keys(bodies) as GermKindId[])
      bodies[k].count = used[k];
    rims.count = used.rims;
    for (const m of [...bodyList, rims]) m.instanceMatrix.needsUpdate = true;
  };

  const markers = new THREE.Group();
  group.add(markers);

  let target = 0;
  let shown = 0;
  let first = true;

  return {
    setGlow(level) {
      target = Math.min(1, Math.max(0, level));
      if (first || calm.matches) {
        shown = target;
        first = false;
        showGlow(shown);
      }
    },
    setPreview(p) {
      if (!p) {
        preview = null;
        draw();
        return;
      }
      const dots = (p.kinds?.length ? p.kinds : [p.kind]).map((k) => {
        const def = germKind(k);
        return { kind: k, sealed: def.wall === "sealed" };
      });
      const to = board3.tilePosition(p.entry).clone();
      const toLeft = p.entry.x;
      const toRight = board.width - 1 - p.entry.x;
      const toTop = p.entry.y;
      const toBottom = board.height - 1 - p.entry.y;
      const near = Math.min(toLeft, toRight, toTop, toBottom);
      const from = to.clone();
      const out = near + 1.6;
      if (near === toLeft) from.x -= out;
      else if (near === toRight) from.x += out;
      else if (near === toTop) from.z -= out;
      else from.z += out;
      const along = to.clone().sub(from).normalize();
      preview = {
        dots,
        count: Math.min(MAX_DOTS, p.count),
        from,
        to,
        side: new THREE.Vector3(-along.z, 0, along.x),
      };
      draw();
    },
    setReservoirs(list) {
      markers.clear();
      list.forEach((r, i) => {
        const at = r.at ?? PARAMS.setup.reservoirTiles[i];
        if (!at) return;
        const mat = new THREE.MeshBasicMaterial({
          color: KIND_COLOR[r.kind],
          transparent: true,
          opacity: r.hidden ? 0.28 : 0.85,
          depthWrite: false,
        });
        // The preview's shapes, so a found germ is told by its form as well as its colour.
        const m = new THREE.Mesh(bodies[r.kind].geometry, mat);
        m.scale.setScalar(MARKER_SCALE);
        m.position.copy(board3.tilePosition(at)).setY(0.25);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.4, 0.04, 6, 24).rotateX(Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: RIM_COLOR,
            transparent: true,
            opacity: r.hidden ? 0.5 : 0.9,
          }),
        );
        ring.position.copy(m.position);
        markers.add(m, ring);
      });
    },
    shownGlow: () => shown,
    tick(dt) {
      clock += dt;
      board3.tick(dt);
      if (shown !== target) {
        const step = GLOW_RATE * dt;
        shown =
          Math.abs(target - shown) <= step
            ? target
            : shown + Math.sign(target - shown) * step;
        showGlow(shown);
      }
      for (const view of glows) view.tick(dt);
      if (preview && !calm.matches) draw();
    },
    dispose() {
      root.remove(board3.group, ...glows.map((view) => view.group), group);
    },
  };
}
