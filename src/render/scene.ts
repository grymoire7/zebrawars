import * as THREE from "three";
import { setLabelBoost } from "./labels";
import { hex } from "../theme/palette";

export interface SceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  render: () => void;
}

/** Fixed viewing direction (from the board centre toward the camera): near edge is at the bottom. */
export const VIEW_DIR = new THREE.Vector3(0, 7, 6).normalize();
const FRAME_MARGIN = 0.94;

export interface BoardExtent {
  readonly width: number;
  readonly depth: number;
}

/** The corners of the box the camera keeps in view: the footprint plus a rim, below and above it. */
export function boardCorners(extent: BoardExtent): THREE.Vector3[] {
  const hx = extent.width / 2 + 0.3;
  const hz = extent.depth / 2 + 0.3;
  return [-1, 1].flatMap((sx) =>
    [-0.5, 0.1].flatMap((y) =>
      [-1, 1].map((sz) => new THREE.Vector3(sx * hx, y, sz * hz)),
    ),
  );
}

/**
 * Points the camera so the whole board fits a `w` by `h` canvas below a band `reservedTop` pixels
 * tall at its top (the coach bubble's, #107), which no tile ever enters. The band is held for the
 * whole fight, so a coach mark showing or hiding never moves the board.
 */
export function frameBoard(
  camera: THREE.PerspectiveCamera,
  extent: BoardExtent,
  w: number,
  h: number,
  reservedTop: number,
): void {
  const corners = boardCorners(extent);
  camera.aspect = w / h;
  camera.clearViewOffset();
  camera.updateProjectionMatrix();

  // The board's box on the canvas from a camera `dist` away: its widest x (NDC) and its top and
  // bottom in pixels.
  const project = (dist: number) => {
    camera.position.copy(VIEW_DIR).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    let x = 0;
    let top = Infinity;
    let bottom = -Infinity;
    for (const c of corners) {
      const p = c.clone().project(camera);
      x = Math.max(x, Math.abs(p.x));
      const py = ((1 - p.y) / 2) * h;
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
    return { x, top, bottom };
  };

  // The margin FRAME_MARGIN leaves at each edge, and the room between the band and the bottom.
  const margin = ((1 - FRAME_MARGIN) / 2) * h;
  const ceiling = Math.max(margin, Math.min(reservedTop, h / 2));
  const room = h - margin - ceiling;
  const fits = (dist: number) => {
    const b = project(dist);
    return b.x <= FRAME_MARGIN && b.bottom - b.top <= room;
  };
  let lo = 1;
  let hi = 80;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  const box = project(hi);

  // Where the board's top goes: centred in the room, except on a portrait phone, where the board
  // is width-limited and leaves dead bands above and below it. There it slides down into the lower
  // part of the canvas, so its top row is away from the browser chrome and easier to reach
  // one-handed. Never into the band, never past the bottom margin.
  const height = box.bottom - box.top;
  const free = room - height;
  const want = ceiling + (h > w ? free * 0.95 : free / 2);
  const at = Math.min(Math.max(want, ceiling), h - margin - height);
  const shift = at - box.top;
  if (shift !== 0) camera.setViewOffset(w, h, 0, -shift, w, h);
}

/** Where `frameBoard` puts the board's box on a `w` by `h` canvas, in pixels from its top left. */
export function framedBoardBox(
  extent: BoardExtent,
  w: number,
  h: number,
  reservedTop: number,
): { left: number; top: number; right: number; bottom: number } {
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  frameBoard(camera, extent, w, h, reservedTop);
  const pts = boardCorners(extent).map((c) => {
    const p = c.project(camera);
    return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
  });
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** The board's lights, shared with the pictures of its pieces (pieceIcons.ts). */
export function addBoardLights(scene: THREE.Scene): void {
  scene.add(
    new THREE.HemisphereLight(hex("white"), hex("region-lung-bg"), 1.3),
  );
  const sun = new THREE.DirectionalLight(hex("white"), 2.2);
  sun.position.set(-3, 9, 5);
  scene.add(sun);
}

/**
 * `extent` is the board footprint in world units; the camera backs off until all of it fits in
 * the canvas's container (not the window). `reserve`, a band at the top of that container, is
 * kept clear of the board while it is shown.
 */
export function createScene(
  canvas: HTMLCanvasElement,
  extent: BoardExtent,
  reserve?: HTMLElement,
): SceneContext {
  // The band's bottom edge, in pixels from the top of the board; 0 while it is not shown.
  const reservedTop = reserve
    ? () =>
        reserve.offsetHeight > 0 ? reserve.offsetTop + reserve.offsetHeight : 0
    : undefined;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  // No scene background: the page behind the canvas (the board backdrop) shows through.

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  addBoardLights(scene);

  const host = canvas.parentElement ?? document.body;
  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w === 0 || h === 0) return;
    setLabelBoost(w, h);
    renderer.setSize(w, h, false);
    frameBoard(camera, extent, w, h, reservedTop?.() ?? 0);
  };
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  // Showing or hiding the band reframes the board.
  if (reserve) watch.observe(reserve);
  resize();

  return {
    renderer,
    scene,
    camera,
    render: () => renderer.render(scene, camera),
  };
}
