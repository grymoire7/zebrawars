import { italicRuns } from "../ui/italics";

/** The 2D-context calls a world label's text needs (a stub stands in for it in tests). */
export type TextPen = Pick<
  CanvasRenderingContext2D,
  "font" | "textAlign" | "measureText" | "fillText"
>;

/** The font of a world label. */
const LABEL_FONT = "bold 40px sans-serif";
const ITALIC_FONT = `italic ${LABEL_FONT}`;

const fontOf = (italic: boolean) => (italic ? ITALIC_FONT : LABEL_FONT);

/** Width of `text` as drawn, its germ names in italics. */
export function labelTextWidth(g: TextPen, text: string): number {
  let w = 0;
  for (const r of italicRuns(text)) {
    g.font = fontOf(r.italic);
    w += g.measureText(r.text).width;
  }
  return w;
}

/** Draws `text` centred on `x`, its germ names in italics, as scientific names are everywhere. */
export function drawLabelText(
  g: TextPen,
  text: string,
  x: number,
  y: number,
): void {
  let at = x - labelTextWidth(g, text) / 2;
  g.textAlign = "left";
  for (const r of italicRuns(text)) {
    g.font = fontOf(r.italic);
    g.fillText(r.text, at, y);
    at += g.measureText(r.text).width;
  }
}
