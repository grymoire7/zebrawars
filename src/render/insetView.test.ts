import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firstBoardFixed } from "../sim/battle/testSupport";
import type { GermKindId } from "../sim/germs";
import { createInsetView } from "./insetView";
import { fakeDocument, fakeScene, fakeWindow } from "./viewTestKit";

beforeEach(() => {
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("window", fakeWindow);
});
afterEach(() => vi.unstubAllGlobals());

describe("germs the doctor found (#127)", () => {
  interface Node {
    readonly geometry?: {
      getAttribute(name: "position"): { readonly array: ArrayLike<number> };
    };
    readonly material?: { readonly opacity: number };
    traverse(fn: (o: Node) => void): void;
  }
  /** The body shapes on the board, told by their opacity (the rings around them are 0.9). */
  const shapes = (...kinds: GermKindId[]): string[] => {
    const scene = fakeScene();
    const view = createInsetView(scene as never, firstBoardFixed(1));
    view.setReservoirs(kinds.map((kind) => ({ kind, hidden: false })));
    const found: string[] = [];
    for (const child of scene.children as Node[])
      child.traverse((o) => {
        if (o.geometry && o.material?.opacity === 0.85)
          found.push(
            Array.from(o.geometry.getAttribute("position").array).join(),
          );
      });
    return found;
  };

  it("have a shape for each form, so they differ without colour", () => {
    const found = shapes("staph", "aspergillus", "burkholderia");
    expect(found).toHaveLength(3);
    expect(new Set(found).size).toBe(3);
  });

  it("share the round shape between the round bacteria", () => {
    const [strep, staph] = shapes("strep", "staph");
    expect(strep).toBe(staph);
  });
});
