import { rngFromSeed, rngInt, type RngState } from "../rng";
import type { SkinBoard } from "./boards";
import { lookaheadMove } from "./lookahead";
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
/** Who can play the player's side, in the survey or a campaign week: a tier, or the lookahead player (#85). */
export type SkinPlayer = SkinTier | "lookahead";

const MOVE_LIMIT = 500;
/** Mixed into a week's seed for the player bot's own stream, apart from the germ's. */
const PLAYER_STREAM = 0x9e3779b9;

type BotPick = { tile: number; rng: RngState };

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

function randomAmong(tiles: readonly number[], rng: RngState): BotPick {
  const r = rngInt(rng, tiles.length);
  return { tile: tiles[r.value], rng: r.rng };
}

/**
 * A random tile among the matches, or null. Ties are broken at random, never by position, so a
 * rotated or reflected board plays the same as the original.
 */
function anyOf(tiles: readonly number[], rng: RngState): BotPick | null {
  return tiles.length > 0 ? randomAmong(tiles, rng) : null;
}

/** Claim's (1): a full tile of mine. */
function fullTile(
  state: SkinState,
  mine: readonly number[],
  rng: RngState,
): BotPick | null {
  return anyOf(
    mine.filter((t) => isFull(state, t)),
    rng,
  );
}

/** Claim's (2) and (3): a small empty tile, else any legal tile. */
function claimEmpty(state: SkinState, side: SkinSide, rng: RngState): BotPick {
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
  rng: RngState,
): BotPick | null {
  const fullMine = mine.filter((t) => isFull(state, t));
  const besideFullFoe = fullMine.filter((t) =>
    foeNeighbors(state, t, side).some((n) => isFull(state, n)),
  );
  return (
    anyOf(besideFullFoe, rng) ??
    anyOf(
      fullMine.filter((t) => foeNeighbors(state, t, side).length > 0),
      rng,
    )
  );
}

/** A tile of mine with a foe neighbor, no more ullage than any foe neighbor. */
function advantageTile(
  state: SkinState,
  side: SkinSide,
  mine: readonly number[],
  rng: RngState,
): BotPick | null {
  return anyOf(
    mine.filter((t) => {
      const foes = foeNeighbors(state, t, side);
      const own = ullageOf(state, t);
      return foes.length > 0 && foes.every((n) => own <= ullageOf(state, n));
    }),
    rng,
  );
}

export function chooseMove(
  state: SkinState,
  tier: SkinTier,
  rng: RngState,
): BotPick {
  const side = state.toMove;
  const legal = legalMoves(state, side);
  if (legal.length === 0) throw new Error("no legal move");
  if (tier === "random") return randomAmong(legal, rng);

  const mine = legal.filter((t) => state.tiles[t].owner === side);
  if (tier === "claim") {
    return fullTile(state, mine, rng) ?? claimEmpty(state, side, rng);
  }

  return (
    pressTile(state, side, mine, rng) ??
    fullTile(state, mine, rng) ??
    (tier === "ullage" ? advantageTile(state, side, mine, rng) : null) ??
    claimEmpty(state, side, rng)
  );
}

/** Plays a game out from the empty board, each move picked by `next`; throws past MOVE_LIMIT. */
function playOut(
  board: SkinBoard,
  next: (state: SkinState) => number,
): { winner: SkinSide; moves: number; playerMoves: number } {
  let state = newGame(board);
  let playerMoves = 0;
  while (state.winner === null) {
    if (state.moves >= MOVE_LIMIT) {
      throw new Error(`game passed ${MOVE_LIMIT} moves`);
    }
    if (state.toMove === "player") playerMoves++;
    state = playMove(state, next(state)).state;
  }
  return { winner: state.winner, moves: state.moves, playerMoves };
}

/**
 * Both sides draw from one seeded stream (the skin balance survey). The lookahead player draws
 * nothing from it.
 */
export function playGame(
  board: SkinBoard,
  player: SkinPlayer,
  germ: SkinTier,
  seed: number,
): { winner: SkinSide; moves: number } {
  let rng = rngFromSeed(seed);
  const { winner, moves } = playOut(board, (state) => {
    const who = state.toMove === "player" ? player : germ;
    if (who === "lookahead") return lookaheadMove(state);
    const pick = chooseMove(state, who, rng);
    rng = pick.rng;
    return pick.tile;
  });
  return { winner, moves };
}

/**
 * A campaign skin week as the skin screen plays it: the germ draws from `seed` alone, so its
 * choices see the same dice a real player's germ does; a tier player draws from its own stream,
 * the lookahead player from none. `playerMoves` is what the screen counts and resolveSkin records.
 */
export function playWeekGame(
  board: SkinBoard,
  player: SkinPlayer,
  germ: SkinTier,
  seed: number,
): { winner: SkinSide; playerMoves: number } {
  let germRng = rngFromSeed(seed);
  let playerRng = rngFromSeed((seed ^ PLAYER_STREAM) >>> 0);
  const { winner, playerMoves } = playOut(board, (state) => {
    if (state.toMove === "germ") {
      const pick = chooseMove(state, germ, germRng);
      germRng = pick.rng;
      return pick.tile;
    }
    if (player === "lookahead") return lookaheadMove(state);
    const pick = chooseMove(state, player, playerRng);
    playerRng = pick.rng;
    return pick.tile;
  });
  return { winner, playerMoves };
}
