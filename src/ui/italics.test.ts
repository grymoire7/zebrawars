// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { acnesName, acnesShort } from "../sim/germNames";
import { italicRuns, setItalicText } from "./italics";

describe("italicRuns", () => {
  it("leaves text with no organism name as one plain run", () => {
    expect(italicRuns("Your move")).toEqual([
      { text: "Your move", italic: false },
    ]);
  });
  it("splits out the skin bacterium's full and short names", () => {
    expect(italicRuns(`against acne (${acnesName()})!`)).toEqual([
      { text: "against acne (", italic: false },
      { text: acnesName(), italic: true },
      { text: ")!", italic: false },
    ]);
    expect(italicRuns(`${acnesShort()} is moving`)).toEqual([
      { text: acnesShort(), italic: true },
      { text: " is moving", italic: false },
    ]);
  });
  it("finds every name, and the plain word acne is not one", () => {
    const runs = italicRuns(`${acnesShort()} and ${acnesName()} cause acne`);
    expect(runs.filter((r) => r.italic).map((r) => r.text)).toEqual([
      acnesShort(),
      acnesName(),
    ]);
    expect(runs.map((r) => r.text).join("")).toBe(
      `${acnesShort()} and ${acnesName()} cause acne`,
    );
  });
});

describe("setItalicText", () => {
  it("puts organism names in <i> and keeps the text the same", () => {
    const p = document.createElement("p");
    p.textContent = "old";
    setItalicText(p, `${acnesShort()} is moving`);
    expect(p.textContent).toBe(`${acnesShort()} is moving`);
    expect([...p.querySelectorAll("i")].map((i) => i.textContent)).toEqual([
      acnesShort(),
    ]);
  });
});
