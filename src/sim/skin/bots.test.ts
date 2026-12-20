import { describe, expect, it } from "vitest";
import { rngFromSeed } from "../rng";
import { SKIN_BOARDS } from "./boards";
import {
  SKIN_TIERS,
  chooseMove,
  playGame,
  playWeekGame,
  type SkinTier,
} from "./bots";
import { capacityOf, legalMoves, newGame, playMove } from "./rules";
import { stateFrom } from "./testSupport";

const CORNERS = [0, 4, 20, 24];

describe("every tier plays legally", () => {
  for (const tier of SKIN_TIERS) {
    it(`${tier} always picks a legal move`, () => {
      for (const board of SKIN_BOARDS) {
        for (let seed = 1; seed <= 50; seed++) {
          let rng = rngFromSeed(seed);
          let state = newGame(board);
          while (state.winner === null) {
            const pick = chooseMove(state, tier, rng);
            rng = pick.rng;
            expect(legalMoves(state)).toContain(pick.tile);
            state = playMove(state, pick.tile).state;
            expect(state.moves).toBeLessThan(500);
          }
        }
      }
    });
  }
});

describe("determinism", () => {
  it("gives the same tile and rng for the same state and rng", () => {
    const state = stateFrom(["a....", ".....", "..2..", ".....", "....1"]);
    for (const tier of SKIN_TIERS) {
      const a = chooseMove(state, tier, rngFromSeed(7));
      const b = chooseMove(state, tier, rngFromSeed(7));
      expect(b).toEqual(a);
    }
  });

  it("playGame repeats for the same seed", () => {
    const board = SKIN_BOARDS[0];
    for (const tier of SKIN_TIERS) {
      const other: SkinTier = "press";
      expect(playGame(board, tier, other, 42)).toEqual(
        playGame(board, tier, other, 42),
      );
    }
  });

  it("playWeekGame repeats for the same seed and counts the player's moves on every board", () => {
    for (const board of SKIN_BOARDS)
      for (let seed = 1; seed <= 10; seed++) {
        const game = playWeekGame(board, "ullage", "press", seed);
        expect(playWeekGame(board, "ullage", "press", seed)).toEqual(game);
        // No side owns every open tile before both have spread: a win takes a few moves.
        expect(game.playerMoves).toBeGreaterThan(1);
      }
  });

  it("playWeekGame takes the lookahead player, who draws no dice, so the germ rolls as in playGame", () => {
    for (const board of SKIN_BOARDS)
      for (let seed = 1; seed <= 3; seed++) {
        const week = playWeekGame(board, "lookahead", "ullage", seed);
        const survey = playGame(board, "lookahead", "ullage", seed);
        expect(week.winner).toBe(survey.winner);
        // playGame counts both sides' moves; the player moves first, so it makes the odd one.
        expect(week.playerMoves).toBe(Math.ceil(survey.moves / 2));
      }
  });
});

describe("ties", () => {
  it("are broken at random, not by tile position", () => {
    // Two full tiles of mine, no foes: claim may take either.
    const state = stateFrom(["..3..", ".....", ".....", ".....", "....2"]);
    const tiles = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      tiles.add(chooseMove(state, "claim", rngFromSeed(seed)).tile);
    }
    expect([...tiles].sort((a, b) => a - b)).toEqual([2, 24]);
  });
});

describe("random", () => {
  it("is not constant", () => {
    const state = stateFrom([".....", ".....", ".....", ".....", "....."]);
    const tiles = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      tiles.add(chooseMove(state, "random", rngFromSeed(seed)).tile);
    }
    expect(tiles.size).toBeGreaterThanOrEqual(5);
  });
});

describe("claim", () => {
  it("prefers a full tile of its own over an empty corner", () => {
    const state = stateFrom([".....", ".....", "..4..", ".....", "....."]);
    expect(chooseMove(state, "claim", rngFromSeed(1)).tile).toBe(12);
  });

  it("prefers an empty corner over an empty edge when none is full", () => {
    const state = stateFrom([".....", ".....", "..1..", ".....", "....."]);
    for (let seed = 1; seed <= 20; seed++) {
      expect(CORNERS).toContain(
        chooseMove(state, "claim", rngFromSeed(seed)).tile,
      );
    }
  });

  it("takes a capacity-3 tile, not capacity 4, when no empty corner is left", () => {
    // Corners belong to the germ, so the empties are edges (3) and the interior (4).
    const state = stateFrom(["a...a", ".....", "..1..", ".....", "a...a"]);
    for (let seed = 1; seed <= 20; seed++) {
      const tile = chooseMove(state, "claim", rngFromSeed(seed)).tile;
      expect(capacityOf(state, tile)).toBe(3);
    }
  });
});

describe("press", () => {
  it("prefers a full tile beside a full foe over another full tile", () => {
    // 2 is full (3 dots) with no foe; 24 is full (2 dots) beside full foe 23.
    const state = stateFrom(["..3..", ".....", ".....", ".....", "...c2"]);
    for (let seed = 1; seed <= 20; seed++) {
      expect([2, 24]).toContain(
        chooseMove(state, "claim", rngFromSeed(seed)).tile,
      );
      expect(chooseMove(state, "press", rngFromSeed(seed)).tile).toBe(24);
    }
  });

  it("prefers a full tile beside any foe over a full tile with none", () => {
    const state = stateFrom(["..3..", ".....", ".....", ".....", "...a2"]);
    expect(chooseMove(state, "press", rngFromSeed(1)).tile).toBe(24);
  });
});

describe("press rule order", () => {
  it("prefers a full tile beside a full foe over an earlier one beside a non-full foe", () => {
    const state = stateFrom(["2a...", ".....", ".....", ".....", "...c2"]);
    expect(chooseMove(state, "press", rngFromSeed(1)).tile).toBe(24);
  });
});

describe("ullage", () => {
  it("picks an advantage tile where claim would not", () => {
    // 12 has ullage 2, foe 13 has ullage 3: 12 is an advantage tile.
    const state = stateFrom([".....", ".....", "..2a.", ".....", "....."]);
    const claim = chooseMove(state, "claim", rngFromSeed(1)).tile;
    const ullage = chooseMove(state, "ullage", rngFromSeed(1)).tile;
    expect(ullage).toBe(12);
    expect(claim).not.toBe(ullage);
  });

  it("prefers a full tile of its own over an earlier advantage tile", () => {
    // 6 is an advantage tile (ullage 2 vs foe 7's 3); 24 is full with no foe beside it.
    const state = stateFrom([".....", ".2a..", ".....", ".....", "....2"]);
    expect(chooseMove(state, "ullage", rngFromSeed(1)).tile).toBe(24);
  });

  it("does not count empty neighbors as foes for the advantage rule", () => {
    const state = stateFrom([".....", ".....", "..1..", ".....", "....."]);
    for (let seed = 1; seed <= 20; seed++) {
      expect(CORNERS).toContain(
        chooseMove(state, "ullage", rngFromSeed(seed)).tile,
      );
    }
  });
});
