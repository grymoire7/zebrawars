import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firstBoardFixed } from "../sim/battle/testSupport";
import type { BattleState } from "../sim/types";
import { MAX_LABEL_BOOST, setLabelBoost } from "./labels";
import { ARRIVE_LABEL_HEIGHT, createTelegraphView } from "./telegraphView";
import {
  fakeDocument,
  fakeScene,
  fakeWindow,
  ownedBy,
  spriteMaterials,
  vec3,
  watchFreed,
} from "./viewTestKit";

beforeEach(() => {
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("window", fakeWindow);
});
afterEach(() => {
  vi.unstubAllGlobals();
  setLabelBoost(1000, 1000);
});

const mark = (over: Record<string, unknown>) => ({
  germId: "p1",
  type: "grow",
  from: { x: 1, y: 1 },
  to: null,
  sizeBefore: 1,
  sizeAfter: 2,
  childSize: 0,
  blockedBy: null,
  cancelledBy: null,
  cancelledByCharge: null,
  cancelledByBite: null,
  ...over,
});

describe("telegraph view dispose", () => {
  it("leaves the scene and frees its geometry and materials but not the shared labels", () => {
    const state: BattleState = {
      ...firstBoardFixed(1),
      arrivals: [{ turn: 0, kind: "strep", size: 2, door: { x: 0, y: 0 } }],
    };
    const scene = fakeScene();
    const view = createTelegraphView(scene as never, (c) => vec3(c.x, 0, c.y));
    // One of every kind of mark, blocked and open, so every shape and material is attached.
    const to = { x: 3, y: 1 };
    const arrive = (kind: string, blockedBy: string | null) =>
      mark({ type: "arrive", germId: "arrive:0", kind, blockedBy });
    view.update(state, [
      mark({ type: "grow" }),
      mark({ type: "stall" }),
      mark({ type: "spread", to }),
      mark({ type: "spread", to, blockedBy: "s1" }),
      mark({ type: "spore", to }),
      mark({ type: "spore", to, blockedBy: "s1" }),
      arrive("strep", null),
      arrive("staph", "s1"),
      arrive("burkholderia", null),
      arrive("aspergillus", null),
    ] as never);
    const owned = ownedBy(view.group);
    expect(owned.size).toBeGreaterThan(15);
    const labels = spriteMaterials(view.group);
    expect(labels.size).toBeGreaterThan(0);
    const freed = watchFreed([...owned, ...labels]);
    expect(scene.children).toContain(view.group);
    view.dispose();
    expect(scene.children).not.toContain(view.group);
    expect(view.group.children).toHaveLength(0);
    for (const o of owned) expect(freed.has(o)).toBe(true);
    // Label materials come from the shared label cache and must survive.
    for (const l of labels) expect(freed.has(l)).toBe(false);
    expect(() => view.dispose()).not.toThrow();
  });
});

interface LabelNode {
  readonly isSprite?: boolean;
  readonly position: { x: number; y: number; z: number };
  readonly scale: { x: number; y: number };
}

/** The labels drawn above the tiles (the "arrives" caption sits low on the ring's rim). */
const raisedLabels = (group: { children: unknown[] }) =>
  (group.children as LabelNode[]).filter(
    (o) => o.isSprite && o.position.y > 0.5,
  );

describe("telegraph labels on a phone board", () => {
  // A strep due at the near-row door 4,6 between two growing germs, as in seed 6 of the skirmish.
  const state: BattleState = {
    ...firstBoardFixed(1),
    arrivals: [{ turn: 0, kind: "strep", size: 1, door: { x: 4, y: 6 } }],
  };
  const draw = (marks: unknown[]) => {
    setLabelBoost(360, 300);
    const view = createTelegraphView(fakeScene() as never, (c) =>
      vec3(c.x, 0, c.y),
    );
    view.update(state, marks as never);
    return raisedLabels(view.group as never);
  };

  it("keeps an incoming pill and its neighbours' grow labels apart on the near row", () => {
    const labels = draw([
      mark({ germId: "g1", from: { x: 3, y: 6 } }),
      mark({
        type: "arrive",
        germId: "arrive:0",
        kind: "strep",
        from: { x: 4, y: 6 },
      }),
      mark({ germId: "g2", from: { x: 5, y: 6 } }),
    ]);
    expect(labels).toHaveLength(3);
    const byX = [...labels].sort((a, b) => a.position.x - b.position.x);
    for (let i = 1; i < byX.length; i++) {
      const [a, b] = [byX[i - 1]!, byX[i]!];
      const gap = b.position.x - a.position.x - (a.scale.x + b.scale.x) / 2;
      expect(gap).toBeGreaterThan(0);
    }
  });

  it("gives a lone incoming pill the full phone boost", () => {
    const [pill] = draw([
      mark({
        type: "arrive",
        germId: "arrive:0",
        kind: "strep",
        from: { x: 4, y: 6 },
      }),
      mark({ germId: "g1", from: { x: 1, y: 6 } }),
    ]).filter((l) => l.position.x === 4);
    expect(pill!.scale.y).toBeCloseTo(ARRIVE_LABEL_HEIGHT * MAX_LABEL_BOOST);
  });
});
