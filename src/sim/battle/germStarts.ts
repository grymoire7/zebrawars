import { allCoords, createBoard, distance, sameCoord } from "../board";
import { PARAMS } from "../params";
import { rngFromSeed, rngInt } from "../rng";
import type { BattleSettings, Coord } from "../types";

// Where a battle's germs come in (#87): fixed tiles (PARAMS.setup) or, with varied germ
// placement, tiles drawn away from where the swarms enter.

/** Where the swarms enter: the vessels with placement on, else PARAMS.setup.swarmStarts. */
export const swarmEntries = (settings: BattleSettings): readonly Coord[] =>
  settings.vessels ?? PARAMS.setup.swarmStarts.slice(0, PARAMS.swarmCount);

const board = () => createBoard(PARAMS.boardWidth, PARAMS.boardHeight);

const onEdge = (c: Coord) =>
  c.x === 0 ||
  c.y === 0 ||
  c.x === PARAMS.boardWidth - 1 ||
  c.y === PARAMS.boardHeight - 1;

/** Tiles at least `min` steps from every swarm entry, row-major. */
const awayFromEntries = (settings: BattleSettings, min: number): Coord[] =>
  allCoords(board()).filter((c) =>
    swarmEntries(settings).every((e) => distance(e, c) >= min),
  );

/**
 * The doors groups come in at: PARAMS.setup.doors with fixed germ placement, or with varied
 * placement every edge tile at least `minVesselDistance` steps from every swarm entry (16 with
 * the dice vessels), row-major.
 */
export function doorTiles(settings: BattleSettings): readonly Coord[] {
  const g = settings.germPlacement;
  if (g.mode === "fixed") return PARAMS.setup.doors;
  return awayFromEntries(settings, g.minVesselDistance).filter(onEdge);
}

/**
 * The draws of one battle's varied germ placement: each call picks a tile at random from
 * `candidates` (null if none). They come from their own stream, seeded from the battle's seed
 * and PARAMS.setup.variedPlacementSalt, so turning varied placement on moves none of the
 * battle's other rolls.
 */
export function variedDraws(
  seed: number,
): (candidates: readonly Coord[]) => Coord | null {
  let rng = rngFromSeed(seed ^ PARAMS.setup.variedPlacementSalt);
  return (candidates) => {
    if (candidates.length === 0) return null;
    const r = rngInt(rng, candidates.length);
    rng = r.rng;
    return candidates[r.value];
  };
}

/**
 * The tiles a germ may start on under varied germ placement: at least `min` steps from every
 * swarm entry and not in `taken`, row-major.
 */
export function variedStartTiles(
  settings: BattleSettings,
  min: number,
  taken: readonly Coord[],
): Coord[] {
  return awayFromEntries(settings, min).filter(
    (c) => !taken.some((t) => sameCoord(t, c)),
  );
}
