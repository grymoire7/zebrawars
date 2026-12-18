import { describe, expect, it } from "vitest";
import { sameCoord } from "../board";
import { duelLoadout } from "../scenarios";
import { battleWaves } from "../life/loadout";
import { battleSettings, PARAMS } from "../params";
import type { Arrival, BattleState, Coord, SimEvent } from "../types";
import { validateBattle } from "../validate";
import { BOTS, playBattle } from "./bots";
import { generateIntents, telegraph } from "./intents";
import { battleStatus } from "./outcome";
import { battleFromLoadout } from "./setup";
import { rules87Off } from "./testSupport";
import { resolveTurn } from "./resolve";

// Duel board: s1 1,6  s2 3,6  s3 5,6; strep p1 size 2 at 1,2; mold p2 size 2 at 5,2.

const DOOR: Coord = { x: 3, y: 0 };
const strep = (turn: number, door: Coord = DOOR): Arrival => ({
  turn,
  kind: "strep",
  size: 1,
  door,
});

function withArrivals(arrivals: Arrival[], seed = 1): BattleState {
  return rules87Off(battleFromLoadout({ ...duelLoadout(seed), arrivals }));
}

/** The same battle on turn `turn` (arrivals due then), a swarm optionally standing on `at`. */
function atTurn(b: BattleState, turn: number, swarmAt?: Coord): BattleState {
  const swarms = swarmAt
    ? b.swarms.map((s) => (s.id === "s2" ? { ...s, at: swarmAt } : s))
    : b.swarms;
  return generateIntents({ ...b, turn, swarms });
}

const types = (events: readonly SimEvent[]) => events.map((e) => e.type);

describe("the schedule", () => {
  it("is carried into the battle in turn order, and validated", () => {
    const b = withArrivals([strep(4), strep(3, { x: 1, y: 0 })]);
    expect(b.arrivals.map((a) => a.turn)).toEqual([3, 4]);
    expect(validateBattle(b)).toEqual([]);
    expect(validateBattle({ ...b, arrivals: [strep(3), strep(3)] })).toEqual([
      expect.stringContaining("two arrivals"),
    ]);
    expect(
      validateBattle({ ...b, arrivals: [strep(3, { x: 9, y: 0 })] }),
    ).toEqual([expect.stringContaining("out of bounds")]);
    expect(
      validateBattle({
        ...b,
        arrivals: [{ ...strep(3), kind: "strep", size: 9 }],
      }),
    ).toEqual([expect.stringContaining("invalid size")]);
  });

  const strepAt = (x: number, y: number, size = 1) => ({
    kind: "strep" as const,
    size,
    at: { x, y },
  });

  it("holds back the threats past onBoard, to arrive delay turns in at their own tile", () => {
    const threats = [
      strepAt(1, 0),
      strepAt(5, 0),
      strepAt(3, 1),
      strepAt(0, 2),
    ];
    const w = battleWaves(threats, {
      onBoard: 2,
      delay: 2,
      secondGroups: 0,
      sizeDrop: 1,
    });
    expect(w.exposures).toEqual(threats.slice(0, 2));
    expect(w.arrivals).toEqual([
      { turn: 3, kind: "strep", size: 1, door: { x: 3, y: 1 } },
      { turn: 3, kind: "strep", size: 1, door: { x: 0, y: 2 } },
    ]);
  });

  it("sends smaller second groups, delay turns in, on doors no exposure starts on", () => {
    const exposures = [
      strepAt(1, 0, 2),
      { kind: "aspergillus" as const, size: 1, at: { x: 5, y: 0 } },
      strepAt(3, 0, 3),
    ];
    const w = battleWaves(exposures, {
      onBoard: "all",
      delay: 3,
      secondGroups: 2,
      sizeDrop: 1,
    });
    expect(w.exposures).toEqual(exposures);
    // Doors in PARAMS.setup.doors order, skipping the three the exposures start on.
    expect(w.arrivals).toEqual([
      { turn: 4, kind: "strep", size: 1, door: { x: 6, y: 2 } },
      { turn: 4, kind: "aspergillus", size: 1, door: { x: 0, y: 2 } },
    ]);
  });

  it("keeps a second group off the tiles held-back threats arrive at", () => {
    const w = battleWaves([strepAt(1, 0, 2), strepAt(6, 2)], {
      onBoard: 1,
      delay: 2,
      secondGroups: 1,
      sizeDrop: 1,
    });
    expect(w.arrivals).toEqual([
      { turn: 3, kind: "strep", size: 1, door: { x: 6, y: 2 } },
      { turn: 3, kind: "strep", size: 1, door: { x: 5, y: 0 } },
    ]);
  });

  it("builds each kind's battle from its own wave settings", () => {
    const threats = [strepAt(1, 0, 2), strepAt(5, 0), strepAt(3, 1)];
    const full = battleWaves(threats, PARAMS.battle.full.waves);
    expect(full.exposures).toHaveLength(3);
    expect(full.arrivals?.map((a) => a.turn)).toEqual([4, 4, 4]);
    const skirmish = battleWaves(threats, PARAMS.battle.skirmish.waves);
    expect(skirmish.exposures).toHaveLength(2);
    expect(skirmish.arrivals).toEqual([
      { turn: 3, kind: "strep", size: 1, door: { x: 3, y: 1 } },
    ]);
  });
});

describe("the telegraph", () => {
  it("marks an arrival due this turn at its door, and nothing for later ones", () => {
    const b = atTurn(withArrivals([strep(3), strep(5, { x: 1, y: 0 })]), 3);
    const marks = telegraph(b).filter((m) => m.type === "arrive");
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({
      type: "arrive",
      kind: "strep",
      from: DOOR,
      to: DOOR,
      sizeAfter: 1,
      childSize: 1,
      blockedBy: null,
      cancelledBy: null,
    });
    expect(
      telegraph(atTurn(withArrivals([strep(3)]), 2)).some(
        (m) => m.type === "arrive",
      ),
    ).toBe(false);
  });

  it("shows a swarm on the door as the blocker, with the orders as they will stand", () => {
    const b = atTurn(withArrivals([strep(3)]), 3, DOOR);
    expect(telegraph(b).find((m) => m.type === "arrive")?.blockedBy).toBe("s2");
  });

  it("keeps spreads and spores off a door due this turn or the next", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const b = atTurn(withArrivals([strep(3)], seed), 2);
      for (const i of b.intents)
        if (i.type === "spread" || i.type === "spore")
          expect(sameCoord(i.to, DOOR)).toBe(false);
    }
  });
});

describe("landing", () => {
  it("lands the group in the intents phase with a new germ id", () => {
    const b = atTurn(withArrivals([strep(3)]), 3);
    const r = resolveTurn(b, []);
    const p = r.state.germs.find((q) => sameCoord(q.at, DOOR));
    expect(p).toMatchObject({ kind: "strep", size: 1, hidden: false });
    expect(r.events).toContainEqual({
      type: "Arrived",
      germId: p?.id,
      kind: "strep",
      size: 1,
      at: DOOR,
    });
    expect(r.state.arrivals).toEqual([]);
    expect(validateBattle(r.state)).toEqual([]);
  });

  it("reports each group's own missed-dose bonus as it lands", () => {
    const other: Coord = { x: 1, y: 0 };
    const b = battleFromLoadout({
      ...duelLoadout(1),
      kind: "skirmish",
      arrivals: [strep(3), strep(3, other)],
      load: 1,
    });
    const r = resolveTurn(atTurn(b, 3), []);
    const arrived = r.events.flatMap((e) =>
      e.type === "Arrived" ? [[e.at, e.size, e.bonus ?? 0]] : [],
    );
    expect(arrived).toEqual([
      [DOOR, 2, 1],
      [other, 1, 0],
    ]);
  });

  it("is killed by a swarm standing on the door when it is leaky", () => {
    const b = atTurn(withArrivals([strep(3)]), 3, DOOR);
    const r = resolveTurn(b, []);
    expect(r.events).toContainEqual({
      type: "ArrivalBlocked",
      kind: "strep",
      size: 1,
      at: DOOR,
      swarmId: "s2",
      fate: "died",
    });
    expect(r.state.germs.some((q) => sameCoord(q.at, DOOR))).toBe(false);
    expect(r.state.arrivals).toEqual([]);
  });

  it("comes back next turn at the nearest free door when it is sealed", () => {
    const staph: Arrival = { turn: 3, kind: "staph", size: 2, door: DOOR };
    const b = atTurn(withArrivals([staph]), 3, DOOR);
    const r = resolveTurn(b, []);
    expect(r.events.find((e) => e.type === "ArrivalBlocked")).toMatchObject({
      fate: "delayed",
      swarmId: "s2",
    });
    expect(r.state.arrivals).toHaveLength(1);
    const back = r.state.arrivals[0];
    expect(back).toMatchObject({ turn: 4, kind: "staph", size: 2 });
    expect(sameCoord(back.door, DOOR)).toBe(false);
    expect(PARAMS.setup.doors.some((d) => sameCoord(d, back.door))).toBe(true);
    expect(validateBattle(r.state)).toEqual([]);
    // Nothing at the old door, and the mark moves with it.
    expect(telegraph(r.state).find((m) => m.type === "arrive")?.from).toEqual(
      back.door,
    );
  });

  it("comes back at the nearest door on any edge with varied germ placement", () => {
    // s2 stands on 3,6, a bottom-edge door with the dice vessels; 2,6 and 4,6 are the nearest
    // doors (2 steps from 1,5 and 5,5), and ties go row-major.
    const door: Coord = { x: 3, y: 6 };
    const staph: Arrival = { turn: 3, kind: "staph", size: 2, door };
    const duel = withArrivals([staph]);
    const b = atTurn({ ...duel, settings: battleSettings("full") }, 3, door);
    const r = resolveTurn(b, []);
    expect(r.state.arrivals).toEqual([
      { ...staph, turn: 4, door: { x: 2, y: 6 } },
    ]);
    expect(validateBattle(r.state)).toEqual([]);
  });

  it("tries again next turn when something else sits on the door", () => {
    const b = atTurn(withArrivals([strep(3, { x: 5, y: 2 })]), 3);
    const r = resolveTurn(b, []);
    expect(types(r.events)).toContain("ArrivalBlocked");
    expect(r.state.arrivals[0].turn).toBe(4);
  });
});

describe("the battle stays open", () => {
  it("is not over while an arrival is pending, even with the board clear", () => {
    const b = withArrivals([strep(3)]);
    const orders = [
      {
        type: "engulf" as const,
        swarmId: "s1",
        germId: "p1",
        from: { x: 1, y: 3 },
      },
    ];
    // Clear the board by hand: the mold is killed by a charge-free shortcut (state edit).
    const cleared: BattleState = {
      ...b,
      germs: b.germs.filter((p) => p.id === "p1"),
      intents: [],
    };
    const r = resolveTurn(generateIntents(cleared), orders);
    expect(r.state.germs).toEqual([]);
    expect(r.status.over).toBe(false);
    const r2 = resolveTurn(r.state, []);
    expect(r2.status.over).toBe(false);
    // Turn 3: it lands, so the board is not clear; a swarm there ends it on turn 4.
    const r3 = resolveTurn(r2.state, []);
    expect(r3.state.germs).toHaveLength(1);
    expect(battleStatus(r3.state).over).toBe(false);
  });

  it("is over at the clock whatever is still due", () => {
    const b = withArrivals([strep(PARAMS.battle.full.maxTurns + 2)]);
    expect(
      battleStatus({ ...b, turn: PARAMS.battle.full.maxTurns + 1 }),
    ).toMatchObject({
      over: true,
      reason: "maxTurns",
    });
  });
});

describe("determinism", () => {
  it("plays the same arrivals the same way", () => {
    const run = () =>
      playBattle(
        BOTS.careful,
        withArrivals([strep(3), strep(4, { x: 1, y: 0 })], 5),
        5,
      );
    expect(run()).toEqual(run());
    expect(validateBattle(run().final)).toEqual([]);
  });
});
