import { describe, expect, it } from "vitest";
import { rngFromSeed, rngInt, type RngState } from "../rng";
import { SKIN_BOARDS, SKIN_SIZE, type SkinBoard } from "./boards";
import {
  capacityOf,
  legalMoves,
  MAX_WAVES,
  neighborsOf,
  newGame,
  playMove,
  type SkinState,
  type SkinTile,
} from "./rules";
import { stateFrom } from "./testSupport";

const EMPTY = [".....", ".....", ".....", ".....", "....."];

/** The inverse of `stateFrom`, so expected boards read as drawings. */
function draw(
  tiles: readonly SkinTile[],
  blocked: readonly number[],
): string[] {
  const rows: string[] = [];
  for (let r = 0; r < SKIN_SIZE; r++) {
    let row = "";
    for (let c = 0; c < SKIN_SIZE; c++) {
      const i = r * SKIN_SIZE + c;
      const t = tiles[i];
      if (blocked.includes(i)) row += "*";
      else if (t.owner === null) row += ".";
      else if (t.owner === "player") row += String(t.dots);
      else row += String.fromCharCode(96 + t.dots);
    }
    rows.push(row);
  }
  return rows;
}

const drawState = (s: SkinState) => draw(s.tiles, s.blocked);
const totalDots = (s: SkinState) => s.tiles.reduce((n, t) => n + t.dots, 0);

/** A local seeded picker over `legalMoves` (not the bot module). */
function chooseRandom(
  state: SkinState,
  rng: RngState,
): { tile: number; rng: RngState } {
  const moves = legalMoves(state);
  const r = rngInt(rng, moves.length);
  return { tile: moves[r.value], rng: r.rng };
}

const board = (rows: string[]): SkinBoard => ({ id: "t", name: "t", rows });

describe("skin rules: capacity and neighbors", () => {
  it("corner 2, edge 3, middle 4 on an empty board", () => {
    const s = stateFrom(EMPTY);
    expect(capacityOf(s, 0)).toBe(2);
    expect(capacityOf(s, 24)).toBe(2);
    expect(capacityOf(s, 1)).toBe(3);
    expect(capacityOf(s, 10)).toBe(3);
    expect(capacityOf(s, 6)).toBe(4);
    expect(capacityOf(s, 12)).toBe(4);
    expect(neighborsOf(s, 6)).toEqual([1, 5, 7, 11]);
    expect(neighborsOf(s, 0)).toEqual([1, 5]);
  });

  it("drops by one per blocked neighbor, down to 1", () => {
    const s = stateFrom([".*...", ".....", ".....", ".....", "....."]);
    expect(capacityOf(s, 0)).toBe(1);
    expect(capacityOf(s, 2)).toBe(2);
    expect(capacityOf(s, 6)).toBe(3);
    expect(neighborsOf(s, 2)).toEqual([3, 7]);
    const one = stateFrom([".....", "..*..", ".*.*.", ".....", "....."]);
    expect(capacityOf(one, 12)).toBe(1);
    expect(neighborsOf(one, 12)).toEqual([17]);
  });

  it("rejects a tile off the board instead of wrapping to wrong neighbors", () => {
    const s = stateFrom(EMPTY);
    expect(() => neighborsOf(s, 25)).toThrow("no such tile");
    expect(() => neighborsOf(s, -1)).toThrow("no such tile");
    expect(() => neighborsOf(s, 2.5)).toThrow("no such tile");
    expect(() => capacityOf(s, 25)).toThrow("no such tile");
  });
});

describe("skin rules: new game and legal moves", () => {
  it("starts empty with the player to move", () => {
    const b = SKIN_BOARDS[0];
    const s = newGame(b);
    expect(s.boardId).toBe(b.id);
    expect(s.blocked).toEqual([7, 11, 12, 13, 17]);
    expect(s.tiles).toHaveLength(25);
    expect(s.tiles.every((t) => t.owner === null && t.dots === 0)).toBe(true);
    expect(s.toMove).toBe("player");
    expect(s.moves).toBe(0);
    expect(s.winner).toBeNull();
  });

  it("offers every open tile on a fresh game", () => {
    const s = newGame(board(["..*..", ".....", ".....", ".....", "....*"]));
    const expected = Array.from({ length: 25 }, (_, i) => i).filter(
      (i) => i !== 2 && i !== 24,
    );
    expect(legalMoves(s)).toEqual(expected);
    expect(legalMoves(s, "germ")).toEqual(expected);
  });

  it("never offers a blocked or enemy tile", () => {
    const s = stateFrom(["1a*..", ".....", ".....", ".....", "....."]);
    const p = legalMoves(s);
    expect(p).toContain(0);
    expect(p).not.toContain(1);
    expect(p).not.toContain(2);
    const g = legalMoves(s, "germ");
    expect(g).toContain(1);
    expect(g).not.toContain(0);
    expect(g).not.toContain(2);
    expect(legalMoves(stateFrom(EMPTY, "germ"))).toHaveLength(25);
  });

  it("rejects bad moves with clear messages", () => {
    const s = stateFrom(["1a*..", ".....", ".....", ".....", "....."]);
    expect(() => playMove(s, 2)).toThrow("that tile is blocked");
    expect(() => playMove(s, 1)).toThrow("that tile is not yours");
    expect(() => playMove(s, -1)).toThrow("no such tile");
    expect(() => playMove(s, 25)).toThrow("no such tile");
    expect(() => playMove(s, 1.5)).toThrow("no such tile");
    const won = playMove(
      stateFrom(["11111", "11111", "11111", "11111", "1111."]),
      24,
    ).state;
    expect(() => playMove(won, 0)).toThrow("the game is over");
    expect(legalMoves(won)).toEqual([]);
    expect(legalMoves(won, "germ")).toEqual([]);
  });
});

describe("skin rules: placing and spreading", () => {
  it("a quiet placement adds a dot, claims the tile and passes the turn", () => {
    const s = stateFrom(EMPTY);
    const step = playMove(s, 6);
    expect(step.placed).toBe(6);
    expect(step.waves).toEqual([]);
    expect(step.tilesAfterPlace).toEqual(step.state.tiles);
    expect(step.state.tiles[6]).toEqual({ owner: "player", dots: 1 });
    expect(step.state.toMove).toBe("germ");
    expect(step.state.moves).toBe(1);
    expect(step.state.winner).toBeNull();
  });

  it("a full corner spreads one dot to each neighbor and keeps one", () => {
    const s = stateFrom(["2....", ".....", ".....", ".....", "....."]);
    const step = playMove(s, 0);
    expect(step.waves).toHaveLength(1);
    const w = step.waves[0];
    expect(w.exploded).toEqual([0]);
    expect(w.received).toEqual([1, 5]);
    expect(draw(step.tilesAfterPlace, s.blocked)).toEqual([
      "3....",
      ".....",
      ".....",
      ".....",
      ".....",
    ]);
    const after = ["11...", "1....", ".....", ".....", "....."];
    expect(draw(w.tiles, s.blocked)).toEqual(after);
    expect(drawState(step.state)).toEqual(after);
    expect(step.state.toMove).toBe("germ");
    expect(step.state.moves).toBe(3);
  });

  it("a spread into a germ tile turns the whole tile, dots included", () => {
    const s = stateFrom(["2b...", ".....", ".....", ".....", "....."]);
    const step = playMove(s, 0);
    expect(drawState(step.state)).toEqual([
      "13...",
      "1....",
      ".....",
      ".....",
      ".....",
    ]);
  });

  it("germ spreads convert player tiles the same way", () => {
    const s = stateFrom(["b2...", ".....", ".....", ".....", "....."], "germ");
    const step = playMove(s, 0);
    expect(drawState(step.state)).toEqual([
      "ac...",
      "a....",
      ".....",
      ".....",
      ".....",
    ]);
    expect(step.waves[0].exploded).toEqual([0]);
    expect(step.state.toMove).toBe("player");
  });

  it("a capacity-1 tile at 1 dot taking a second sends one to its neighbor", () => {
    const s = stateFrom([".....", "..*..", ".*1*.", ".....", "....."]);
    const step = playMove(s, 12);
    expect(step.waves).toHaveLength(1);
    expect(step.waves[0].exploded).toEqual([12]);
    expect(step.waves[0].received).toEqual([17]);
    expect(drawState(step.state)).toEqual([
      ".....",
      "..*..",
      ".*1*.",
      "..1..",
      ".....",
    ]);
  });

  it("one move can set off a chain of waves", () => {
    const s = stateFrom(["23...", ".....", ".....", ".....", "....."]);
    const step = playMove(s, 0);
    expect(step.waves).toHaveLength(2);
    expect(step.waves[0].exploded).toEqual([0]);
    expect(step.waves[0].received).toEqual([1, 5]);
    expect(draw(step.waves[0].tiles, s.blocked)).toEqual([
      "14...",
      "1....",
      ".....",
      ".....",
      ".....",
    ]);
    expect(step.waves[1].exploded).toEqual([1]);
    expect(step.waves[1].received).toEqual([0, 2, 6]);
    expect(drawState(step.state)).toEqual([
      "211..",
      "11...",
      ".....",
      ".....",
      ".....",
    ]);
    expect(totalDots(step.state)).toBe(step.state.moves);
  });

  it("a wave uses a snapshot: a tile can explode and receive in the same wave", () => {
    // Tile 0 starts over capacity (only a drawing can do that), so the
    // placement on 5 leaves two adjacent exploders in the first wave.
    const s = stateFrom(["3....", "3....", ".....", ".....", "....."]);
    const step = playMove(s, 5);
    expect(step.waves).toHaveLength(1);
    expect(step.waves[0].exploded).toEqual([0, 5]);
    expect(step.waves[0].received).toEqual([0, 1, 5, 6, 10]);
    expect(drawState(step.state)).toEqual([
      "21...",
      "21...",
      "1....",
      ".....",
      ".....",
    ]);
  });

  it("never mutates the input state", () => {
    const s = stateFrom(["23...", "b....", ".....", ".....", "....."]);
    const before = JSON.stringify(s);
    playMove(s, 0);
    expect(JSON.stringify(s)).toBe(before);
  });

  it("throws instead of spreading forever when a chain never settles", () => {
    // A walled-off pair of capacity-1 tiles holding more dots than they can, beside a germ the
    // spread can never reach: real play never draws this, so only a rules bug could.
    const s = stateFrom(["a.*21", "...**", ".....", ".....", "....."]);
    expect(() => playMove(s, 4)).toThrow(
      `spreading ran past ${MAX_WAVES} waves`,
    );
  });
});

describe("skin rules: winning", () => {
  it("placing the last needed dot wins with no waves and keeps the turn", () => {
    const s = stateFrom(["11111", "11111", "11111", "11111", "1111."]);
    const step = playMove(s, 24);
    expect(step.waves).toEqual([]);
    expect(step.state.winner).toBe("player");
    expect(step.state.toMove).toBe("player");
    expect(step.state.moves).toBe(s.moves + 1);
  });

  it("a win mid-chain stops spreading with a tile still over capacity", () => {
    const s = stateFrom(["23111", "a1111", "11111", "11111", "11111"]);
    const step = playMove(s, 0);
    expect(step.waves).toHaveLength(1);
    expect(step.state.winner).toBe("player");
    expect(step.state.toMove).toBe("player");
    expect(step.state.moves).toBe(s.moves + 1);
    expect(drawState(step.state)).toEqual([
      "14111",
      "21111",
      "11111",
      "11111",
      "11111",
    ]);
    expect(step.state.tiles[1].dots).toBeGreaterThan(capacityOf(step.state, 1));
    expect(totalDots(step.state)).toBe(step.state.moves);
  });

  it("the germ can win too", () => {
    const s = stateFrom(["aaaaa", "aaaaa", "aaaaa", "aaaaa", "aaaa."], "germ");
    const step = playMove(s, 24);
    expect(step.state.winner).toBe("germ");
    expect(step.state.toMove).toBe("germ");
  });
});

describe("skin rules: whole games", () => {
  it("conserves dots: total dots equals moves after every move", () => {
    for (const b of SKIN_BOARDS) {
      let state = newGame(b);
      let rng = rngFromSeed(42);
      while (state.winner === null) {
        const pick = chooseRandom(state, rng);
        rng = pick.rng;
        const step = playMove(state, pick.tile);
        for (const w of step.waves) {
          expect(w.tiles.reduce((n, t) => n + t.dots, 0)).toBe(
            step.state.moves,
          );
        }
        state = step.state;
        expect(totalDots(state)).toBe(state.moves);
      }
    }
  });

  it("every seeded random game ends with a winner in bounded moves", () => {
    // About 1.3 million tile checks run here. A vitest `expect` per check took 2.3s locally and
    // over 30s on a CI runner, so each check is a plain comparison that records what broke, and
    // one `expect` per board asserts that nothing did.
    for (const b of SKIN_BOARDS) {
      const problems: string[] = [];
      const fresh = newGame(b);
      const open = legalMoves(fresh);
      const sumCap = open.reduce((n, i) => n + capacityOf(fresh, i), 0);
      for (let seed = 1; seed <= 200; seed++) {
        const at = (move: number, what: string) =>
          problems.push(`${b.id} seed ${seed} move ${move}: ${what}`);
        let state = fresh;
        let rng = rngFromSeed(seed);
        while (state.winner === null) {
          const move = state.moves + 1;
          if (legalMoves(state).length === 0) at(move, "no legal move");
          const mover = state.toMove;
          const pick = chooseRandom(state, rng);
          rng = pick.rng;
          const step = playMove(state, pick.tile);
          // Each exploder must be the mover's on the board the wave started from.
          step.waves.forEach((w, k) => {
            const before = k === 0 ? state.tiles : step.waves[k - 1].tiles;
            for (const i of w.exploded) {
              if (k === 0 && i === step.placed) continue;
              if (before[i].owner !== mover) {
                at(move, `tile ${i} exploded but was not the mover's`);
              }
            }
            for (const i of w.exploded) {
              if (w.tiles[i].owner !== mover) {
                at(move, `tile ${i} is not the mover's after exploding`);
              }
            }
          });
          for (const i of state.blocked) {
            const t = step.state.tiles[i];
            if (t.owner !== null || t.dots !== 0) {
              at(move, `blocked tile ${i} changed`);
            }
          }
          state = step.state;
          if (state.winner === null) {
            // After a non-winning move the board has settled: no tile is over capacity.
            for (let i = 0; i < state.tiles.length; i++) {
              if (state.blocked.includes(i)) continue;
              if (state.tiles[i].dots > capacityOf(state, i)) {
                at(move, `tile ${i} is over capacity after the move`);
              }
            }
          }
          if (state.moves > sumCap + 1) at(move, "too many moves");
        }
        const everyTileWon = state.tiles.every(
          (t, i) =>
            b.rows[Math.floor(i / 5)][i % 5] === "*" ||
            t.owner === state.winner,
        );
        if (!everyTileWon)
          at(state.moves, "the winner does not own every open tile");
      }
      expect(problems).toEqual([]);
    }
  });
});
