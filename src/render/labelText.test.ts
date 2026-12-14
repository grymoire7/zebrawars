import { describe, expect, it } from "vitest";
import { germCountShort, germShort } from "../sim/germNames";
import { drawLabelText, labelTextWidth, type TextPen } from "./labelText";

/** A 2D context stand-in: every character is 10px wide, and each fillText is recorded. */
function stubPen() {
  const calls: { text: string; font: string; x: number; align: string }[] = [];
  const pen: TextPen = {
    font: "",
    textAlign: "start",
    measureText: (t: string) => ({ width: t.length * 10 }) as TextMetrics,
    fillText(text: string, x: number) {
      calls.push({ text, font: pen.font, x, align: pen.textAlign });
    },
  };
  return { pen, calls };
}

describe("label text", () => {
  it("draws a genus name in italics and the rest roman, centred as one line", () => {
    const { pen, calls } = stubPen();
    // The arrival badge's shape: short name, then the size.
    const text = `${germShort("burkholderia")} 3`;
    expect(labelTextWidth(pen, text)).toBe(140);
    drawLabelText(pen, text, 100, 34);
    expect(calls).toEqual([
      {
        text: germShort("burkholderia"),
        font: "italic bold 40px sans-serif",
        x: 30,
        align: "left",
      },
      { text: " 3", font: "bold 40px sans-serif", x: 150, align: "left" },
    ]);
  });

  it("leaves a short form roman", () => {
    const { pen, calls } = stubPen();
    drawLabelText(pen, germCountShort("strep", 2), 100, 34);
    expect(calls.map((c) => [c.text, c.font])).toEqual([
      [`2 ${germShort("strep")}`, "bold 40px sans-serif"],
    ]);
  });
});
