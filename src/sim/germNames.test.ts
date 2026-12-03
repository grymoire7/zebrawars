import { describe, expect, it } from "vitest";
import {
  chargeTargets,
  shapeNoun,
  germAria,
  germCount,
  germCountShort,
  germDescription,
  germKeyText,
  germList,
  germName,
  germScientific,
  germShort,
  germSub,
} from "./germNames";
import { GERM_KINDS, type GermKindDef, type GermKindId } from "./germs";

const KINDS = Object.keys(GERM_KINDS) as GermKindId[];

describe("germNames", () => {
  it("gives only Burkholderia a rod look", () => {
    const rods = KINDS.filter(
      (k) => (GERM_KINDS[k] as GermKindDef).look === "rod",
    );
    expect(rods).toEqual(["burkholderia"]);
  });

  it("names every kind", () => {
    for (const k of KINDS) {
      expect(germName(k)).toBeTruthy();
      expect(germShort(k)).toBeTruthy();
      expect(germDescription(k)).toBeTruthy();
    }
    expect(germName("strep")).toBe("Streptococcus");
    expect(germName("staph")).toBe("Staphylococcus");
    expect(germName("aspergillus")).toBe("Aspergillus");
    expect(germScientific("staph")).toBe("Staphylococcus aureus");
    expect(germShort("staph")).toBe("Staph");
    expect(germName("burkholderia")).toBe("Burkholderia");
    expect(germShort("burkholderia")).toBe("Burkholderia");
    expect(germKeyText("burkholderia")).toBe("Burkholderia, a bacterium");
    expect(germDescription("burkholderia")).toMatch(/shell/);
  });

  it("counts without a plural s", () => {
    expect(germCount("staph", 1)).toBe("1 Staphylococcus");
    expect(germCount("strep", 2)).toBe("2 Streptococcus");
    expect(germCountShort("strep", 2)).toBe("2 Strep");
  });

  it("describes for cards, keys and screen readers", () => {
    expect(germAria("aspergillus")).toBe(
      "Aspergillus, a mold in a shell, found in soil and compost",
    );
    expect(germSub("staph")).toBe(
      "Staphylococcus aureus, a round bacterium in a shell",
    );
    expect(germKeyText("strep")).toBe("Streptococcus, a bacterium");
    expect(germKeyText("aspergillus")).toBe("Aspergillus, a mold");
  });

  it("lists names", () => {
    expect(germList([])).toBe("");
    expect(germList(["strep"])).toBe("Streptococcus");
    expect(germList(["strep", "staph"])).toBe(
      "Streptococcus and Staphylococcus",
    );
    expect(germList(["strep", "staph", "aspergillus"])).toBe(
      "Streptococcus, Staphylococcus and Aspergillus",
    );
  });

  it("has grouping words", () => {
    expect(shapeNoun("bacterium")).toBe("bacterium");
    expect(shapeNoun("bacterium", true)).toBe("bacteria");
    expect(shapeNoun("mold")).toBe("mold");
    expect(chargeTargets.antifungal).toBe("molds");
  });
});
