import { describe, expect, it } from "vitest";
import { rngFromSeed } from "../rng";
import { SKIN_BOARDS } from "./boards";
import { chooseMove } from "./bots";
import { lookaheadMove } from "./lookahead";
import { legalMoves, newGame, playMove } from "./rules";
import { stateFrom } from "./testSupport";

describe("the skin lookahead player", () => {
  it("always picks a legal move", () => {
    for (const board of SKIN_BOARDS) {
      for (let seed = 1; seed <= 3; seed++) {
        let rng = rngFromSeed(seed);
        let state = newGame(board);
        while (state.winner === null) {
          let tile: number;
          if (state.toMove === "player") {
            tile = lookaheadMove(state);
          } else {
            const pick = chooseMove(state, "ullage", rng);
            rng = pick.rng;
            tile = pick.tile;
          }
          expect(legalMoves(state)).toContain(tile);
          state = playMove(state, tile).state;
        }
      }
    }
  });

  it("takes a winning move", () => {
    // Only a dot on the full corner (24) spreads into the germ's last tile.
    const state = stateFrom(["11111", "11111", "11111", "11111", "111a2"]);
    expect(lookaheadMove(state)).toBe(24);
  });

  it("does not hand the germ a win on its next move", () => {
    // Found by play on the plus board: every other move lets the germ take the board next turn.
    const state = stateFrom(["23231", "b2*23", "b***1", "cb*ac", "babcb"]);
    expect(lookaheadMove(state)).toBe(4);
  });
});
