import * as THREE from "three";
import { GERM_KIND_IDS } from "../sim/germs";
import { loadScenario } from "../sim/scenarios";
import type { BattleState } from "../sim/types";
import { setIconPicture } from "../ui/icons";
import { createGermView } from "./germView";
import { addBoardLights, VIEW_DIR } from "./scene";
import { createSwarmView } from "./swarmView";

// Pictures of board pieces for Zoreo's coach marks and the Key (#118, #119), drawn by the views
// that draw the board, so a picture always matches its piece. They are taken once, before the first
// fight mounts, in a corner of the board's own canvas: no second WebGL context and no image requests.

/** The picture's size in pixels: a 16px icon on a dense screen, with room to scale down smoothly. */
const PICTURE_PX = 96;
/** The size a piece is drawn at before it is cropped and scaled down, in canvas pixels. */
const DRAW_PX = 256;
/** A narrow lens from far off, so a piece looks as it does mid-board, without perspective. */
const LENS = { degrees: 8, distance: 9 } as const;
/** Half a germ's height: it stands on its tile, and is lowered by this to sit mid-picture. */
const GERM_MIDDLE = 0.15;
/** Clear pixels kept around the cropped piece. */
const CROP_MARGIN = 3;

let taken = false;

/** Takes the pictures, the first time only. The next frame draws over the corner it used. */
export function takePieceIcons(renderer: THREE.WebGLRenderer): void {
  if (taken) return;
  const size = Math.min(
    DRAW_PX,
    renderer.domElement.width,
    renderer.domElement.height,
  );
  // The board has no size yet: the drawings stand in until the next fight.
  if (size === 0) return;
  taken = true;
  const scene = new THREE.Scene();
  addBoardLights(scene);
  const swarms = createSwarmView(scene, () => new THREE.Vector3());
  const duel = loadScenario("duel") as BattleState;
  swarms.update({ ...duel, swarms: duel.swarms.slice(0, 1) }, true);
  setIconPicture("swarm", photograph(renderer, scene, size));
  swarms.dispose();

  const germs = createGermView(
    scene,
    () => new THREE.Vector3(0, -GERM_MIDDLE, 0),
    { badges: false },
  );
  const [model] = duel.germs;
  for (const kind of GERM_KIND_IDS) {
    germs.update(duel, [{ ...model!, kind, size: 1, hidden: false }]);
    setIconPicture(kind, photograph(renderer, scene, size));
  }
  germs.dispose();
}

/** The piece at the scene's centre, seen from the board camera's angle, as a cropped data URL. */
function photograph(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  size: number,
): string | null {
  const camera = new THREE.PerspectiveCamera(LENS.degrees, 1, 0.1, 100);
  camera.position.copy(VIEW_DIR).multiplyScalar(LENS.distance);
  camera.lookAt(0, 0, 0);

  const before = renderer.getViewport(new THREE.Vector4());
  const css = size / renderer.getPixelRatio();
  renderer.setViewport(0, 0, css, css);
  renderer.setScissor(0, 0, css, css);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
  renderer.setViewport(before);

  // Read it back now: the canvas keeps its pixels only until the browser next paints. The
  // viewport's corner is the canvas's bottom left.
  const shot = canvas2d(size);
  if (!shot) return null;
  const board = renderer.domElement;
  shot.drawImage(board, 0, board.height - size, size, size, 0, 0, size, size);
  const box = paintedSquare(shot.getImageData(0, 0, size, size));
  const out = canvas2d(PICTURE_PX);
  if (!box || !out) return null;
  out.imageSmoothingQuality = "high";
  out.drawImage(
    shot.canvas,
    box.x,
    box.y,
    box.side,
    box.side,
    0,
    0,
    PICTURE_PX,
    PICTURE_PX,
  );
  return out.canvas.toDataURL();
}

function canvas2d(size: number): CanvasRenderingContext2D | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas.getContext("2d");
}

/** The smallest square around the painted pixels, plus a margin; null if there are none. */
export function paintedSquare(
  image: Pick<ImageData, "data" | "width" | "height">,
): { x: number; y: number; side: number } | null {
  const { data, width, height } = image;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  const side = Math.max(right - left, bottom - top) + 1 + 2 * CROP_MARGIN;
  return {
    x: (left + right + 1 - side) / 2,
    y: (top + bottom + 1 - side) / 2,
    side,
  };
}
