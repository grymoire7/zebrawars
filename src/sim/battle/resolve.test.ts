import { describe, expect, it } from "vitest";
import { distance, isAdjacent, sameCoord } from "../board";
import { PARAMS } from "../params";
import { germKind } from "../germs";
import { loadScenario } from "../scenarios";
import { duelBoard, placed } from "./testSupport";
import type { BattleState, Germ, SimEvent } from "../types";
import { validateBattle } from "../validate";
import { generateIntents, telegraph } from "./intents";
import { battleStatus } from "./outcome";
import { resolveTurn } from "./resolve";

const SEEDS = 1000;
const TURNS = 6;

function load(seed: number): BattleState {
  return duelBoard(seed);
}

/** What the telegraph promises for a zero-order turn, computed straight from the intents. */
function promise(battle: BattleState): {
  germs: Germ[];
  events: SimEvent["type"][];
} {
  const germs = battle.germs.map((p) => ({ ...p }));
  const events: SimEvent["type"][] = [];
  let nextId = battle.nextId;
  for (const i of battle.intents) {
    const p = germs.find((q) => q.id === i.germId) as Germ;
    if (i.type === "stall") continue;
    if (i.type === "grow") {
      Object.assign(p, { size: p.size + i.amount });
      events.push("Grew");
    } else if (battle.swarms.some((s) => sameCoord(s.at, i.to))) {
      events.push("Blocked");
    } else {
      germs.push({
        id: `p${nextId++}`,
        kind: p.kind,
        size: i.size,
        at: i.to,
        hidden: false,
      });
      Object.assign(p, { size: p.size - i.cost });
      events.push(i.type === "spread" ? "Spread" : "Spored");
    }
  }
  // Arrivals land after the intents, on a free tile (no swarm moves with zero orders).
  for (const a of battle.arrivals.filter((q) => q.turn <= battle.turn)) {
    if (germs.some((q) => sameCoord(q.at, a.door))) continue;
    germs.push({
      id: `p${nextId++}`,
      kind: a.kind,
      size: a.size,
      at: a.door,
      hidden: false,
    });
    events.push("Arrived");
  }
  return { germs, events };
}

function run(seed: number, turns = TURNS): BattleState[] {
  const states = [load(seed)];
  for (let t = 0; t < turns; t++) {
    // A do-nothing battle can end early now (the backup stop), so stop where it does.
    if (battleStatus(states[states.length - 1]).over) break;
    states.push(resolveTurn(states[states.length - 1], []).state);
  }
  return states;
}

const TICK: readonly SimEvent["type"][] = [
  "InflammationChanged",
  "TissueDamaged",
];

// Each board must exercise these germ actions. A skirmish is size-1 strep, which never spores; its
// swarms stand on vessels, where a spread can land on one and be blocked.
const ACTIONS: Record<string, string[]> = {
  duel: ["Blocked", "Grew", "Spored", "Spread"],
  "first-board": ["Blocked", "Grew", "Spored", "Spread"],
  "lake-week": ["Blocked", "Grew", "Spored", "Spread"],
  skirmish: ["Arrived", "Blocked", "Grew", "Spread"],
};

describe.each(Object.keys(ACTIONS))(
  "zero orders equals telegraph on %s",
  (scenario) => {
    it(`holds for ${SEEDS} seeds over up to ${TURNS} turns`, () => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        let battle = placed(loadScenario(scenario, seed) as BattleState);
        for (let t = 0; t < Math.min(TURNS, battle.maxTurns); t++) {
          if (battleStatus(battle).over) break;
          const expected = promise(battle);
          const { state, events } = resolveTurn(battle, []);
          expect(state.germs).toEqual(expected.germs);
          // Germ actions come first, then only the inflammation tick, which never touches them.
          const acts = events.filter((e) => !TICK.includes(e.type));
          expect(events.slice(acts.length).map((e) => e.type)).toEqual(
            events.filter((e) => TICK.includes(e.type)).map((e) => e.type),
          );
          expect(acts.map((e) => e.type)).toEqual(expected.events);
          const acting = battle.intents.filter((i) => i.type !== "stall");
          acts
            .filter((e) => e.type !== "Arrived")
            .forEach((e, k) => {
              expect("germId" in e && e.germId).toBe(acting[k].germId);
            });
          for (const e of acts) seen.add(e.type);
          expect(state.swarms).toEqual(battle.swarms);
          expect(state.turn).toBe(battle.turn + 1);
          battle = state;
        }
      }
      expect([...seen].sort()).toEqual(ACTIONS[scenario]);
    });

    it("matches the telegraph marks the renderer draws", () => {
      for (let seed = 1; seed <= 100; seed++) {
        for (const battle of run(seed).slice(0, -1)) {
          const next = resolveTurn(battle, []).state;
          for (const m of telegraph(battle)) {
            const after = next.germs.find((p) => p.id === m.germId);
            expect(after?.size).toBe(m.sizeAfter);
            if (m.to && !m.blockedBy) {
              const child = next.germs.find((p) => sameCoord(p.at, m.to!));
              expect(child?.size).toBe(m.childSize);
            }
          }
        }
      }
    });
  },
);

describe("intents", () => {
  it("are legal, unique per germ and target, and valid every turn", () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const battle of run(seed)) {
        expect(validateBattle(battle)).toEqual([]);
        const targets = new Set<string>();
        for (const i of battle.intents) {
          const p = battle.germs.find((q) => q.id === i.germId);
          expect(p).toBeDefined();
          if (!p) continue;
          if (i.type === "stall") continue;
          if (i.type === "grow") {
            expect(i.amount).toBeGreaterThan(0);
            expect(p.size + i.amount).toBeLessThanOrEqual(PARAMS.maxGermSize);
            continue;
          }
          const key = `${i.to.x},${i.to.y}`;
          expect(targets.has(key)).toBe(false);
          targets.add(key);
          expect(battle.germs.some((q) => sameCoord(q.at, i.to))).toBe(false);
          expect(battle.granulomas.some((g) => sameCoord(g.at, i.to))).toBe(
            false,
          );
          expect(p.size - i.cost).toBeGreaterThanOrEqual(1);
          if (i.type === "spread") {
            expect(germKind(p.kind).canSpore).toBe(false);
            expect(isAdjacent(p.at, i.to)).toBe(true);
          } else {
            expect(germKind(p.kind).canSpore).toBe(true);
            const b = PARAMS.intents[p.kind];
            expect(distance(p.at, i.to)).toBeGreaterThanOrEqual(
              b.sporeMinDistance,
            );
            expect(distance(p.at, i.to)).toBeLessThanOrEqual(
              b.sporeMaxDistance,
            );
          }
        }
      }
    }
  });

  it("are already rolled when a scenario loads", () => {
    const battle = load(1);
    expect(battle.intents.map((i) => i.germId)).toEqual(["p1", "p2"]);
    // The mold starts below spore size, so turn 1 always shows it growing.
    expect(battle.intents[1]).toEqual({
      type: "grow",
      germId: "p2",
      amount: 1,
    });
  });

  it("skip hidden germs", () => {
    const base = load(3);
    const battle = generateIntents({
      ...base,
      germs: base.germs.map((p) => ({ ...p, hidden: p.id === "p1" })),
    });
    expect(battle.intents.map((i) => i.germId)).toEqual(["p2"]);
  });

  it("never consume the resolution stream", () => {
    const states = run(42);
    for (const s of states)
      expect(s.rng.resolution).toEqual(states[0].rng.resolution);
    expect(states[1].rng.intents).not.toEqual(states[0].rng.intents);
  });
});

describe("resolveTurn", () => {
  it("is deterministic per seed", () => {
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
  });

  it("survives a JSON round-trip of every state and event list", () => {
    let battle = load(11);
    for (let t = 0; t < TURNS; t++) {
      if (battleStatus(battle).over) break;
      const result = resolveTurn(battle, []);
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
      const reloaded = JSON.parse(JSON.stringify(battle)) as BattleState;
      expect(resolveTurn(reloaded, [])).toEqual(result);
      battle = result.state;
    }
  });

  it("treats hold as no order and rejects a wall-off with no load", () => {
    const battle = load(1);
    expect(resolveTurn(battle, [{ type: "hold", swarmId: "s1" }])).toEqual(
      resolveTurn(battle, []),
    );
    expect(() =>
      resolveTurn(battle, [{ type: "wallOff", swarmId: "s1" }]),
    ).toThrow(/Swarm 1 has nothing to wall off/);
    expect(() =>
      resolveTurn(battle, [
        { type: "hold", swarmId: "s1" },
        { type: "hold", swarmId: "s1" },
      ]),
    ).toThrow(/two orders/);
    expect(() =>
      resolveTurn(battle, [{ type: "hold", swarmId: "s9" }]),
    ).toThrow(/no swarm s9/);
  });

  it("blocks a spread onto a swarm and charges no cost", () => {
    const base = load(1);
    const battle: BattleState = {
      ...base,
      swarms: [
        { ...base.swarms[0], at: { x: 1, y: 3 } },
        ...base.swarms.slice(1),
      ],
      intents: [
        {
          type: "spread",
          germId: "p1",
          to: { x: 1, y: 3 },
          size: 1,
          cost: 1,
        },
      ],
    };
    const { state, events } = resolveTurn(battle, []);
    expect(events.filter((e) => !TICK.includes(e.type))).toEqual([
      {
        type: "Blocked",
        germId: "p1",
        intent: "spread",
        at: { x: 1, y: 3 },
        swarmId: "s1",
      },
    ]);
    expect(state.germs).toEqual(base.germs);
    expect(state.nextId).toBe(base.nextId);
  });

  it("lets the first intent in order win a shared target and drops the other silently", () => {
    const base = load(1);
    const to = { x: 3, y: 2 };
    const battle: BattleState = {
      ...base,
      germs: [
        { ...base.germs[0], at: { x: 2, y: 2 } },
        { ...base.germs[1], size: 3, at: { x: 4, y: 5 } },
      ],
      intents: [
        { type: "spread", germId: "p1", to, size: 1, cost: 0 },
        { type: "spore", germId: "p2", to, size: 1, cost: 1 },
      ],
    };
    const { state, events } = resolveTurn(battle, []);
    expect(
      events.filter((e) => !TICK.includes(e.type)).map((e) => e.type),
    ).toEqual(["Spread"]);
    expect(state.germs.filter((p) => sameCoord(p.at, to))).toEqual([
      { id: "p3", kind: "strep", size: 1, at: to, hidden: false },
    ]);
    expect(state.germs.find((p) => p.id === "p2")?.size).toBe(3);
  });

  it("cancels the intent of a germ that is gone", () => {
    const base = load(1);
    const battle: BattleState = { ...base, germs: base.germs.slice(1) };
    const { events } = resolveTurn(battle, []);
    expect(events.every((e) => !("germId" in e) || e.germId !== "p1")).toBe(
      true,
    );
  });
});
