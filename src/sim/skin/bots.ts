import { rngFromSeed, rngInt, type RngState } from "../rng";
import type { SkinBoard } from "./boards";
import {
  capacityOf,
  legalMoves,
  neighborsOf,
  newGame,
  playMove,
  type SkinSide,
  type SkinState,
} from "./rules";

export const SKIN_TIERS = ["random", "claim", "press", "ullage"] as const;
export type SkinTier = (typeof SKIN_TIERS)[number];

const MOVE_LIMIT = 500;

type Pick = { tile: number; rng: RngState };

function isFull(state: SkinState, tile: number): boolean {
  return state.tiles[tile].dots === capacityOf(state, tile);
}

function ullageOf(state: SkinState, tile: number): number {
  return capacityOf(state, tile) - state.tiles[tile].dots;
}

function foeNeighbors(
  state: SkinState,
  tile: number,
  side: SkinSide,
): number[] {
  return neighborsOf(state, tile).filter((n) => {
    const owner = state.tiles[n].owner;
    return owner !== null && owner !== side;
  });
}

function randomAmong(tiles: readonly number[], rng: RngState): Pick {
  const r = rngInt(rng, tiles.length);
  return { tile: tiles[r.value], rng: r.rng };
}

/** First match in row-major order, or null. */
function firstOf(tiles: readonly number[]): number | null {
  return tiles.length > 0 ? tiles[0] : null;
}

function claimStep(
  state: SkinState,
  side: SkinSide,
  mine: readonly number[],
  rng: RngState,
): Pick {
  const full = firstOf(mine.filter((t) => isFull(state, t)));
  if (full !== null) return { tile: full, rng };
  return claimEmpty(state, side, rng);
}

/** Claim's (2) and (3): a small empty tile, else any legal tile. */
function claimEmpty(state: SkinState, side: SkinSide, rng: RngState): Pick {
  const legal = legalMoves(state, side);
  const small = legal.filter(
    (t) => state.tiles[t].owner === null && capacityOf(state, t) <= 3,
  );
  const corners = small.filter((t) => capacityOf(state, t) === 2);
  if (corners.length > 0) return randomAmong(corners, rng);
  if (small.length > 0) return randomAmong(small, rng);
  return randomAmong(legal, rng);
}

/** Press's (1) and (2): a full tile of mine beside a full foe, then beside any foe. */
function pressTile(
  state: SkinState,
  side: SkinSide,
  mine: readonly number[],
): number | null {
  const fullMine = mine.filter((t) => isFull(state, t));
  const besideFullFoe = fullMine.filter((t) =>
    foeNeighbors(state, t, side).some((n) => isFull(state, n)),
  );
  return (
    firstOf(besideFullFoe) ??
    firstOf(fullMine.filter((t) => foeNeighbors(state, t, side).length > 0))
  );
}

/** A tile of mine with a foe neighbor, no more ullage than any foe neighbor. */
function advantageTile(
  state: SkinState,
  side: SkinSide,
  mine: readonly number[],
): number | null {
  return firstOf(
    mine.filter((t) => {
      const foes = foeNeighbors(state, t, side);
      const own = ullageOf(state, t);
      return foes.length > 0 && foes.every((n) => own <= ullageOf(state, n));
    }),
  );
}

export function chooseMove(
  state: SkinState,
  tier: SkinTier,
  rng: RngState,
): Pick {
  const side = state.toMove;
  const legal = legalMoves(state, side);
  if (legal.length === 0) throw new Error("no legal move");
  if (tier === "random") return randomAmong(legal, rng);

  const mine = legal.filter((t) => state.tiles[t].owner === side);
  if (tier === "claim") return claimStep(state, side, mine, rng);

  const press = pressTile(state, side, mine);
  if (press !== null) return { tile: press, rng };
  const full = firstOf(mine.filter((t) => isFull(state, t)));
  if (full !== null) return { tile: full, rng };
  if (tier === "ullage") {
    const adv = advantageTile(state, side, mine);
    if (adv !== null) return { tile: adv, rng };
  }
  return claimEmpty(state, side, rng);
}

export function playGame(
  board: SkinBoard,
  player: SkinTier,
  germ: SkinTier,
  seed: number,
): { winner: SkinSide; moves: number } {
  let state = newGame(board);
  let rng = rngFromSeed(seed);
  while (state.winner === null) {
    if (state.moves >= MOVE_LIMIT) {
      throw new Error(`game passed ${MOVE_LIMIT} moves`);
    }
    const pick = chooseMove(
      state,
      state.toMove === "player" ? player : germ,
      rng,
    );
    rng = pick.rng;
    state = playMove(state, pick.tile).state;
  }
  return { winner: state.winner, moves: state.moves };
}
