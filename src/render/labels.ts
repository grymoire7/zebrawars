import * as THREE from "three";
import { PALETTE } from "../theme/palette";
import { drawLabelText, labelTextWidth } from "./labelText";

const materials = new Map<string, THREE.SpriteMaterial>();
let boost = 1;

/** The most a small board enlarges its world labels. */
export const MAX_LABEL_BOOST = 1.7;

/** Small boards (phones) draw their world labels larger so the text stays readable. */
export function setLabelBoost(width: number, height: number): void {
  boost = Math.min(
    MAX_LABEL_BOOST,
    Math.max(1, 700 / Math.min(width, height * 1.35)),
  );
}

export interface LabelOptions {
  readonly color?: string;
  readonly background?: string;
  /** A round badge (for a single number) instead of a pill. */
  readonly round?: boolean;
}

/** A shared sprite material for `text`; cached, so never dispose it. */
export function labelMaterial(
  text: string,
  {
    color = PALETTE.white,
    background = "rgba(26,28,34,0.9)",
    round = false,
  }: LabelOptions = {},
): THREE.SpriteMaterial {
  const key = `${text}|${color}|${background}|${round}`;
  const hit = materials.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  let aspect = 1;
  if (g) {
    const w = round ? 64 : Math.ceil(labelTextWidth(g, text)) + 28;
    canvas.width = w;
    canvas.height = 64;
    aspect = w / 64;
    g.fillStyle = background;
    g.beginPath();
    g.roundRect(2, 2, w - 4, 60, round ? 30 : 16);
    g.fill();
    g.strokeStyle = color;
    g.globalAlpha = 0.7;
    g.lineWidth = 3;
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = color;
    g.textBaseline = "middle";
    drawLabelText(g, text, w / 2, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    depthTest: false,
    transparent: true,
  });
  mat.userData.aspect = aspect;
  materials.set(key, mat);
  return mat;
}

const aspectOf = (sprite: THREE.Sprite) =>
  (sprite.material.userData.aspect as number | undefined) ?? 1;

/** The width of a label drawn `height` world units tall, before any boost. */
export const labelWidth = (sprite: THREE.Sprite, height: number): number =>
  height * aspectOf(sprite);

/**
 * Scales a sprite to `height` world units, keeping the label's aspect. The phone boost enlarges it
 * only until it is `maxWidth` wide, so crowded labels stop short of their neighbours; it never
 * makes a label smaller than `height`.
 */
export function sizeLabel(
  sprite: THREE.Sprite,
  height: number,
  maxWidth = Infinity,
): void {
  const aspect = aspectOf(sprite);
  const h = Math.max(height, Math.min(height * boost, maxWidth / aspect));
  sprite.scale.set(h * aspect, h, 1);
}

export function labelSprite(
  text: string,
  height: number,
  opts?: LabelOptions,
): THREE.Sprite {
  const sprite = new THREE.Sprite(labelMaterial(text, opts));
  sizeLabel(sprite, height);
  sprite.renderOrder = 13;
  return sprite;
}
