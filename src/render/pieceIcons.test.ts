import { describe, expect, it } from "vitest";
import { paintedSquare } from "./pieceIcons";

/** A clear image with these pixels painted. */
const image = (width: number, height: number, painted: [number, number][]) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of painted) data[(y * width + x) * 4 + 3] = 255;
  return { data, width, height };
};

describe("cropping a piece's picture", () => {
  it("is a square centred on the painted pixels, with a margin of 3", () => {
    // Painted from (10,20) to (19,23): 10 wide, 4 tall.
    expect(
      paintedSquare(
        image(40, 40, [
          [10, 20],
          [19, 23],
        ]),
      ),
    ).toEqual({ x: 7, y: 14, side: 16 });
  });
  it("is null when nothing was painted", () => {
    expect(paintedSquare(image(8, 8, []))).toBeNull();
  });
});
