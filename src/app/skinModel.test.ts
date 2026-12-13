import { describe, expect, it } from "vitest";
import { PARAMS } from "../sim/params";
import { acnesDescription, acnesName, acnesShort } from "../sim/germNames";
import { SKIN_BOARDS, boardById } from "../sim/skin/boards";
import { chooseMove, SKIN_TIERS } from "../sim/skin/bots";
import { newGame, playMove, type SkinState } from "../sim/skin/rules";
import { stateFrom } from "../sim/skin/testSupport";
import { rngFromSeed } from "../sim/rng";
import {
  SKIN_BURST,
  SKIN_AIM_HELP,
  SKIN_HELP_AIM_LABEL,
  SKIN_HELP_INFLAMED_LABEL,
  SKIN_HELP_MOVE_LABEL,
  SKIN_HELP_BURST_LABEL,
  SKIN_INFLAMED_HELP,
  SKIN_INTRO_AIM,
  SKIN_INTRO_MOVE,
  SKIN_MOVE_HELP,
  boardOf,
  canPlay,
  cycleTile,
  maxDots,
  parseSkin,
  skinBoardFor,
  skinReplay,
  statusLine,
  stepFrames,
  tileAt,
  tileLabel,
  tileMark,
  tileView,
  skinHelpLines,
  skinIntroParagraph,
  skinLegend,
} from "./skinModel";

const start = (): SkinState => newGame(boardById("corners"));
// corners: tile 0 blocked, tile 1 open with capacity 2, tile 6 capacity 4.
const withTiles = (
  s: SkinState,
  patch: Record<number, { owner: "player" | "germ"; dots: number }>,
): SkinState => ({
  ...s,
  tiles: s.tiles.map((t, i) => patch[i] ?? t),
});

describe("acnes name", () => {
  it("gives the three strings", () => {
    expect(acnesName()).toBe("Cutibacterium acnes");
    expect(acnesShort()).toBe("C. acnes");
    expect(acnesDescription()).toBe("a round bacterium that lives on skin");
  });
});

describe("tileView and tileMark", () => {
  const s = withTiles(start(), {
    6: { owner: "player", dots: 2 },
    7: { owner: "germ", dots: 1 },
    8: { owner: "player", dots: 1 },
  });
  it("views the four kinds", () => {
    expect(tileView(s, 0)).toEqual({ kind: "blocked", dots: 0, capacity: 0 });
    expect(tileView(s, 1)).toEqual({ kind: "empty", dots: 0, capacity: 2 });
    expect(tileView(s, 6)).toEqual({ kind: "player", dots: 2, capacity: 4 });
    expect(tileView(s, 7)).toEqual({ kind: "germ", dots: 1, capacity: 3 });
  });
  it("marks differ without color", () => {
    const marks = [0, 1, 6, 7, 8].map((i) => tileMark(tileView(s, i)));
    expect(new Set(marks).size).toBe(5);
    expect(tileMark(tileView(s, 0))).toBe("■");
    expect(tileMark(tileView(s, 1))).toBe("");
    expect(tileMark(tileView(s, 6))).toBe("2+");
    expect(tileMark(tileView(s, 7))).toBe("1×");
  });
});

describe("tileLabel", () => {
  const s = withTiles(start(), {
    7: { owner: "player", dots: 2 },
    8: { owner: "germ", dots: 1 },
  });
  it("describes each kind", () => {
    expect(tileLabel(tileView(s, 7), 7)).toBe(
      "Row 2, column 3, your tile, 2 of 3",
    );
    expect(tileLabel(tileView(s, 8), 8)).toContain("C. acnes");
    expect(tileLabel(tileView(s, 8), 8)).toContain("1 of 4");
    expect(tileLabel(tileView(s, 0), 0)).toBe(
      "Row 1, column 1, blocked by inflammation",
    );
    expect(tileLabel(tileView(s, 1), 1)).toBe("Row 1, column 2, empty");
  });
});

describe("canPlay", () => {
  const s = withTiles(start(), { 7: { owner: "germ", dots: 1 } });
  it("allows an empty open tile on the player's turn", () => {
    expect(canPlay(s, 1, false)).toBe(true);
  });
  it("refuses otherwise", () => {
    expect(canPlay(s, 1, true)).toBe(false);
    expect(canPlay(s, 0, false)).toBe(false);
    expect(canPlay(s, 7, false)).toBe(false);
    expect(canPlay({ ...s, toMove: "germ" }, 1, false)).toBe(false);
    expect(canPlay({ ...s, winner: "player" }, 1, false)).toBe(false);
  });
});

describe("statusLine", () => {
  it("covers the four situations", () => {
    const s = start();
    expect(statusLine(s)).toBe("Your move");
    expect(statusLine({ ...s, toMove: "germ" })).toBe("C. acnes is moving");
    expect(statusLine({ ...s, winner: "player" })).toBe("The skin is clear.");
    expect(statusLine({ ...s, winner: "germ" })).toBe(
      "A pimple is on its way.",
    );
  });
  it("works on a played game", () => {
    expect(statusLine(playMove(start(), 6).state)).toBe("C. acnes is moving");
  });
  it("says it is spreading while a move plays out, whoever moved", () => {
    const s = start();
    expect(statusLine(s, true)).toBe("Spreading...");
    expect(statusLine({ ...s, toMove: "germ" }, true)).toBe("Spreading...");
    expect(statusLine(s, false)).toBe("Your move");
  });
  it("keeps the end line once there is a winner, busy or not", () => {
    const s = { ...start(), winner: "germ" as const };
    expect(statusLine(s, true)).toBe("A pimple is on its way.");
  });
});

describe("parseSkin", () => {
  const p = (q: string) => parseSkin(new URLSearchParams(q));
  it("reads a known board, tier and seed", () => {
    const id = SKIN_BOARDS[2].id;
    expect(p(`board=${id}&tier=press&seed=42`)).toEqual({
      boardId: id,
      tier: "press",
      seed: 42,
    });
  });
  it("falls back for unknown or bad values", () => {
    expect(p("board=nope&tier=zzz&seed=abc")).toEqual({
      boardId: null,
      tier: "claim",
      seed: null,
    });
    expect(p("seed=Infinity").seed).toBeNull();
    expect(p("seed=").seed).toBeNull();
    expect(p("seed=%20").seed).toBeNull();
  });
  it("accepts a real zero seed", () => {
    expect(p("seed=0").seed).toBe(0);
  });
  it("defaults with no params", () => {
    expect(p("")).toEqual({ boardId: null, tier: "claim", seed: null });
  });
  it("reads a known lastBoard, so a reload after Play again keeps the board", () => {
    const id = SKIN_BOARDS[4].id;
    expect(p(`lastBoard=${id}`).lastBoardId).toBe(id);
    expect(p("lastBoard=nope").lastBoardId).toBeUndefined();
    const replay = skinReplay(p("seed=3"), id, 11);
    expect(skinBoardFor(p(`seed=11&lastBoard=${id}`))).toBe(
      skinBoardFor(replay),
    );
  });
});

describe("skinBoardFor and skinReplay", () => {
  const seeds = Array.from({ length: 200 }, (_, i) => i);
  it("a replay with no board param never repeats the board just played", () => {
    for (const first of [0, 7, 1234]) {
      const req = { boardId: null, tier: "claim" as const, seed: first };
      const played = skinBoardFor(req).id;
      for (const seed of seeds)
        expect(skinBoardFor(skinReplay(req, played, seed)).id).not.toBe(played);
    }
  });
  it("a replay with a board param keeps that board", () => {
    const id = SKIN_BOARDS[3].id;
    const req = { boardId: id, tier: "claim" as const, seed: 5 };
    for (const seed of seeds)
      expect(skinBoardFor(skinReplay(req, id, seed)).id).toBe(id);
  });
  it("a replay takes the new seed", () => {
    const req = { boardId: null, tier: "press" as const, seed: 5 };
    expect(skinReplay(req, "corners", 99)).toMatchObject({
      boardId: null,
      tier: "press",
      seed: 99,
    });
  });
  it("still reaches every board across replays", () => {
    const req = { boardId: null, tier: "claim" as const, seed: 1 };
    const played = skinBoardFor(req).id;
    const seen = new Set(
      seeds.map((seed) => skinBoardFor(skinReplay(req, played, seed)).id),
    );
    expect(seen.size).toBe(SKIN_BOARDS.length - 1);
  });
});

describe("stepFrames", () => {
  it("shows the placement alone, then one frame a wave, ending on the new state", () => {
    const before = withTiles(start(), { 1: { owner: "player", dots: 2 } });
    const step = playMove(before, 1);
    expect(step.waves.length).toBeGreaterThan(0);
    const frames = stepFrames(step);
    expect(frames).toHaveLength(1 + step.waves.length);
    expect(frames[0].pop).toEqual([1]);
    expect(frames[0].tiles).toBe(step.tilesAfterPlace);
    expect(frames[0].tiles[1]).toEqual({ owner: "player", dots: 3 });
    expect(frames[0].tiles[2]).toEqual(before.tiles[2]);
    step.waves.forEach((w, k) => {
      expect(frames[k + 1].tiles).toBe(w.tiles);
      expect(frames[k + 1].pop).toBe(w.received);
    });
    expect(frames[frames.length - 1].tiles).toEqual(step.state.tiles);
  });
  it("is a single frame when nothing spreads, owned by the mover", () => {
    const before = { ...start(), toMove: "germ" as const };
    const step = playMove(before, 6);
    const frames = stepFrames(step);
    expect(frames).toEqual([{ tiles: step.state.tiles, pop: [6] }]);
    expect(frames[0].tiles[6]).toEqual({ owner: "germ", dots: 1 });
  });
});

describe("boardOf", () => {
  it("makes a 5x5 board with blocked tiles at max inflammation", () => {
    const state = newGame(boardById("plus"));
    const board = boardOf(state);
    expect(board.width).toBe(5);
    expect(board.height).toBe(5);
    expect(board.tiles).toHaveLength(25);
    board.tiles.forEach((t, i) => {
      expect(t.inflammation).toBe(
        state.blocked.includes(i) ? PARAMS.maxInflammation : 0,
      );
    });
    expect(state.blocked.length).toBeGreaterThan(0);
  });
});

describe("maxDots", () => {
  it("is the largest dot count on any tile in any frame", () => {
    const before = stateFrom(["2....", ".....", "..*..", ".....", "....."]);
    const frames = stepFrames(playMove(before, 0));
    expect(frames.length).toBeGreaterThan(1);
    const expected = Math.max(
      ...frames.flatMap((f) => f.tiles.map((t) => t.dots)),
    );
    expect(expected).toBeGreaterThanOrEqual(3);
    expect(maxDots(frames)).toBe(expected);
  });
  it("is 0 for no frames", () => {
    expect(maxDots([])).toBe(0);
  });
  it("conserves dots in every frame of seeded games, and reports the largest", () => {
    let largest = 0;
    for (const board of SKIN_BOARDS) {
      for (let seed = 1; seed <= 20; seed++) {
        let state = newGame(board);
        let rng = rngFromSeed(seed);
        while (state.winner === null && state.moves < 400) {
          const tier = SKIN_TIERS[(seed + state.moves) % SKIN_TIERS.length];
          const pick = chooseMove(state, tier, rng);
          rng = pick.rng;
          const step = playMove(state, pick.tile);
          const frames = stepFrames(step);
          largest = Math.max(largest, maxDots(frames));
          for (const f of frames) {
            const total = f.tiles.reduce((n, t) => n + t.dots, 0);
            expect(total).toBe(state.moves + 1);
          }
          state = step.state;
        }
      }
    }
    // No cap on purpose: the sim never limits a count, and the badge shows it exactly.
    expect(Number.isInteger(largest)).toBe(true);
    expect(largest).toBeGreaterThan(0);
  });
});

describe("tileAt", () => {
  it("gives the tile index for a picked coordinate", () => {
    expect(tileAt({ x: 0, y: 0 })).toBe(0);
    expect(tileAt({ x: 4, y: 4 })).toBe(24);
    expect(tileAt({ x: 2, y: 1 })).toBe(7);
  });
  it("is null for no pick or a coordinate off the 5x5", () => {
    expect(tileAt(null)).toBeNull();
    expect(tileAt({ x: 5, y: 0 })).toBeNull();
    expect(tileAt({ x: -1, y: 2 })).toBeNull();
    expect(tileAt({ x: 0, y: 5 })).toBeNull();
  });
});

describe("cycleTile", () => {
  // plus: tiles 7, 11, 12, 13 and 17 are blocked.
  const plus = (): SkinState => newGame(boardById("plus"));
  it("starts at the first or last playable tile", () => {
    expect(cycleTile(plus(), null, 1)).toBe(0);
    expect(cycleTile(plus(), null, -1)).toBe(24);
  });
  it("steps in row-major order and wraps", () => {
    expect(cycleTile(plus(), 0, 1)).toBe(1);
    expect(cycleTile(plus(), 24, 1)).toBe(0);
    expect(cycleTile(plus(), 0, -1)).toBe(24);
  });
  it("skips blocked tiles", () => {
    expect(cycleTile(plus(), 6, 1)).toBe(8);
    expect(cycleTile(plus(), 8, -1)).toBe(6);
  });
  it("skips the germ's tiles", () => {
    const s = withTiles(plus(), {
      6: { owner: "player", dots: 1 },
      8: { owner: "germ", dots: 1 },
    });
    expect(cycleTile(s, 6, 1)).toBe(9);
  });
  it("is null when the game is over", () => {
    const done: SkinState = {
      ...stateFrom(["11111", "11*11", "1***1", "11*11", "11111"]),
      winner: "player",
    };
    expect(cycleTile(done, null, 1)).toBeNull();
    expect(cycleTile(done, 3, -1)).toBeNull();
  });
});

describe("skin rules text", () => {
  it("the four help lines are the named labels and sentences, in order", () => {
    expect(skinHelpLines()).toEqual([
      [SKIN_HELP_AIM_LABEL, SKIN_AIM_HELP],
      [SKIN_HELP_MOVE_LABEL, SKIN_MOVE_HELP],
      [SKIN_HELP_BURST_LABEL, SKIN_BURST],
      [SKIN_HELP_INFLAMED_LABEL, SKIN_INFLAMED_HELP],
    ]);
  });

  it("the bursting sentence is shared by the help and the intro", () => {
    expect(skinHelpLines().map(([, text]) => text)).toContain(SKIN_BURST);
    expect(skinIntroParagraph("Name")).toContain(SKIN_BURST);
  });

  it("the intro uses its own move and goal sentences and the name it is given", () => {
    const text = skinIntroParagraph("Some Germ");
    expect(text).toContain("Some Germ");
    expect(text).toContain(SKIN_INTRO_MOVE);
    expect(text).toContain(SKIN_INTRO_AIM);
    expect(skinIntroParagraph("Other")).not.toContain("Some Germ");
  });

  it("the legend uses the short name it is given", () => {
    expect(skinLegend("Zed")).toContain("Zed");
    expect(skinLegend("Yan")).not.toContain("Zed");
  });
});
