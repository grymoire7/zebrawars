import { describe, expect, it } from "vitest";
import { distance, isAdjacent, reachableTiles, swarmBlockers } from "./board";
import { PARAMS, turnLimit } from "./params";
import { wallOf } from "./germs";
import { rngNext } from "./rng";
import { loadScenario, SCENARIO_NAMES } from "./scenarios";
import { duelBoard, placed } from "./battle/testSupport";
import type { BattleState, GameState } from "./types";
import { validateBattle } from "./validate";

describe.each(SCENARIO_NAMES)("scenario %s", (name) => {
  const battle = loadScenario(name) as BattleState;

  it("is structurally valid: in bounds, no overlaps, known kinds", () => {
    expect(validateBattle(battle)).toEqual([]);
  });

  it("matches the params board and swarm count", () => {
    expect(battle.board.width).toBe(PARAMS.boardWidth);
    expect(battle.board.height).toBe(PARAMS.boardHeight);
    // Swarms placed on vessels where the battle opens with placement.
    expect(placed(battle).swarms).toHaveLength(PARAMS.swarmCount);
  });

  it("survives a JSON round-trip unchanged", () => {
    const game: GameState = {
      schema: 1,
      mode: "battle",
      rng: { state: 7 },
      battle,
    };
    expect(JSON.parse(JSON.stringify(game))).toEqual(game);
  });

  it("is deterministic per seed and the rng streams differ", () => {
    expect(loadScenario(name, 5)).toEqual(loadScenario(name, 5));
    expect(loadScenario(name, 5)).not.toEqual(loadScenario(name, 6));
    expect(rngNext(battle.rng.intents).value).not.toBe(
      rngNext(battle.rng.resolution).value,
    );
  });
});

/** Germs some swarm can move next to and engulf on turn 1. */
function turnOneTargets(battle: BattleState): string[] {
  return battle.germs
    .filter((p) =>
      battle.swarms.some((s) =>
        reachableTiles(
          battle.board,
          s.at,
          battle.settings.moveRange,
          swarmBlockers(battle, s.id),
        ).some((t) => isAdjacent(t.at, p.at)),
      ),
    )
    .map((p) => p.id);
}

describe("first-board", () => {
  const battle = loadScenario("first-board") as BattleState;

  it("has three leaky and one sealed germ", () => {
    expect(battle.germs.map(wallOf).sort()).toEqual([
      "leaky",
      "leaky",
      "leaky",
      "sealed",
    ]);
  });

  it("opens with placement, its germs on the tiles it was playtested with", () => {
    expect(battle.placing).toBe(true);
    expect(battle.germs.map((p) => p.at)).toEqual([
      { x: 1, y: 2 },
      { x: 5, y: 2 },
      { x: 3, y: 0 },
      { x: 6, y: 4 },
    ]);
  });

  it("starts the mold at spore size, so turn 1 can telegraph a spore", () => {
    const mold = battle.germs.find((p) => p.id === "p2");
    expect(mold?.size).toBe(PARAMS.intents.aspergillus.actMinSize);
  });
});

describe("duel", () => {
  // As rule tests play it: fixed starts at move range 3.
  const battle = duelBoard();

  it("has one leaky and one sealed germ, both reachable on turn 1 at move range 3", () => {
    expect(battle.germs.map(wallOf).sort()).toEqual(["leaky", "sealed"]);
    expect(turnOneTargets(battle)).toEqual(["p1", "p2"]);
  });
});

describe("skirmish", () => {
  it("is a short battle of the skirmish's size-1 leaky threats, none next to a vessel", () => {
    const S = PARAMS.battle.skirmish;
    const vessels = S.vessels;
    for (let seed = 1; seed <= 200; seed++) {
      const battle = loadScenario("skirmish", seed) as BattleState;
      expect(battle).toMatchObject({
        kind: "skirmish",
        maxTurns: turnLimit(S),
      });
      const threats = battle.germs.length + battle.arrivals.length;
      expect(threats).toBeGreaterThanOrEqual(S.threats.min);
      expect(threats).toBeLessThanOrEqual(S.threats.max);
      expect(battle.germs).toHaveLength(PARAMS.battle.skirmish.waves.onBoard);
      expect(battle.germs.every((p) => wallOf(p) === "leaky")).toBe(true);
      expect(battle.arrivals.every((a) => wallOf(a) === "leaky")).toBe(true);
      for (const p of battle.germs)
        for (const v of vessels)
          expect(distance(v, p.at)).toBeGreaterThanOrEqual(
            S.germPlacement.minVesselDistance,
          );
    }
  });

  it("keeps every other scenario a full battle, tutorial-a's clock aside", () => {
    for (const name of SCENARIO_NAMES.filter((n) => n !== "skirmish"))
      expect(loadScenario(name)).toMatchObject({
        kind: "full",
        maxTurns: name === "tutorial-a" ? 3 : PARAMS.battle.full.maxTurns,
      });
  });
});

describe("loadScenario", () => {
  it("returns null for an unknown name", () => {
    expect(loadScenario("nope")).toBeNull();
    expect(loadScenario("toString")).toBeNull();
  });
});

describe("validateBattle", () => {
  it("reports overlaps and out-of-bounds entities", () => {
    const base = loadScenario("first-board") as BattleState;
    const bad: BattleState = {
      ...base,
      swarms: [
        ...base.swarms,
        { id: "s4", at: base.germs[0].at, load: [], busyTurns: 0 },
        { id: "s5", at: { x: 7, y: 0 }, load: [], busyTurns: 0 },
      ],
    };
    const problems = validateBattle(bad);
    expect(problems.some((p) => p.includes("overlaps"))).toBe(true);
    expect(problems.some((p) => p.includes("out of bounds"))).toBe(true);
  });
});
