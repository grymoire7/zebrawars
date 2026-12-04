import { expect, test } from "@playwright/test";
import { changedPixels, isMonochrome } from "./support";

/** An RGBA buffer from a list of [r, g, b] pixels. */
const rgba = (pixels: readonly (readonly [number, number, number])[]) =>
  Uint8Array.from(pixels.flatMap(([r, g, b]) => [r, g, b, 255]));

test("isMonochrome is true for a grey ramp", () => {
  const ramp = Array.from({ length: 64 }, (_, i) => {
    const v = i * 4;
    return [v, v, v] as const;
  });
  expect(isMonochrome(rgba(ramp))).toBe(true);
});

test("isMonochrome is true for pure black", () => {
  expect(isMonochrome(rgba(Array(16).fill([0, 0, 0] as const)))).toBe(true);
});

test("isMonochrome is false for one saturated pixel among greys", () => {
  const px = Array(200).fill([90, 90, 90] as const);
  px[100] = [200, 40, 40] as const;
  expect(isMonochrome(rgba(px))).toBe(false);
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
