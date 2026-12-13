import { SKIN_SIZE, blockedOf, type SkinBoard } from "./boards";

export type SkinSide = "player" | "germ";

export interface SkinTile {
  readonly owner: SkinSide | null;
  readonly dots: number;
}

export interface SkinState {
  readonly boardId: string;
  readonly blocked: readonly number[];
  readonly tiles: readonly SkinTile[];
  readonly toMove: SkinSide;
  readonly moves: number;
  readonly winner: SkinSide | null;
}

export interface SkinWave {
  readonly exploded: readonly number[];
  readonly received: readonly number[];
  readonly tiles: readonly SkinTile[];
}

export interface SkinStep {
  readonly state: SkinState;
  readonly placed: number;
  /** The board with the placed dot, before any spreading. */
  readonly tilesAfterPlace: readonly SkinTile[];
  readonly waves: readonly SkinWave[];
}

const TILE_COUNT = SKIN_SIZE * SKIN_SIZE;
/** A chain longer than this means a rules bug; throwing keeps a failing test from hanging. */
export const MAX_WAVES = 1000;

export function newGame(board: SkinBoard): SkinState {
  const tiles: SkinTile[] = [];
  for (let i = 0; i < TILE_COUNT; i++) tiles.push({ owner: null, dots: 0 });
  return {
    boardId: board.id,
    blocked: blockedOf(board),
    tiles,
    toMove: "player",
    moves: 0,
    winner: null,
  };
}

function assertTile(tile: number): void {
  if (!Number.isInteger(tile) || tile < 0 || tile >= TILE_COUNT) {
    throw new Error("no such tile");
  }
}

/** Unblocked orthogonal neighbors, ascending. Throws for a tile off the board. */
export function neighborsOf(state: SkinState, tile: number): number[] {
  assertTile(tile);
  const r = Math.floor(tile / SKIN_SIZE);
  const c = tile % SKIN_SIZE;
  const out: number[] = [];
  if (r > 0) out.push(tile - SKIN_SIZE);
  if (c > 0) out.push(tile - 1);
  if (c < SKIN_SIZE - 1) out.push(tile + 1);
  if (r < SKIN_SIZE - 1) out.push(tile + SKIN_SIZE);
  return out.filter((n) => !state.blocked.includes(n));
}

export function capacityOf(state: SkinState, tile: number): number {
  return neighborsOf(state, tile).length;
}

/** Tiles `side` may place on: open and empty or its own. None once there is a winner. */
export function legalMoves(
  state: SkinState,
  side: SkinSide = state.toMove,
): number[] {
  if (state.winner !== null) return [];
  const out: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    if (state.blocked.includes(i)) continue;
    const owner = state.tiles[i].owner;
    if (owner === null || owner === side) out.push(i);
  }
  return out;
}

function ownsEveryOpenTile(
  state: SkinState,
  tiles: readonly SkinTile[],
  side: SkinSide,
): boolean {
  for (let i = 0; i < TILE_COUNT; i++) {
    if (!state.blocked.includes(i) && tiles[i].owner !== side) return false;
  }
  return true;
}

/**
 * Places one dot for `state.toMove`, then spreads in waves. Each wave snapshots the board, takes
 * every tile over capacity (row-major), removes `capacity` dots from each and gives one to each
 * neighbor, converting it to the mover. Spreading stops as soon as the mover owns every open tile.
 */
export function playMove(state: SkinState, tile: number): SkinStep {
  if (state.winner !== null) throw new Error("the game is over");
  assertTile(tile);
  if (state.blocked.includes(tile)) throw new Error("that tile is blocked");
  const mover = state.toMove;
  const current = state.tiles[tile];
  if (current.owner !== null && current.owner !== mover) {
    throw new Error("that tile is not yours");
  }

  const tilesAfterPlace: SkinTile[] = state.tiles.slice();
  tilesAfterPlace[tile] = { owner: mover, dots: current.dots + 1 };
  let tiles: readonly SkinTile[] = tilesAfterPlace;
  const waves: SkinWave[] = [];
  let won = ownsEveryOpenTile(state, tiles, mover);

  while (!won) {
    const exploded: number[] = [];
    for (let i = 0; i < TILE_COUNT; i++) {
      if (!state.blocked.includes(i) && tiles[i].dots > capacityOf(state, i)) {
        exploded.push(i);
      }
    }
    if (exploded.length === 0) break;
    if (waves.length >= MAX_WAVES) {
      throw new Error(`spreading ran past ${MAX_WAVES} waves`);
    }
    const dots = tiles.map((t) => t.dots);
    const got = new Set<number>();
    for (const i of exploded) {
      const ns = neighborsOf(state, i);
      dots[i] -= ns.length;
      for (const n of ns) {
        dots[n] += 1;
        got.add(n);
      }
    }
    const next: SkinTile[] = tiles.map((t, i) =>
      got.has(i) || dots[i] !== t.dots ? { owner: mover, dots: dots[i] } : t,
    );
    tiles = next;
    waves.push({
      exploded,
      received: [...got].sort((a, b) => a - b),
      tiles: next,
    });
    won = ownsEveryOpenTile(state, tiles, mover);
  }

  return {
    state: {
      boardId: state.boardId,
      blocked: state.blocked,
      tiles,
      toMove: won ? mover : mover === "player" ? "germ" : "player",
      moves: state.moves + 1,
      winner: won ? mover : null,
    },
    placed: tile,
    tilesAfterPlace,
    waves,
  };
}
