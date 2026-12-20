import {
  capacityOf,
  legalMoves,
  neighborsOf,
  playMove,
  type SkinSide,
  type SkinState,
} from "./rules";

// The skin lookahead player: a two-ply search, so the skin balance survey can measure what a
// thoughtful player can do against each germ (#85). It tries each of its moves against every germ
// reply and keeps the move whose worst reply leaves the best board. It plays from the board alone:
// no random stream and no knowledge of the germ's tier, so nothing hidden steers it. Ties keep the
// first tile in board order.

const WIN = 1_000_000;

const other = (side: SkinSide): SkinSide =>
  side === "player" ? "germ" : "player";

const isFull = (state: SkinState, tile: number) =>
  state.tiles[tile].dots === capacityOf(state, tile);

/**
 * How good the board looks for `me`; higher is better. Each tile is worth a point, more for a small
 * tile (harder to take, quicker to fill) and for a full one (ready to spread), unless a full foe
 * beside it can take it first, which costs more the smaller the tile. The foe's tiles count against.
 * The weights are the usual chain-reaction heuristic, set by hand and not tuned: the player already
 * wins almost every game with them. 4 is the largest capacity.
 */
function score(state: SkinState, me: SkinSide): number {
  if (state.winner !== null) return state.winner === me ? WIN : -WIN;
  let v = 0;
  state.tiles.forEach((t, i) => {
    if (t.owner === null) return;
    const foe = other(t.owner);
    const cap = capacityOf(state, i);
    const threatened = neighborsOf(state, i).some(
      (n) => state.tiles[n].owner === foe && isFull(state, n),
    );
    let worth = 1;
    if (threatened) worth -= 5 - cap;
    else worth += 4 - cap + (isFull(state, i) ? 2 : 0);
    v += t.owner === me ? worth : -worth;
  });
  return v;
}

/** The score for `me` after the foe's best reply (the foe is to move in `state`). */
function worstReplyScore(state: SkinState, me: SkinSide): number {
  let worst = Infinity;
  for (const g of legalMoves(state, other(me))) {
    const v = score(playMove(state, g).state, me);
    if (v < worst) worst = v;
    if (worst === -WIN) break;
  }
  return worst;
}

/** The tile the lookahead player places on for the side to move. Throws when there is no legal move. */
export function lookaheadMove(state: SkinState): number {
  const me = state.toMove;
  const legal = legalMoves(state, me);
  if (legal.length === 0) throw new Error("no legal move");
  let best = legal[0];
  let bestScore = -Infinity;
  for (const t of legal) {
    const after = playMove(state, t).state;
    if (after.winner === me) return t;
    const v = worstReplyScore(after, me);
    if (v > bestScore) {
      best = t;
      bestScore = v;
    }
  }
  return best;
}
