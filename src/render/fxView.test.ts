import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFxView } from "./fxView";
import {
  fakeDocument,
  fakeScene,
  fakeWindow,
  ownedBy,
  spriteMaterials,
  watchFreed,
} from "./viewTestKit";

beforeEach(() => {
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("window", fakeWindow);
});
afterEach(() => vi.unstubAllGlobals());

describe("fx view dispose", () => {
  it("leaves the scene and frees its pools, sparks, pill and label textures", () => {
    const scene = fakeScene();
    const view = createFxView(scene as never);
    // Draw one of everything, then change a label so one cached texture is no longer in use.
    view.reset();
    view.ring(0, 0, 0, 1, 1, 0xff0000);
    view.burst(1, 0, 0, 0, 0.5, 8, 1, 0x00ff00);
    view.blob(0, 0, 0, 1, 0x0000ff, 1);
    view.pill(0, 0, 0, 0.3, 1, 0xffff00);
    view.label("first", "#ffffff", 0, 0, 0, 1, 1);
    view.commit();
    const group = scene.children[0] as never;
    const before = spriteMaterials(group);
    view.reset();
    view.label("second", "#ffffff", 0, 0, 0, 1, 1);
    view.commit();

    // Every ring and blob and both pill halves are attached, used or not.
    const owned = new Set([
      ...ownedBy(group),
      ...before,
      ...spriteMaterials(group),
    ]);
    // Ring geometry, 12 ring materials; spark mesh, geometry, material; blob geometry, 16 blob
    // materials; two pill geometries and materials; 8 label materials; two label textures.
    expect(owned.size).toBe(1 + 12 + 3 + 1 + 16 + 4 + 8 + 2);
    const freed = watchFreed(owned);
    expect(scene.children).toContain(group);
    view.dispose();
    expect(scene.children).not.toContain(group);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    expect(() => view.dispose()).not.toThrow();
  });
});
