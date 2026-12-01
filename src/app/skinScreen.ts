import { createBoardView } from "../render/boardView";
import { createSkinPieceView } from "../render/skinPieceView";
import { coordOf } from "../sim/board";
import { acnesName, acnesShort } from "../sim/organisms";
import { PARAMS } from "../sim/params";
import { rngFromSeed } from "../sim/rng";
import { boardById, pickBoard } from "../sim/skin/boards";
import { chooseMove } from "../sim/skin/bots";
import {
  newGame,
  playMove,
  type SkinState,
  type SkinStep,
  type SkinTile,
} from "../sim/skin/rules";
import { createGameMenu } from "../ui/gameMenu";
import { createHelp } from "../ui/help";
import { createMenu } from "../ui/menu";
import { createOutcomeOverlay } from "../ui/outcome";
import { restartRequest } from "./arcModel";
import { facilitator, resetForNewPlayer } from "./facilitator";
import { escapeAction, menuItems, whereLines } from "./gameMenuModel";
import { backAction } from "./navGuardModel";
import { outcomeExtraFor } from "./outcomeExtra";
import { sessionOptions } from "./sessionOptions";
import type { Run } from "./run";
import type { Screen, ScreenEnv, ScreenRequest } from "./screen";
import {
  boardOf,
  canPlay,
  cycleTile,
  statusLine,
  stepFrames,
  tileAt,
  tileLabel,
  tileMark,
  tileView,
} from "./skinModel";

/** One wave of spreading on screen. */
const WAVE_MS = 250;
/** The beat before the germ replies. */
const REPLY_MS = 450;

const TITLE = "Skin skirmish";

const SKIN_HELP: readonly (readonly [string, string])[] = [
  ["Your goal", "Hold every open tile on the board. You go first."],
  ["Your move", "Tap an empty tile or one of yours to add a dot."],
  [
    "Bursting",
    "A tile with more dots than open neighbors bursts, sends one dot to each, and takes them over.",
  ],
  ["Inflamed tiles", "No one can play on an inflamed tile."],
];

/** The skin skirmish: a 5x5 territory game against a few cells of C. acnes, on the game board. */
export function mountSkin(
  env: ScreenEnv,
  req: Extract<ScreenRequest, { mode: "skin" }>,
  /** Given when the week-end card sent the player here; the standalone debug screen has none. */
  run?: Run,
): Screen {
  const { canvas, camera, root: scene, ui, panels } = env;
  const seed = req.seed ?? PARAMS.defaultSeed;
  const skin = req.boardId ? boardById(req.boardId) : pickBoard(seed);
  let state: SkinState = newGame(skin);
  let rng = rngFromSeed(seed);
  let started = false;
  let busy = false;
  let disposed = false;
  let moves = 0;
  let resolved = false;
  /** The highlighted tile (pointer hover or keyboard), shown only while it can be played. */
  let lit: number | null = null;
  const ac = new AbortController();
  const { signal } = ac;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const board = boardOf(state);
  const view = createBoardView(scene, { board });
  const pieces = createSkinPieceView(scene, view.tilePosition);

  // The phase's controls sit in the battle bar under the board.
  const el = (tag: string, css: string, text = "") => {
    const e = document.createElement(tag);
    e.style.cssText = css;
    e.textContent = text;
    return e;
  };
  const status = el(
    "p",
    "margin:0;font:700 18px system-ui,sans-serif;text-align:center;min-height:1.4em;",
  );
  status.setAttribute("role", "status");
  const legend = el(
    "p",
    "margin:0;font-size:14px;text-align:center;color:#173e57;",
    `+ your neutrophils · × ${acnesShort()} · inflamed: no one can play there`,
  );
  // Names the highlighted tile for a screen reader; the board itself is a picture.
  const tileNote = el("p", "", "");
  tileNote.className = "zs-sr";
  tileNote.setAttribute("aria-live", "polite");
  const row = el(
    "div",
    // Reserve the buttons' height from the start, so the board does not resize when the game ends.
    "display:flex;gap:6px;justify-content:center;flex-wrap:wrap;min-height:44px;",
  );
  const button = (label: string, onClick: () => void, primary = false) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = primary ? "zw-btn zw-btn--go" : "zw-btn";
    b.style.cssText = "min-height:44px;min-width:120px;padding:0 14px;";
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  };
  panels.dock.replaceChildren(status, legend, tileNote, row);

  // The campaign game has the same menu and Back catch as the other play screens; the debug
  // standalone entry has no title to go back to, so neither.
  const help = run ? createHelp(ui, { lines: SKIN_HELP }) : null;
  const menu =
    run && help && !run.standalone
      ? createGameMenu(ui, {
          where: whereLines({
            arc: run.arc,
            variant: run.variant,
            week: {
              cycle: run.campaign().cycle,
              cycles: run.campaign().cycles,
            },
          }),
          arc: run.arc,
          // The "life" item set: the skirmish has no "start this fight over".
          items: () =>
            menuItems({ arc: run.arc, screen: "life", fightOver: false }),
          on: {
            help: () => help.open(),
            restartFight: () => {},
            restartSummer: () => env.go(restartRequest(run)),
            chooseArc: () => {
              run.ui("leave", "to the arc list");
              env.go({ mode: "arcs", variant: run.variant });
            },
            changeCharacter: () => {
              run.ui("leave", "to the title");
              env.go({ mode: "title" });
            },
          },
          facilitator: facilitator.on
            ? {
                session: sessionOptions(run),
                reset: resetForNewPlayer,
                toTitle: () => env.go({ mode: "title" }),
              }
            : undefined,
        })
      : null;

  const draw = (shown: readonly SkinTile[], pop: readonly number[] = []) => {
    const at: SkinState = { ...state, tiles: shown };
    pieces.show(
      shown,
      shown.map((_, i) => tileMark(tileView(at, i))),
      pop,
    );
  };

  /** Highlights a tile on the board when the player can play it there, and clears it otherwise. */
  const highlight = (tile: number | null, announce = false) => {
    lit = tile;
    const playable = tile !== null && canPlay(state, tile, busy);
    view.setHover(playable ? coordOf(board, tile) : null);
    if (announce)
      tileNote.textContent = playable
        ? tileLabel(tileView(state, tile), tile)
        : "";
  };

  const play = (tile: number | null) => {
    if (!started || tile === null || !canPlay(state, tile, busy)) return;
    moves++;
    animate(playMove(state, tile));
  };

  const campaignEnd = run
    ? {
        run,
        overlay: createOutcomeOverlay(ui, {
          onNext: () => {
            run.next();
            env.go(
              run.campaign().mode === "done"
                ? { mode: "summary", run }
                : { mode: "life", run },
            );
          },
          onPlayAgain: () => {},
          onNewSeed: () => {},
          onReplay: () => {},
        }),
      }
    : null;

  const end = () => {
    if (campaignEnd) {
      const { run, overlay } = campaignEnd;
      // The campaign is untouched until the game ends, and only once.
      if (resolved) return;
      resolved = true;
      run.resolveSkin(
        state.winner === "player" ? "cleared" : "loose",
        moves,
        skin.id,
      );
      const result = run.campaign().result;
      if (result?.kind !== "skirmish")
        throw new Error("skin skirmish ended without a skirmish result");
      const o = result.outcome;
      overlay.show(
        // Task 5 gives the card its own skirmish entry; until then it takes the lung shape.
        {
          grade: o.grade === "cleared" ? "cleared" : "contained",
          backupReasons: [],
          freePathogens: 0,
          reservoirs: [],
          tissue: o.tissue,
          energy: o.energy,
          turnsPlayed: o.turnsPlayed,
        },
        { over: true, reason: "noFreePathogens", turnsLeft: 0 },
        { ...outcomeExtraFor(run.campaign()), replay: false },
        "skirmish",
      );
      return;
    }
    const again = button(
      "Play again",
      () => env.go({ ...req, seed: Math.floor(Math.random() * 1_000_000) }),
      true,
    );
    row.replaceChildren(again);
    again.focus();
  };

  /** Plays a move out one beat at a time with input locked, then hands the turn on. */
  const animate = (step: SkinStep) => {
    busy = true;
    highlight(lit);
    status.textContent = statusLine(state, true);
    const frames = stepFrames(state, step);
    frames.forEach((f, k) => later(k * WAVE_MS, () => draw(f.tiles, f.pop)));
    later(frames.length * WAVE_MS, () => {
      state = step.state;
      status.textContent = statusLine(state);
      draw(state.tiles);
      if (state.winner !== null) {
        highlight(null);
        end();
        return;
      }
      if (state.toMove === "germ") {
        later(REPLY_MS, () => {
          const pick = chooseMove(state, req.tier, rng);
          rng = pick.rng;
          animate(playMove(state, pick.tile));
        });
        return;
      }
      busy = false;
      highlight(lit);
    });
  };

  // Pointer events (not mouse) so touch works; the canvas must not pan or zoom on touch.
  canvas.style.touchAction = "none";
  const pickAt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return tileAt(
      view.pick(
        {
          x: ((e.clientX - r.left) / r.width) * 2 - 1,
          y: -(((e.clientY - r.top) / r.height) * 2 - 1),
        },
        camera,
      ),
    );
  };
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (started) highlight(pickAt(e));
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!started) return;
      const tile = pickAt(e);
      highlight(tile);
      play(tile);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerleave",
    () => {
      if (started) highlight(null);
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (help?.isOpen()) return;
      if (e.key === "Escape") {
        // Clear the highlight first; with nothing to clear, open the menu (not over the outcome).
        const act = escapeAction({
          menuOpen: false,
          otherOpen: e.defaultPrevented || menu === null || resolved,
          pick: started && lit !== null,
        });
        if (act === "openMenu") {
          menu?.open();
          return;
        }
      }
      if (!started) return;
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      // A focused, enabled button already turns Enter and Space into a click.
      const onButton =
        t?.tagName === "BUTTON" && !(t as HTMLButtonElement).disabled;
      if ((e.key === "Enter" || e.key === " ") && !e.repeat && !onButton) {
        e.preventDefault();
        play(lit);
      } else if (e.key === "Tab" && state.winner === null) {
        // Tab stays on the board during play (as in the lung battle), and mid-chain or while the
        // germ thinks the highlight stays put. Before Start (the handler returns early above) and
        // once the game ends, Tab moves focus as usual, so the card and end buttons are reachable.
        e.preventDefault();
        if (busy) return;
        highlight(cycleTile(state, lit, e.shiftKey ? -1 : 1), true);
      } else if (e.key === "Escape") {
        highlight(null, true);
      }
    },
    { signal },
  );

  const intro = createMenu(ui);
  intro.show({
    title: TITLE,
    paragraphs: [
      `Your neutrophils against ${acnesName()}. You go first: tap an empty tile or one of yours to add a dot. ` +
        "A tile with more dots than open neighbors bursts, sends one dot to each, and takes them over. " +
        "Hold every open tile to win.",
    ],
    overBoard: { look: "Look at the board", show: "Show the rules" },
    buttons: [
      {
        label: "Start",
        primary: true,
        onClick: () => {
          intro.hide();
          started = true;
        },
      },
    ],
  });

  status.textContent = statusLine(state);
  draw(state.tiles);

  return {
    tick(dt) {
      view.tick(dt);
      pieces.tick(dt);
    },
    setStats: () => {},
    back: menu
      ? () => {
          const act = backAction({
            menuOpen: menu.isOpen(),
            helpOpen: help?.isOpen() ?? false,
            blocked: false,
          });
          if (act === "openMenu") menu.open();
          else if (act === "closeMenu") menu.close();
          else if (act === "closeHelp") help?.close();
        }
      : undefined,
    dispose() {
      disposed = true;
      ac.abort();
      for (const id of timers) clearTimeout(id);
      timers.clear();
      view.dispose();
      pieces.dispose();
      intro.dispose();
      help?.dispose();
      menu?.dispose();
      panels.dock.replaceChildren();
      panels.bar.replaceChildren();
      ui.replaceChildren();
    },
  };
}
