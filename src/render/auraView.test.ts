import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuraView } from "./auraView";
import {
  fakeDocument,
  fakeScene,
  fakeWindow,
  ownedBy,
  watchFreed,
} from "./viewTestKit";

beforeEach(() => {
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("window", fakeWindow);
});
afterEach(() => vi.unstubAllGlobals());

describe("aura view dispose", () => {
  it("leaves the scene and frees its plane, material and texture", () => {
    const scene = fakeScene();
    const view = createAuraView(scene as never, { width: 5, depth: 5 });
    const owned = ownedBy(view.group);
    // Geometry, material and the aura texture.
    expect(owned.size).toBe(3);
    const freed = watchFreed(owned);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    expect(() => view.dispose()).not.toThrow();
  });
});
