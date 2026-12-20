import { describe, expect, it } from "vitest";
import { playGame, type SkinPlayer, type SkinTier } from "./bots";
import { SKIN_BOARDS, type SkinBoard } from "./boards";

// The skin skirmish balance survey (plan skin-skirmish-1, Task 4; spec section 4). For every board
// and every germ tier, a random player and an ullage player each play GAMES seeded games, player
// first, plus an empty-board baseline. The ullage-vs-ullage cell doubles as the first-mover check. See the table with `npx vitest run src/sim/skin/skin.balance.test.ts --silent=false`.
// The lookahead player (#85) plays LOOKAHEAD_GAMES per cell, a report-only column: it searches two
// moves ahead and is far slower than the tiers.

const GAMES = 500;
const LOOKAHEAD_GAMES = 50;

/** A baseline for the table only: no blocked tiles, never offered to players, left out of the pools. */
const EMPTY: SkinBoard = {
  id: "empty",
  name: "Empty",
  rows: [".....", ".....", ".....", ".....", "....."],
};
const SURVEYED = [...SKIN_BOARDS, EMPTY];
const GERMS = [
  "claim",
  "press",
  "ullage",
] as const satisfies readonly SkinTier[];
const PLAYERS = [
  "random",
  "ullage",
  "lookahead",
] as const satisfies readonly SkinPlayer[];

interface Cell {
  wins: number;
  games: number;
  moves: number[];
  /** Games that hit the move limit (playGame throws) or ended without a winner. */
  unfinished: number;
}

const newCell = (): Cell => ({ wins: 0, games: 0, moves: [], unfinished: 0 });

function play(
  board: SkinBoard,
  player: SkinPlayer,
  germ: SkinTier,
  cell: Cell,
  cellIndex: number,
): void {
  const games = player === "lookahead" ? LOOKAHEAD_GAMES : GAMES;
  for (let seed = 1; seed <= games; seed++) {
    cell.games++;
    try {
      // Offset the seed per cell so cells are independent samples.
      const r = playGame(board, player, germ, seed + 1000 * cellIndex);
      cell.moves.push(r.moves);
      if (r.winner === "player") cell.wins++;
    } catch {
      cell.unfinished++;
    }
  }
}

const key = (board: string, player: string, germ: string) =>
  `${board}|${player}|${germ}`;
const cells = new Map<string, Cell>();
const pooled = new Map<string, Cell>();

// The tiers' cells keep the indexes they had before the lookahead column, so its cells take their
// own range and adding it leaves the asserted numbers alone.
let cellIndex = 0;
let lookaheadIndex = 100;
for (const board of SURVEYED) {
  for (const player of PLAYERS) {
    for (const germ of GERMS) {
      const cell = newCell();
      const index = player === "lookahead" ? lookaheadIndex++ : cellIndex++;
      play(board, player, germ, cell, index);
      cells.set(key(board.id, player, germ), cell);
      if (board === EMPTY) continue;
      const p = pooled.get(key("", player, germ)) ?? newCell();
      p.wins += cell.wins;
      p.games += cell.games;
      p.unfinished += cell.unfinished;
      p.moves.push(...cell.moves);
      pooled.set(key("", player, germ), p);
    }
  }
}

const rate = (c: Cell) => c.wins / c.games;
const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(5);
function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}
const maxOf = (xs: number[]) => xs.reduce((a, b) => Math.max(a, b), 0);

describe("the skin skirmish balance", () => {
  it("prints the table", () => {
    const lines: string[] = [
      `${GAMES} seeded games per cell (lookahead ${LOOKAHEAD_GAMES}, report only), player first. win% = the player's win rate.`,
      "board          germ    random win%  ullage win%  lookahead win%  moves median p90 max (ullage player's games)",
    ];
    const row = (label: string, germ: string, get: (p: string) => Cell) => {
      const r = get("random");
      const u = get("ullage");
      const l = get("lookahead");
      const moves = u.moves;
      lines.push(
        `${label.padEnd(15)}${germ.padEnd(8)}${pct(rate(r)).padStart(11)}${pct(rate(u)).padStart(13)}${pct(rate(l)).padStart(16)}` +
          `${String(quantile(moves, 0.5)).padStart(15)}${String(quantile(moves, 0.9)).padStart(4)}${String(maxOf(moves)).padStart(4)}`,
      );
    };
    for (const board of SURVEYED)
      for (const germ of GERMS)
        row(board.id, germ, (p) => cells.get(key(board.id, p, germ))!);
    for (const germ of GERMS)
      row("POOLED", germ, (p) => pooled.get(key("", p, germ))!);
    lines.push(
      "first mover win% when ullage plays both sides (flag, not asserted):",
    );
    for (const board of SURVEYED)
      lines.push(
        `  ${board.id.padEnd(10)}${pct(rate(cells.get(key(board.id, "ullage", "ullage"))!))}`,
      );
    (
      globalThis as unknown as { console: { log(s: string): void } }
    ).console.log(lines.join("\n"));
  });

  // The limit is 52%, not 50%: a 5x5 board has few symmetric blocked-cell layouts, and the open
  // ones (scatter, inner-corners) favor a random mover. Accepted in #34.
  it("beats a random-move player: it wins under 52% against claim, press and ullage", () => {
    for (const germ of GERMS)
      expect(rate(pooled.get(key("", "random", germ))!), germ).toBeLessThan(
        0.52,
      );
  });

  it("rewards play: the ullage player wins over 50% against claim", () => {
    expect(rate(pooled.get(key("", "ullage", "claim"))!)).toBeGreaterThan(0.5);
  });

  it("ends every game with a winner within 500 moves", () => {
    const all = [...cells.values()];
    expect(all.reduce((n, c) => n + c.unfinished, 0)).toBe(0);
    expect(maxOf(all.flatMap((c) => c.moves))).toBeLessThanOrEqual(500);
  });
});
