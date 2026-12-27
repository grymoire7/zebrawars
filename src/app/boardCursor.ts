import { inBounds } from "../sim/board";
import type { Board, Coord, SwarmId } from "../sim/types";

// The board cursor (GLOSSARY): the one tile a keyboard player is on. The battle screen draws it and
// sends its tile through the same hover and tap calls as a pointer's.

export interface BoardCursor {
  readonly at: Coord;
  /** It is the pointer on the board now; false once the mouse or a finger takes over. */
  readonly shown: boolean;
}

const STEP = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
} as const satisfies Record<string, Coord>;

export type ArrowKey = keyof typeof STEP;

export const isArrow = (key: string): key is ArrowKey =>
  Object.hasOwn(STEP, key);

/** An arrow key: one tile that way, stopping at the edges. A hidden cursor only comes back. */
export function arrowCursor(
  cursor: BoardCursor,
  key: ArrowKey,
  board: Pick<Board, "width" | "height">,
): BoardCursor {
  if (!cursor.shown) return { ...cursor, shown: true };
  const to = { x: cursor.at.x + STEP[key].x, y: cursor.at.y + STEP[key].y };
  return inBounds(board, to) ? { ...cursor, at: to } : cursor;
}

/** The highest row's leftmost tile, or null with none. */
export const firstInReadingOrder = (tiles: readonly Coord[]): Coord | null =>
  [...tiles].sort((a, b) => a.y - b.y || a.x - b.x)[0] ?? null;

/** Where the cursor is as a fight opens: the first vessel, or Swarm 1 without placement. */
export const openingTile = (
  swarms: readonly { readonly id: SwarmId; readonly at: Coord }[],
  vessels: readonly Coord[],
): Coord =>
  vessels[0] ??
  swarms.find((s) => s.id === "s1")?.at ??
  swarms[0]?.at ?? { x: 0, y: 0 };
