import { describe, expect, it } from "vitest";
import { duelBoard, RULES_87_OFF } from "./testSupport";
import { battleSettings } from "../params";
import type { BattleKind, BattleState, Coord, Intent, Order } from "../types";
import { validateBattle } from "../validate";
import { inflammationAt, type TileHeat } from "./inflammation";
import { telegraph } from "./intents";
import { engulfPreview, engulfTargets, orderProblems } from "./orders";
import { inflammationPreview, resolveTurn } from "./resolve";

// Rule (#92): with big germs on (the battle settings' bigGermSize, 3), a germ of size 3 or more is
// a big germ, and a lone swarm that engulfs it bites it instead: the germ shrinks by one and stays
// on its tile, and the swarm loads nothing.
//
// Duel board: s1 1,6  s2 3,6  s3 5,6; p1 strep (leaky) size 2 at 1,2; p2 aspergillus (sealed)
// size 2 at 5,2. Intents are cleared unless a test sets them, so only the rule under test acts.

const at = (x: number, y: number): Coord => ({ x, y });

function quiet(
  sizes: { p1?: number; p2?: number } = {},
  { kind = "full", big = true }: { kind?: BattleKind; big?: boolean } = {},
): BattleState {
  const b = duelBoard(1);
  const settings = {
    ...battleSettings(kind),
    ...RULES_87_OFF,
    bigGermSize: big ? 3 : null,
  };
  return {
    ...b,
    kind,
    settings,
    maxTurns: settings.maxTurns,
    intents: [],
    residualKillChance: 0,
    meds: { ...b.meds, level: 0, glow: 0 },
    germs: b.germs.map((p) => {
      const size = sizes[p.id as "p1" | "p2"];
      return size === undefined ? p : { ...p, size };
    }),
  };
}

const engulf = (
  swarmId: string,
  germId: string,
  from: Coord | null,
): Order => ({ type: "engulf", swarmId, germId, from });
// s3 steps to 5,3 and engulfs p2 (a bite when p2 is big).
const biteP2 = {
  type: "engulf" as const,
  swarmId: "s3",
  germId: "p2",
  from: at(5, 3),
};

describe("a bite", () => {
  it("shrinks a size-3 sealed germ to 2 on its tile and loads nothing", () => {
    const { state, events } = resolveTurn(quiet({ p2: 3 }), [
      engulf("s3", "p2", at(5, 3)),
    ]);
    expect(state.germs.find((p) => p.id === "p2")).toMatchObject({
      at: at(5, 2),
      size: 2,
    });
    expect(state.swarms[2]).toMatchObject({ at: at(5, 3), load: [] });
    expect(events).toContainEqual({
      type: "Bitten",
      swarmId: "s3",
      germId: "p2",
      at: at(5, 2),
      size: 2,
    });
    expect(events.some((e) => e.type === "Engulfed")).toBe(false);
    expect(validateBattle(state)).toEqual([]);
  });

  it("leaves a big leaky germ alive: a lone swarm no longer kills it outright", () => {
    const { state, events } = resolveTurn(quiet({ p1: 4 }), [
      engulf("s1", "p1", at(1, 3)),
    ]);
    expect(state.germs.find((p) => p.id === "p1")).toMatchObject({
      at: at(1, 2),
      size: 3,
    });
    expect(events.some((e) => e.type === "Killed")).toBe(false);
  });

  it("leaves a small germ to the engulf, as today", () => {
    const { state, events } = resolveTurn(quiet({ p1: 2 }), [
      engulf("s1", "p1", at(1, 3)),
    ]);
    expect(state.germs.map((p) => p.id)).toEqual(["p2"]);
    expect(events).toContainEqual({
      type: "Killed",
      germId: "p1",
      at: at(1, 2),
      cause: "engulf",
    });
  });

  it("starts no digest turn: the biter is free next turn in a skirmish", () => {
    const { state } = resolveTurn(quiet({ p2: 3 }, { kind: "skirmish" }), [
      engulf("s3", "p2", at(5, 3)),
    ]);
    expect(state.swarms[2]).toMatchObject({ busyTurns: 0 });
    expect(state.swarms[2].busyReason).toBeUndefined();
    expect(orderProblems(state, [engulf("s3", "p2", null)])).toEqual([]);
  });

  it("adds no fight heat: the germ's tile rises by its germ heat alone", () => {
    const battle = {
      ...quiet({ p2: 3 }),
      settings: { ...quiet().settings, bigGermSize: 3, fightHeat: 1 },
    };
    const orders = [engulf("s3", "p2", at(5, 3))];
    const tile = (heat: readonly TileHeat[]) =>
      heat.find((h) => h.at.x === 5 && h.at.y === 2);
    expect(tile(inflammationPreview(battle, orders).rising)).toEqual({
      at: at(5, 2),
      before: 0,
      after: 1,
      causes: ["germ"],
    });
    const { state } = resolveTurn(battle, orders);
    expect(inflammationAt(state, at(5, 2))).toBe(1);
  });

  it("never happens with big germs off: a lone swarm engulfs a size-4 germ whole", () => {
    const { state, events } = resolveTurn(quiet({ p2: 4 }, { big: false }), [
      engulf("s3", "p2", at(5, 3)),
    ]);
    expect(state.germs.map((p) => p.id)).toEqual(["p1"]);
    expect(state.swarms[2].load).toEqual([{ kind: "aspergillus", size: 4 }]);
    expect(events.some((e) => e.type === "Bitten")).toBe(false);
  });
});

// A mold sporing needs size 3 (actMinSize) and pays 1; strep spreading needs size 2 and pays 0.
const SPORE: Intent = {
  type: "spore",
  germId: "p2",
  to: at(2, 2),
  size: 1,
  cost: 1,
};
const SPREAD: Intent = {
  type: "spread",
  germId: "p1",
  to: at(0, 2),
  size: 1,
  cost: 0,
};

describe("a bite and the germ's telegraphed intent", () => {
  it("cancels a spore when the bite leaves the mold too small to spore", () => {
    const battle = { ...quiet({ p2: 3 }), intents: [SPORE] };
    const { state, events } = resolveTurn(battle, [
      engulf("s3", "p2", at(5, 3)),
    ]);
    expect(events.some((e) => e.type === "Spored")).toBe(false);
    expect(state.germs.map((p) => [p.id, p.size])).toEqual([
      ["p1", 2],
      ["p2", 2],
    ]);
  });

  it("lets a spread go ahead when the bitten strep is still big enough to spread", () => {
    const battle = { ...quiet({ p1: 3 }), intents: [SPREAD] };
    const { state, events } = resolveTurn(battle, [
      engulf("s1", "p1", at(1, 3)),
    ]);
    expect(events).toContainEqual(
      expect.objectContaining({ type: "Spread", germId: "p1", to: at(0, 2) }),
    );
    expect(state.germs.find((p) => p.id === "p1")?.size).toBe(2);
  });

  it("shows the cancelled spore in the telegraph, marked as the bite's", () => {
    const battle = { ...quiet({ p2: 3 }), intents: [SPORE] };
    const orders = [engulf("s3", "p2", at(5, 3))];
    expect(telegraph(battle)[0]).toMatchObject({
      cancelledByBite: null,
      sizeAfter: 2,
    });
    expect(telegraph(battle, orders)[0]).toMatchObject({
      germId: "p2",
      type: "spore",
      to: at(2, 2),
      cancelledBy: null,
      cancelledByBite: "s3",
      sizeAfter: 2,
    });
  });

  it("shows a spread that survives the bite from the bitten size", () => {
    const battle = { ...quiet({ p1: 3 }), intents: [SPREAD] };
    const [mark] = telegraph(battle, [engulf("s1", "p1", at(1, 3))]);
    expect(mark).toMatchObject({
      type: "spread",
      cancelledBy: null,
      cancelledByBite: null,
      sizeAfter: 2,
    });
  });

  it("shows a grow from the bitten size", () => {
    const grow: Intent = { type: "grow", germId: "p2", amount: 1 };
    const battle = { ...quiet({ p2: 3 }), intents: [grow] };
    const [mark] = telegraph(battle, [engulf("s3", "p2", at(5, 3))]);
    expect(mark).toMatchObject({
      cancelledByBite: null,
      sizeBefore: 2,
      sizeAfter: 3,
    });
  });
});

// A full swarm carries two germs (PARAMS.loadCap), so it has no free load slot. Its load cuts
// its move range, so s3 starts next to p2, at 5,3, and engulfs from there.
const engulfP2 = engulf("s3", "p2", null);
function fullS3(battle: BattleState): BattleState {
  const load = [
    { kind: "aspergillus" as const, size: 2 },
    { kind: "aspergillus" as const, size: 2 },
  ];
  return {
    ...battle,
    swarms: battle.swarms.map((s) =>
      s.id === "s3" ? { ...s, at: at(5, 3), load } : s,
    ),
  };
}

describe("a bite needs no free load slot", () => {
  it("lets a full swarm bite a big sealed germ, and its load stays as it was", () => {
    const battle = fullS3(quiet({ p2: 3 }));
    expect(orderProblems(battle, [engulfP2])).toEqual([]);
    expect(engulfTargets(battle, "s3").map((t) => t.germId)).toEqual(["p2"]);
    const { state } = resolveTurn(battle, [engulfP2]);
    expect(state.germs.find((p) => p.id === "p2")?.size).toBe(2);
    // Carried one more turn (#112), but the same germs.
    expect(state.swarms[2].load).toMatchObject(battle.swarms[2].load);
    expect(state.swarms[2].load).toHaveLength(battle.swarms[2].load.length);
  });

  it("still stops a full swarm engulfing a small sealed germ", () => {
    const battle = fullS3(quiet({ p2: 2 }));
    expect(orderProblems(battle, [engulfP2])).toEqual([
      "Swarm 3 is full (2/2)",
    ]);
    expect(engulfTargets(battle, "s3")).toEqual([]);
  });
});

describe("previewing a bite", () => {
  it("previews a lone engulf on a big germ as a bite: no kill, no load, no digest turn", () => {
    const battle = quiet({ p2: 3 }, { kind: "skirmish" });
    expect(engulfPreview(battle, [], biteP2)).toMatchObject({
      reason: null,
      outcome: "bites",
      killChance: 0,
      sizeAfter: 2,
      busyTurns: 0,
      loadIfLoaded: [],
    });
  });

  it("lists a big germ among the targets as a bite", () => {
    const battle = quiet({ p2: 3 });
    const targets = engulfTargets(battle, "s3");
    expect(targets.map((t) => [t.germId, t.outcome])).toEqual([
      ["p2", "bites"],
    ]);
  });

  it("previews a small germ as today", () => {
    expect(engulfPreview(quiet({ p2: 2 }), [], biteP2)).toMatchObject({
      outcome: "loads",
      sizeAfter: null,
    });
  });
});
