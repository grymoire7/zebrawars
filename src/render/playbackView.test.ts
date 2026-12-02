import { describe, expect, it } from "vitest";
import { createPlaybackView } from "./playbackView";
import { vec3 } from "./viewTestKit";

// Playback makes no geometry, material or texture of its own: it only poses the views it is
// handed, and the screen disposes those. So dispose must free nothing and touch none of them.
describe("playback view dispose", () => {
  it("does not touch the views it was handed, and can be called twice", () => {
    const touched: string[] = [];
    const watch = (name: string) =>
      new Proxy(
        {},
        {
          get: (_, key) => {
            touched.push(`${name}.${String(key)}`);
            return () => undefined;
          },
        },
      );
    const view = createPlaybackView({
      board: watch("board"),
      swarms: watch("swarms"),
      pathogens: watch("pathogens"),
      granulomas: watch("granulomas"),
      fx: watch("fx"),
      tilePosition: (c: { x: number; y: number }) => vec3(c.x, 0, c.y),
    } as never);
    expect(() => view.dispose()).not.toThrow();
    expect(() => view.dispose()).not.toThrow();
    expect(touched).toEqual([]);
  });
});
