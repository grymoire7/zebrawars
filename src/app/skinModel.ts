import { createBoard } from "../sim/board";
import { acnesShort } from "../sim/organisms";
import { PARAMS } from "../sim/params";
import type { Board, Coord } from "../sim/types";
import { SKIN_SIZE, SKIN_BOARDS } from "../sim/skin/boards";
import { SKIN_TIERS, type SkinTier } from "../sim/skin/bots";
import {
  capacityOf,
  legalMoves,
  type SkinState,
  type SkinStep,
  type SkinTile,
} from "../sim/skin/rules";

/** Pure view model for the skin skirmish screen: no DOM. */

export interface TileView {
  readonly kind: "blocked" | "empty" | "player" | "germ";
  readonly dots: number;
  readonly capacity: number;
}

export function tileView(state: SkinState, tile: number): TileView {
  if (state.blocked.includes(tile)) {
    return { kind: "blocked", dots: 0, capacity: 0 };
  }
  const { owner, dots } = state.tiles[tile];
  return {
    kind: owner ?? "empty",
    dots,
    capacity: capacityOf(state, tile),
  };
}

/** The non-color mark: a square for blocked, the dot count plus "+" (yours) or "×" (the germ's). */
export function tileMark(v: TileView): string {
  if (v.kind === "blocked") return "■";
  if (v.kind === "empty") return "";
  return `${v.dots}${v.kind === "player" ? "+" : "×"}`;
}

export function tileLabel(v: TileView, tile: number): string {
  const place = `Row ${Math.floor(tile / SKIN_SIZE) + 1}, column ${(tile % SKIN_SIZE) + 1}`;
  if (v.kind === "blocked") return `${place}, blocked by inflammation`;
  if (v.kind === "empty") return `${place}, empty`;
  const who = v.kind === "player" ? "your tile" : `${acnesShort()} tile`;
  return `${place}, ${who}, ${v.dots} of ${v.capacity}`;
}

export function canPlay(
  state: SkinState,
  tile: number,
  busy: boolean,
): boolean {
  if (busy || state.winner !== null || state.toMove !== "player") return false;
  return legalMoves(state).includes(tile);
}

/** The tile index for a picked board coordinate, or null for no pick or one off the 5x5. */
export function tileAt(coord: Coord | null): number | null {
  if (coord === null) return null;
  const { x, y } = coord;
  if (x < 0 || y < 0 || x >= SKIN_SIZE || y >= SKIN_SIZE) return null;
  return y * SKIN_SIZE + x;
}

/**
 * The next tile the player can play from `from`, in row-major order (`dir` 1) or back (`dir` -1),
 * wrapping. With `from` null it starts at the first or last playable tile. Null when none is playable.
 */
export function cycleTile(
  state: SkinState,
  from: number | null,
  dir: 1 | -1,
): number | null {
  const n = SKIN_SIZE * SKIN_SIZE;
  const start = from ?? (dir === 1 ? -1 : n);
  for (let k = 1; k <= n; k++) {
    const i = (((start + dir * k) % n) + n) % n;
    if (canPlay(state, i, false)) return i;
  }
  return null;
}

// Draft end lines, Tracy's to reword. `busy`: a move is still playing out, so nobody can tap yet.
export function statusLine(state: SkinState, busy = false): string {
  if (state.winner === "player") return "The skin is clear.";
  if (state.winner === "germ") return "A pimple is on its way.";
  if (busy) return "Spreading...";
  return state.toMove === "player" ? "Your move" : `${acnesShort()} is moving`;
}

/** One drawn beat of a move: the board as it stands and the tiles that just got a dot (they pop). */
export interface SkinFrame {
  readonly tiles: readonly SkinTile[];
  readonly pop: readonly number[];
}

/** The beats a move animates through: the dot placed, then one frame for each wave of spreading. */
export function stepFrames(before: SkinState, step: SkinStep): SkinFrame[] {
  const placed = before.tiles.map((t, i) =>
    i === step.placed ? { owner: before.toMove, dots: t.dots + 1 } : t,
  );
  return [
    { tiles: placed, pop: [step.placed] },
    ...step.waves.map((w) => ({ tiles: w.tiles, pop: w.received })),
  ];
}

/** The largest dot count on any tile in any frame (the board shows at most DOT_CAP; the badge is exact). */
export function maxDots(frames: readonly SkinFrame[]): number {
  let most = 0;
  for (const f of frames)
    for (const t of f.tiles) most = Math.max(most, t.dots);
  return most;
}

export function parseSkin(params: URLSearchParams): {
  boardId: string | null;
  tier: SkinTier;
  seed: number | null;
} {
  const board = params.get("board");
  const boardId =
    board !== null && SKIN_BOARDS.some((b) => b.id === board) ? board : null;
  const t = params.get("tier");
  const tier = SKIN_TIERS.find((x) => x === t) ?? "claim";
  const raw = params.get("seed");
  const n = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return { boardId, tier, seed: Number.isFinite(n) ? n : null };
}

/** The skin as a game board: blocked tiles show as fully inflamed, the rest as clear skin. */
export function boardOf(state: SkinState): Board {
  const base = createBoard(SKIN_SIZE, SKIN_SIZE);
  return {
    ...base,
    tiles: base.tiles.map((t, i) =>
      state.blocked.includes(i)
        ? { ...t, inflammation: PARAMS.maxInflammation }
        : t,
    ),
  };
}

/** The skin skirmish's rules text: one named source for the help, the intro and the legend. */
export const SKIN_HELP_GOAL_LABEL = "Your goal";
export const SKIN_HELP_MOVE_LABEL = "Your move";
export const SKIN_HELP_BURST_LABEL = "Bursting";
export const SKIN_HELP_INFLAMED_LABEL = "Inflamed tiles";

export const SKIN_GOAL_HELP =
  "Hold every open tile on the board. You go first.";
export const SKIN_MOVE_HELP = "Tap an empty tile or one of yours to add a dot.";
/** Worded the same in the help and in the intro. */
export const SKIN_BURST =
  "A tile with more dots than open neighbors bursts, sends one dot to each, and takes them over.";
export const SKIN_INFLAMED_HELP = "No one can play on an inflamed tile.";

export const SKIN_INTRO_VERSUS = "Your neutrophils against ";
export const SKIN_INTRO_MOVE =
  "You go first: tap an empty tile or one of yours to add a dot.";
export const SKIN_INTRO_GOAL = "Hold every open tile to win.";

export const SKIN_LEGEND_YOURS = "+ your neutrophils";
export const SKIN_LEGEND_GERM_MARK = "× ";
export const SKIN_LEGEND_INFLAMED = "inflamed: no one can play there";
const SKIN_LEGEND_SEPARATOR = " · ";

export function skinHelpLines(): readonly (readonly [string, string])[] {
  return [
    [SKIN_HELP_GOAL_LABEL, SKIN_GOAL_HELP],
    [SKIN_HELP_MOVE_LABEL, SKIN_MOVE_HELP],
    [SKIN_HELP_BURST_LABEL, SKIN_BURST],
    [SKIN_HELP_INFLAMED_LABEL, SKIN_INFLAMED_HELP],
  ];
}

export function skinIntroParagraph(acnesName: string): string {
  return `${SKIN_INTRO_VERSUS}${acnesName}. ${SKIN_INTRO_MOVE} ${SKIN_BURST} ${SKIN_INTRO_GOAL}`;
}

export function skinLegend(acnesShort: string): string {
  return [
    SKIN_LEGEND_YOURS,
    `${SKIN_LEGEND_GERM_MARK}${acnesShort}`,
    SKIN_LEGEND_INFLAMED,
  ].join(SKIN_LEGEND_SEPARATOR);
}
