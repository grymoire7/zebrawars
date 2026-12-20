import { describe, expect, it } from "vitest";
import {
  bubbleTail,
  gazeFor,
  nextBlinkDelayMs,
  screenKindFor,
  uniquifyIds,
} from "./zoreoModel";
import type { ArcId } from "./arcs";
import type { Run } from "./run";

const run = {} as Run;
const playOf = (a: ArcId) => (a === "tutorial" ? "tutorial" : "campaign");

describe("screenKindFor", () => {
  it("treats campaign and life requests as life", () => {
    expect(screenKindFor({ mode: "campaign" }, playOf)).toBe("life");
    expect(screenKindFor({ mode: "life", run }, playOf)).toBe("life");
  });
  it("treats a standalone life (no run) as life", () => {
    expect(screenKindFor({ mode: "life" }, playOf)).toBe("life");
  });
  it("treats battle requests as battle, with or without a run", () => {
    expect(screenKindFor({ mode: "battle" }, playOf)).toBe("battle");
    expect(screenKindFor({ mode: "battle", run }, playOf)).toBe("battle");
  });
  it("treats summary and epilogue as interlude", () => {
    for (const mode of ["summary", "epilogue"] as const)
      expect(screenKindFor({ mode, run }, playOf)).toBe("interlude");
  });
  it("treats title, arcs, arcComplete and arcIntro as menu", () => {
    expect(screenKindFor({ mode: "title" }, playOf)).toBe("menu");
    expect(screenKindFor({ mode: "arcs", variant: "xl" }, playOf)).toBe("menu");
    expect(
      screenKindFor(
        { mode: "arcComplete", arc: "summer", variant: "xl" },
        playOf,
      ),
    ).toBe("menu");
    expect(
      screenKindFor({ mode: "arcIntro", arc: "summer", variant: "xl" }, playOf),
    ).toBe("menu");
  });
  it("treats the skin skirmish as battle (it is played on the board)", () => {
    expect(
      screenKindFor(
        { mode: "skin", boardId: null, tier: "claim", seed: null },
        playOf,
      ),
    ).toBe("battle");
  });
  it("treats the week-end skin skirmish as battle too", () => {
    expect(screenKindFor({ mode: "skinWeek", run }, playOf)).toBe("battle");
  });
  it("treats a campaign arc as menu before its intro is seen and life after", () => {
    const base = { mode: "arcPlay", arc: "summer", variant: "xl" } as const;
    expect(screenKindFor(base, playOf)).toBe("menu");
    expect(screenKindFor({ ...base, introSeen: true }, playOf)).toBe("life");
  });
  it("treats a tutorial arc as menu without a part and battle with one", () => {
    const base = { mode: "arcPlay", arc: "tutorial", variant: "xl" } as const;
    expect(screenKindFor(base, playOf)).toBe("menu");
    expect(screenKindFor({ ...base, part: "a" }, playOf)).toBe("battle");
    expect(screenKindFor({ ...base, part: "b" }, playOf)).toBe("battle");
  });
  it("treats a single-battle arc as battle", () => {
    expect(
      screenKindFor(
        { mode: "arcPlay", arc: "summer", variant: "xl" },
        () => "battle",
      ),
    ).toBe("battle");
  });
});

describe("gazeFor", () => {
  it("looks at the panel in life, at the board in battle, and is hidden elsewhere", () => {
    expect(gazeFor("life")).toBe("panel");
    expect(gazeFor("battle")).toBe("board");
    expect(gazeFor("interlude")).toBeNull();
    expect(gazeFor("menu")).toBeNull();
  });
});

describe("uniquifyIds", () => {
  const svg =
    '<svg><defs><linearGradient id="zo-a"/></defs>' +
    '<path fill="url(#zo-a)"/><use href="#zo-a"/><g class="zo-lid"/></svg>';
  it("rewrites ids and their references but not classes", () => {
    const out = uniquifyIds(svg, "c1");
    expect(out).toContain('id="c1-a"');
    expect(out).toContain("url(#c1-a)");
    expect(out).toContain('href="#c1-a"');
    expect(out).toContain('class="zo-lid"');
    expect(out).not.toContain('id="zo-a"');
  });
  it("gives two copies no id in common", () => {
    const ids = (s: string) =>
      [...s.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    const a = ids(uniquifyIds(svg, "c1"));
    const b = ids(uniquifyIds(svg, "t2"));
    expect(a.filter((id) => b.includes(id))).toEqual([]);
  });
});

describe("uniquifyIds with another source prefix", () => {
  it("rewrites the given prefix in ids and references only", () => {
    const svg =
      '<svg><g id="zs-a"/><path fill="url(#zs-a)"/><g class="zs-v1"/></svg>';
    const out = uniquifyIds(svg, "isl", "zs-");
    expect(out).toContain('id="isl-a"');
    expect(out).toContain("url(#isl-a)");
    expect(out).toContain('class="zs-v1"');
  });
});

describe("nextBlinkDelayMs", () => {
  it("stays between 2500 and 6000 ms across the whole range of rand", () => {
    for (const r of [0, 0.5, 0.999999]) {
      const d = nextBlinkDelayMs(r);
      expect(d).toBeGreaterThanOrEqual(2500);
      expect(d).toBeLessThanOrEqual(6000);
    }
  });
});

describe("bubbleTail", () => {
  const bubble = { left: 10, top: 8, width: 200, height: 60 };

  it("runs from the bubble's right edge to Zoreo's mouth", () => {
    const t = bubbleTail(bubble, { x: 240, y: 50 }, 16);
    expect(t).not.toBeNull();
    const [a, tip, b] = t!;
    // The tip is the mouth, in the bubble's own coordinates.
    expect(tip).toEqual({ x: 230, y: 42 });
    // The base is on the right edge, 16 pixels wide, level with the mouth.
    expect(a.x).toBe(200);
    expect(b.x).toBe(200);
    expect(b.y - a.y).toBe(16);
    expect((a.y + b.y) / 2).toBe(42);
  });

  it("keeps the base clear of the bubble's rounded corners", () => {
    const [a, , b] = bubbleTail(bubble, { x: 240, y: 200 }, 16, 12)!;
    expect(b.y).toBe(60 - 12);
    expect(a.y).toBe(60 - 12 - 16);
    const [c, , d] = bubbleTail(bubble, { x: 240, y: -40 }, 16, 12)!;
    expect(c.y).toBe(12);
    expect(d.y).toBe(12 + 16);
  });

  it("draws no tail when the mouth is not to the bubble's right", () => {
    expect(bubbleTail(bubble, { x: 150, y: 40 }, 16)).toBeNull();
  });
});
