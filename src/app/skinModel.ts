import { createBoard } from "../sim/board";
import { acnesShort } from "../sim/germNames";
import { PARAMS } from "../sim/params";
import type { Board, Coord } from "../sim/types";
import {
  SKIN_SIZE,
  SKIN_BOARDS,
  boardById,
  pickBoard,
  type SkinBoard,
} from "../sim/skin/boards";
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
export function stepFrames(step: SkinStep): SkinFrame[] {
  return [
    { tiles: step.tilesAfterPlace, pop: [step.placed] },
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

/** How the standalone skin game starts: from the address, or from Play again. */
export interface SkinStart {
  /** The `board` param: this board every time, replays included. */
  readonly boardId: string | null;
  readonly tier: SkinTier;
  readonly seed: number | null;
  /** The `lastBoard` param, set by Play again: the board just played, which a seeded pick skips. */
  readonly lastBoardId?: string;
}

const knownBoard = (id: string | null): string | null =>
  id !== null && SKIN_BOARDS.some((b) => b.id === id) ? id : null;

export function parseSkin(params: URLSearchParams): SkinStart {
  const boardId = knownBoard(params.get("board"));
  const lastBoardId = knownBoard(params.get("lastBoard"));
  const t = params.get("tier");
  const tier = SKIN_TIERS.find((x) => x === t) ?? "claim";
  const raw = params.get("seed");
  const n = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return {
    boardId,
    tier,
    seed: Number.isFinite(n) ? n : null,
    ...(lastBoardId === null ? {} : { lastBoardId }),
  };
}

export function skinSeed(start: SkinStart): number {
  return start.seed ?? PARAMS.defaultSeed;
}

/** The named board, or a seeded pick that skips the board just played. */
export function skinBoardFor(start: SkinStart): SkinBoard {
  if (start.boardId) return boardById(start.boardId);
  return pickBoard(
    skinSeed(start),
    start.lastBoardId ? [start.lastBoardId] : [],
  );
}

export const SKIN_PLAY_AGAIN = "Play again";

/** Play again's start: a new seed, and the board just played (a named board still wins). */
export function skinReplay<T extends SkinStart>(
  start: T,
  played: string,
  seed: number,
): T {
  return { ...start, seed, lastBoardId: played };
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
export const SKIN_HELP_AIM_LABEL = "Your aim";
export const SKIN_HELP_MOVE_LABEL = "Your move";
export const SKIN_HELP_BURST_LABEL = "Bursting";
export const SKIN_HELP_INFLAMED_LABEL = "Inflamed tiles";

export const SKIN_AIM_HELP = "Hold every open tile on the board. You go first.";
export const SKIN_MOVE_HELP = "Tap an empty tile or one of yours to add a dot.";
/** Worded the same in the help and in the intro. */
export const SKIN_BURST =
  "A tile with more dots than open neighbors bursts, sends one dot to each, and takes them over.";
export const SKIN_INFLAMED_HELP = "No one can play on an inflamed tile.";

export const SKIN_INTRO_VERSUS = "Your neutrophils against ";
export const SKIN_INTRO_MOVE =
  "You go first: tap an empty tile or one of yours to add a dot.";
export const SKIN_INTRO_AIM = "Hold every open tile to win.";

/**
 * Said to a screen reader when Start hides the intro. Focus falls to the page and the status line
 * already read "Your move", so nothing else announces that play began.
 */
export const SKIN_START_CUE =
  "Your move. Tap a tile, or press Tab to pick one and Enter to add a dot.";

export const SKIN_LEGEND_YOURS = "+ your neutrophils";
export const SKIN_LEGEND_GERM_MARK = "× ";
export const SKIN_LEGEND_INFLAMED = "inflamed: no one can play there";
const SKIN_LEGEND_SEPARATOR = " · ";

export function skinHelpLines(): readonly (readonly [string, string])[] {
  return [
    [SKIN_HELP_AIM_LABEL, SKIN_AIM_HELP],
    [SKIN_HELP_MOVE_LABEL, SKIN_MOVE_HELP],
    [SKIN_HELP_BURST_LABEL, SKIN_BURST],
    [SKIN_HELP_INFLAMED_LABEL, SKIN_INFLAMED_HELP],
  ];
}

export function skinIntroParagraph(acnesName: string): string {
  return `${SKIN_INTRO_VERSUS}${acnesName}. ${SKIN_INTRO_MOVE} ${SKIN_BURST} ${SKIN_INTRO_AIM}`;
}

export function skinLegend(acnesShort: string): string {
  return [
    SKIN_LEGEND_YOURS,
    `${SKIN_LEGEND_GERM_MARK}${acnesShort}`,
    SKIN_LEGEND_INFLAMED,
  ].join(SKIN_LEGEND_SEPARATOR);
}
