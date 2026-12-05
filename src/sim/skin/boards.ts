import { rngFromSeed, rngInt } from "../rng";

export const SKIN_SIZE = 5;

/** Five strings of five characters: `*` blocked, `.` open. `name` is internal and never shown. */
export interface SkinBoard {
  readonly id: string;
  readonly name: string;
  readonly rows: readonly string[];
}

export const SKIN_BOARDS: readonly SkinBoard[] = [
  {
    id: "plus",
    name: "Plus",
    rows: [".....", "..*..", ".***.", "..*..", "....."],
  },
  {
    id: "corners",
    name: "Four corners",
    rows: ["*...*", ".....", "..*..", ".....", "*...*"],
  },
  {
    id: "columns",
    name: "Column pairs",
    rows: ["..*..", "..*..", "*...*", "..*..", "..*.."],
  },
  {
    id: "scatter",
    name: "Scatter",
    rows: [".**..", "....*", "*...*", "*....", "..**."],
  },
  {
    id: "edge-notches",
    name: "Edge notches",
    rows: ["..*..", ".....", "*...*", ".....", "..*.."],
  },
  {
    id: "inner-corners",
    name: "Inner corners",
    rows: [".....", ".*.*.", ".....", ".*.*.", "....."],
  },
  {
    id: "slant-left",
    name: "Slant left",
    rows: [".*...", "....*", ".....", "*....", "...*."],
  },
  {
    id: "slant-right",
    name: "Slant right",
    rows: ["...*.", "*....", ".....", "....*", ".*..."],
  },
  {
    id: "wonky-one",
    name: "Wonky one",
    rows: ["...*.", ".*...", ".....", "...*.", ".*..."],
  },
  {
    id: "wonky-two",
    name: "Wonky two",
    rows: [".....", "*..*.", ".....", ".*..*", "....."],
  },
  {
    id: "wonky-three",
    name: "Wonky three",
    rows: [".*...", "...*.", ".....", ".*...", "...*."],
  },
  {
    id: "wonky-four",
    name: "Wonky four",
    rows: [".....", ".*..*", ".....", "*..*.", "....."],
  },
];

/** Blocked tile indexes (row * 5 + col), ascending. */
export function blockedOf(board: SkinBoard): number[] {
  const out: number[] = [];
  board.rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === "*") out.push(r * SKIN_SIZE + c);
    }
  });
  return out;
}

/** True when the open tiles form one orthogonally connected region (false if none are open). */
export function isConnected(board: SkinBoard): boolean {
  const blocked = new Set(blockedOf(board));
  const open: number[] = [];
  for (let i = 0; i < SKIN_SIZE * SKIN_SIZE; i++) {
    if (!blocked.has(i)) open.push(i);
  }
  if (open.length === 0) return false;
  const seen = new Set<number>([open[0]]);
  const stack = [open[0]];
  while (stack.length > 0) {
    const i = stack.pop() as number;
    const r = Math.floor(i / SKIN_SIZE);
    const c = i % SKIN_SIZE;
    const next: number[] = [];
    if (r > 0) next.push(i - SKIN_SIZE);
    if (r < SKIN_SIZE - 1) next.push(i + SKIN_SIZE);
    if (c > 0) next.push(i - 1);
    if (c < SKIN_SIZE - 1) next.push(i + 1);
    for (const n of next) {
      if (!blocked.has(n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === open.length;
}

export function boardById(id: string): SkinBoard {
  const board = SKIN_BOARDS.find((b) => b.id === id);
  if (!board) throw new Error(`unknown skin board ${id}`);
  return board;
}

/** Seeded pick from the boards not in `avoid`; from all boards if that leaves none. */
export function pickBoard(
  seed: number,
  avoid: readonly string[] = [],
): SkinBoard {
  const allowed = SKIN_BOARDS.filter((b) => !avoid.includes(b.id));
  const pool = allowed.length > 0 ? allowed : SKIN_BOARDS;
  return pool[rngInt(rngFromSeed(seed), pool.length).value];
}
