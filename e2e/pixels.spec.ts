import { expect, test } from "@playwright/test";
import { changedPixels, colouredShare } from "./support";

/** An RGBA buffer from a list of [r, g, b] pixels. */
const rgba = (pixels: readonly (readonly [number, number, number])[]) =>
  Uint8Array.from(pixels.flatMap(([r, g, b]) => [r, g, b, 255]));

test("colouredShare is 0 for a grey ramp", () => {
  const ramp = Array.from({ length: 64 }, (_, i) => {
    const v = i * 4;
    return [v, v, v] as const;
  });
  expect(colouredShare(rgba(ramp))).toBe(0);
});

test("colouredShare is 0 for pure black", () => {
  expect(colouredShare(rgba(Array(16).fill([0, 0, 0] as const)))).toBe(0);
});

test("colouredShare is the fraction of pixels with colour", () => {
  const px = Array(200).fill([90, 90, 90] as const);
  for (let i = 0; i < 50; i++) px[i] = [200, 40, 40] as const;
  expect(colouredShare(rgba(px))).toBe(0.25);
});

test("changedPixels is 0 for identical buffers", () => {
  const a = rgba(Array(20).fill([10, 120, 200] as const));
  expect(changedPixels(a, Uint8Array.from(a))).toBe(0);
});

test("changedPixels counts the pixels that differ", () => {
  const a = rgba(Array(20).fill([10, 120, 200] as const));
  const b = rgba([
    ...Array(15).fill([10, 120, 200] as const),
    ...Array(5).fill([200, 10, 10] as const),
  ]);
  expect(changedPixels(a, b)).toBe(5);
});

test("changedPixels ignores a tiny colour difference", () => {
  const a = rgba(Array(20).fill([100, 100, 100] as const));
  const b = rgba(Array(20).fill([102, 99, 101] as const));
  expect(changedPixels(a, b)).toBe(0);
});
