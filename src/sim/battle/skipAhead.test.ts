import { describe, expect, it } from "vitest";
import { duelLoadout } from "../scenarios";
import type { Arrival, BattleState, Coord } from "../types";
import { generateIntents } from "./intents";
import { battleStatus } from "./outcome";
import {
  canSkipAhead,
  resolveSkippedTurn,
  skipAhead,
  waitingOnSwallowedOnly,
} from "./resolve";
import { battleFromLoadout } from "./setup";
import { rules87Off } from "./testSupport";

// Duel board: s1 1,6  s2 3,6  s3 5,6. Its two germs are taken off, so the board starts empty.

const DOOR: Coord = { x: 3, y: 0 };
const strep = (turn: number): Arrival => ({
  turn,
  kind: "strep",
  size: 1,
  door: DOOR,
});

/** An empty duel board on turn 1 with these arrivals still due. */
function emptyBoard(arrivals: Arrival[], seed = 1): BattleState {
  const b = rules87Off(battleFromLoadout({ ...duelLoadout(seed), arrivals }));
  return generateIntents({ ...b, germs: [] });
}

describe("canSkipAhead", () => {
  it("is true on an empty board with an arrival due on a later turn", () => {
    expect(canSkipAhead(emptyBoard([strep(4)]))).toBe(true);
  });

  it("is false while there is something to decide or nothing to wait for", () => {
    const b = emptyBoard([strep(4)]);
    const germ = {
      id: "p9",
      kind: "strep" as const,
      size: 1,
      at: { x: 3, y: 3 },
      hidden: false,
    };
    // A germ on the board.
    expect(canSkipAhead({ ...b, germs: [germ] })).toBe(false);
    // A hidden germ does not count: it is a reservoir, not a free germ.
    expect(canSkipAhead({ ...b, germs: [{ ...germ, hidden: true }] })).toBe(
      true,
    );
    // An arrival due this turn: its incoming mark shows.
    expect(canSkipAhead({ ...b, turn: 4 })).toBe(false);
    // Still placing the swarms.
    expect(canSkipAhead({ ...b, placing: true })).toBe(false);
    // Nothing due and nothing swallowed: the fight is over.
    expect(canSkipAhead(emptyBoard([]))).toBe(false);
  });
});

/** An empty board with no arrivals, s1 carrying a sealed mold that never dies, s2 beside it. */
function loadedBeside(): BattleState {
  const b = emptyBoard([]);
  return {
    ...b,
    residualKillChance: 0,
    meds: { ...b.meds, level: 0 },
    swarms: b.swarms.map((s) =>
      s.id === "s1"
        ? { ...s, load: [{ kind: "aspergillus" as const, size: 2 }] }
        : s.id === "s2"
          ? { ...s, at: { x: 2, y: 6 } }
          : s,
    ),
  };
}

describe("skipAhead", () => {
  it("plays held turns up to the turn the arrival is due, where its mark shows", () => {
    const r = skipAhead(emptyBoard([strep(4)]));
    expect(r.state.turn).toBe(4);
    expect(r.turns).toBe(3);
    expect(battleStatus(r.state).over).toBe(false);
    expect(canSkipAhead(r.state)).toBe(false);
  });

  it("waits out a swallowed germ to the end of the fight with no heat from the swarms", () => {
    const start = loadedBeside();
    expect(canSkipAhead(start)).toBe(true);
    const r = skipAhead(start);
    expect(r.status).toMatchObject({ over: true, reason: "maxTurns" });
    expect(r.turns).toBe(start.maxTurns);
    expect(r.state.board.tiles.every((t) => t.inflammation === 0)).toBe(true);
    expect(r.state.tissueHealth).toBe(start.tissueHealth);
    expect(r.state.swarms[0].load).toHaveLength(1);
  });

  it("stops early on the first turn the caller's stop picks", () => {
    const r = skipAhead(emptyBoard([strep(6)]), (s) => s.turn === 3);
    expect(r.state.turn).toBe(3);
    expect(r.turns).toBe(2);
    expect(r.last.before.turn).toBe(2);
    expect(canSkipAhead(r.state)).toBe(true);
  });

  it("replays turn by turn through resolveSkippedTurn, as a session log does", () => {
    const start = loadedBeside();
    const r = skipAhead(start);
    let replay = start;
    for (let i = 0; i < r.turns; i++) replay = resolveSkippedTurn(replay).state;
    expect(replay).toEqual(r.state);
  });
});

describe("waitingOnSwallowedOnly (#103)", () => {
  it("is true when the fight waits only on a swallowed germ", () => {
    expect(waitingOnSwallowedOnly(loadedBeside())).toBe(true);
  });

  it("is false while an arrival is still due, a germ is on the board or nothing is swallowed", () => {
    const b = loadedBeside();
    expect(waitingOnSwallowedOnly({ ...b, arrivals: [strep(4)] })).toBe(false);
    expect(
      waitingOnSwallowedOnly({
        ...b,
        germs: [
          {
            id: "p9",
            kind: "strep",
            size: 1,
            at: { x: 3, y: 3 },
            hidden: false,
          },
        ],
      }),
    ).toBe(false);
    expect(waitingOnSwallowedOnly(emptyBoard([strep(4)]))).toBe(false);
    expect(waitingOnSwallowedOnly({ ...b, turn: b.maxTurns + 1 })).toBe(false);
  });
});
