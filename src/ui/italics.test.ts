// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  acnesName,
  acnesShort,
  germCount,
  germCountShort,
  germList,
  germName,
  germScientific,
  germShort,
  germSub,
} from "../sim/germNames";
import { italicRuns, plainText, setItalicText } from "./italics";

describe("italicRuns", () => {
  it("leaves text with no germ name as one plain run", () => {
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
  it("italicises the lung germs' genus and species names", () => {
    const text = `${germCount("strep", 2)}, ${germSub("staph")}; ${germList(["burkholderia", "aspergillus"])}`;
    expect(
      italicRuns(text)
        .filter((r) => r.italic)
        .map((r) => r.text),
    ).toEqual([
      germName("strep"),
      germScientific("staph"),
      germName("burkholderia"),
      germName("aspergillus"),
    ]);
    expect(italicRuns(`${germName("staph")} 3`)[0]).toEqual({
      text: germName("staph"),
      italic: true,
    });
  });
  it("leaves the colloquial short forms Strep and Staph roman", () => {
    expect(
      italicRuns(
        `Next: ${germCountShort("strep", 2)} + ${germCountShort("staph", 1)}`,
      ),
    ).toEqual([
      {
        text: `Next: 2 ${germShort("strep")} + 1 ${germShort("staph")}`,
        italic: false,
      },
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

describe("icon runs", () => {
  const line =
    "That's a swarm[swarm]: your cells. Red rings[vessel] are vessels.";
  const spoken = "That's a swarm: your cells. Red rings are vessels.";

  it("splits a line at each named picture, which has no text of its own", () => {
    expect(italicRuns(line)).toEqual([
      { text: "That's a swarm", italic: false },
      { text: "", italic: false, icon: "swarm" },
      { text: ": your cells. Red rings", italic: false },
      { text: "", italic: false, icon: "vessel" },
      { text: " are vessels.", italic: false },
    ]);
  });
  it("leaves brackets that name no picture alone", () => {
    expect(italicRuns("a [dog]")).toEqual([{ text: "a [dog]", italic: false }]);
  });
  it("reads as the sentence without its pictures", () => {
    expect(plainText(line)).toBe(spoken);
    const p = document.createElement("p");
    setItalicText(p, line);
    expect(p.textContent).toBe(spoken);
  });
  it("draws each picture as an SVG hidden from screen readers", () => {
    const p = document.createElement("p");
    setItalicText(p, line);
    const icons = [...p.querySelectorAll("svg")];
    expect(icons.map((i) => i.getAttribute("data-icon"))).toEqual([
      "swarm",
      "vessel",
    ]);
    for (const i of icons) expect(i.getAttribute("aria-hidden")).toBe("true");
  });
  it("keeps a picture on one line with its word and the punctuation after it", () => {
    const p = document.createElement("p");
    setItalicText(p, `${line} ${germName("strep")}[swarm]!`);
    expect(
      [...p.querySelectorAll(".zw-icon-word")].map((w) => w.textContent),
    ).toEqual(["swarm:", "rings", `${germName("strep")}!`]);
    expect(p.querySelector(".zw-icon-word i")?.textContent).toBe(
      germName("strep"),
    );
  });
});

describe("setItalicText", () => {
  it("puts germ names in <i> and keeps the text the same", () => {
    const p = document.createElement("p");
    p.textContent = "old";
    setItalicText(p, `${acnesShort()} is moving`);
    expect(p.textContent).toBe(`${acnesShort()} is moving`);
    expect([...p.querySelectorAll("i")].map((i) => i.textContent)).toEqual([
      acnesShort(),
    ]);
  });
});

describe("DOM text", () => {
  const sources = import.meta.glob("/src/**/*.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }) as Record<string, string>;

  it("goes through setItalicText, so no germ name is ever set roman", () => {
    const found: string[] = [];
    for (const [path, src] of Object.entries(sources)) {
      if (/\.test\.ts$/.test(path) || path === "/src/ui/italics.ts") continue;
      src.split("\n").forEach((line, i) => {
        if (/\.(?:textContent|innerText)\s*\+?=(?!=)/.test(line))
          found.push(`${path}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });
});
