import { describe, expect, it } from "vitest";
import { duelBoard, RULES_112_OFF, RULES_87_OFF } from "./testSupport";
import type { BattleKind, BattleState, Coord, Order } from "../types";
import { battleSettings } from "../params";
import { validateBattle } from "../validate";
import { engulfPreview, orderProblems } from "./orders";
import { resolveTurn } from "./resolve";

// Duel board: s1 1,6  s2 3,6  s3 5,6; p1 strep (leaky) size 2 at 1,2; p2 aspergillus (sealed)
// size 2 at 5,2. Intents are cleared so only the rule under test acts.

function quiet(kind: BattleKind): BattleState {
  const b = duelBoard(1);
  const settings = {
    ...battleSettings(kind),
    ...RULES_87_OFF,
    ...RULES_112_OFF,
  };
  return {
    ...b,
    kind,
    settings,
    maxTurns: settings.maxTurns,
    intents: [],
    residualKillChance: 0,
    meds: { ...b.meds, level: 0, glow: 0 },
  };
}

const engulf = (
  swarmId: string,
  germId: string,
  from: Coord | null,
): Order => ({
  type: "engulf",
  swarmId,
  germId,
  from,
});
const wallOff = (swarmId: string): Order => ({ type: "wallOff", swarmId });
const move = (swarmId: string, x: number, y: number): Order => ({
  type: "move",
  swarmId,
  to: { x, y },
});

describe("the digest turn", () => {
  it("keeps a swarm that engulfs a strep in a skirmish busy for exactly the next turn", () => {
    const { state } = resolveTurn(quiet("skirmish"), [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(state.swarms[0]).toMatchObject({
      busyTurns: 1,
      busyReason: "digesting",
    });
    expect(validateBattle(state)).toEqual([]);
    expect(orderProblems(state, [move("s1", 1, 4)])).toEqual([
      "Swarm 1 is busy",
    ]);

    const next = resolveTurn(state, []).state;
    expect(next.swarms[0]).toMatchObject({ busyTurns: 0 });
    expect(orderProblems(next, [move("s1", 1, 4)])).toEqual([]);
  });

  it("keeps a swarm that engulfs a sealed germ busy too, and rejects its orders while digesting", () => {
    const { state } = resolveTurn(quiet("skirmish"), [
      engulf("s3", "p2", { x: 5, y: 3 }),
    ]);
    const s3 = state.swarms[2];
    expect(s3).toMatchObject({ busyTurns: 1, busyReason: "digesting" });
    expect(s3.load).toHaveLength(1);
    expect(validateBattle(state)).toEqual([]);
    expect(orderProblems(state, [move("s3", 5, 4)])).toEqual([
      "Swarm 3 is busy",
    ]);
    expect(orderProblems(state, [wallOff("s3")])).toEqual(["Swarm 3 is busy"]);
    expect(orderProblems(state, [engulf("s1", "p1", { x: 1, y: 3 })])).toEqual(
      [],
    );

    const next = resolveTurn(state, []).state;
    expect(next.swarms[2]).toMatchObject({ busyTurns: 0 });
    expect(next.swarms[2].busyReason).toBeUndefined();
    expect(validateBattle(next)).toEqual([]);
    expect(orderProblems(next, [wallOff("s3")])).toEqual([]);
  });

  it("rejects a digesting swarm's engulf", () => {
    const battle = quiet("skirmish");
    const { state } = resolveTurn(battle, [engulf("s1", "p1", { x: 1, y: 3 })]);
    const p2 = state.germs.find((p) => p.id === "p2");
    expect(p2).toBeDefined();
    const nextTo = { x: p2!.at.x, y: p2!.at.y + 1 };
    expect(orderProblems(state, [engulf("s1", "p2", nextTo)])).toEqual([
      "Swarm 1 is busy",
    ]);
  });

  it("leaves the swarm free next turn in a full battle", () => {
    const { state } = resolveTurn(quiet("full"), [
      engulf("s1", "p1", { x: 1, y: 3 }),
    ]);
    expect(state.swarms[0]).toMatchObject({ busyTurns: 0 });
    expect(state.swarms[0].busyReason).toBeUndefined();
    expect(orderProblems(state, [move("s1", 1, 4)])).toEqual([]);
  });

  it("keeps blocking a spread by standing on its target free", () => {
    const battle: BattleState = {
      ...quiet("skirmish"),
      intents: [
        { type: "spread", germId: "p1", to: { x: 1, y: 3 }, size: 1, cost: 0 },
      ],
    };
    const { state, events } = resolveTurn(battle, [move("s1", 1, 3)]);
    expect(events.some((e) => e.type === "Blocked")).toBe(true);
    expect(state.swarms[0]).toMatchObject({ busyTurns: 0 });
  });

  it("says a walled swarm is busy walling off, not digesting", () => {
    const battle = quiet("skirmish");
    const loaded: BattleState = {
      ...battle,
      swarms: battle.swarms.map((s) =>
        s.id === "s1" ? { ...s, load: [{ kind: "aspergillus", size: 1 }] } : s,
      ),
    };
    const { state } = resolveTurn(loaded, [wallOff("s1")]);
    expect(state.swarms[0]).toMatchObject({
      busyTurns: 1,
      busyReason: "walledOff",
    });
  });

  it("previews the digest turn on an engulf, and no move range while busy", () => {
    const order = engulf("s3", "p2", { x: 5, y: 3 }) as Extract<
      Order,
      { type: "engulf" }
    >;
    expect(engulfPreview(quiet("skirmish"), [], order)).toMatchObject({
      busyTurns: 1,
      moveRangeIfLoaded: 0,
      moveRangeIfKilled: 0,
    });
    expect(engulfPreview(quiet("full"), [], order)).toMatchObject({
      busyTurns: 0,
      moveRangeIfLoaded: 2,
      moveRangeIfKilled: 3,
    });
  });
});
