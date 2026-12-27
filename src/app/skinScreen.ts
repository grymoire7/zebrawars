import { createBoardView } from "../render/boardView";
import { createSkinPieceView } from "../render/skinPieceView";
import { coordOf, tileId } from "../sim/board";
import type { Coord } from "../sim/types";
import { acnesName } from "../sim/germNames";
import { setItalicText } from "../ui/italics";
import { rngFromSeed } from "../sim/rng";
import { chooseMove } from "../sim/skin/bots";
import {
  newGame,
  playMove,
  type SkinState,
  type SkinStep,
  type SkinTile,
} from "../sim/skin/rules";
import {
  boardKeysOn,
  createBoardStop,
  focusLost,
  pointerAtRest,
  type BoardStop,
} from "../ui/boardStop";
import { createHelp } from "../ui/help";
import { lastInputWasKey, onInputChange } from "../ui/lastInput";
import { createMenu } from "../ui/menu";
import { onBoardFreed } from "../ui/modal";
import { createOutcomeOverlay } from "../ui/outcome";
import {
  arrowCursor,
  isArrow,
  jumpTile,
  type BoardCursor,
} from "./boardCursor";
import { menuItems, whereLines } from "./gameMenuModel";
import { outcomeExtraFor } from "./outcomeExtra";
import type { Run } from "./run";
import type { Screen, ScreenEnv, ScreenRequest } from "./screen";
import { createScreenShell, runMenuActions } from "./screenShell";
import {
  boardOf,
  canPlay,
  cursorLine,
  usefulTiles,
  statusLine,
  stepFrames,
  tileAt,
  skinHelpLines,
  skinIntroParagraph,
  skinBoardFor,
  skinReplay,
  skinSeed,
  SKIN_BOARD_KEYS_TEXT,
  SKIN_BOARD_LABEL,
  SKIN_CENTRE,
  SKIN_PLAY_AGAIN,
  SKIN_START_CUE,
} from "./skinModel";

/** One wave of spreading on screen. */
const WAVE_MS = 250;
/** The beat before the germ replies. */
const REPLY_MS = 450;

const TITLE = "Skin skirmish";

/** The skin skirmish: a 5x5 territory game against a few cells of C. acnes, on the game board. */
export function mountSkin(
  env: ScreenEnv,
  req: Extract<ScreenRequest, { mode: "skin" }>,
  /** Given when the week-end card sent the player here; the standalone debug screen has none. */
  run?: Run,
): Screen {
  const { canvas, camera, root: scene, ui, panels } = env;
  const seed = skinSeed(req);
  const skin = skinBoardFor(req);
  let state: SkinState = newGame(skin);
  let rng = rngFromSeed(seed);
  let started = false;
  let busy = false;
  let moves = 0;
  let resolved = false;
  /** The tile under the pointer, highlighted only while it can be played. */
  let lit: number | null = null;
  let cursor: BoardCursor = { at: SKIN_CENTRE, shown: true };
  /** The board as a Tab stop, from Start on. */
  let stop: BoardStop | null = null;

  const board = boardOf(state);
  const view = createBoardView(scene, { board });
  const pieces = createSkinPieceView(scene, view.tilePosition);

  // The phase's controls sit in the battle bar under the board; src/theme/styles.css styles them.
  const el = (tag: string, className: string, text = "") => {
    const e = document.createElement(tag);
    e.className = className;
    setItalicText(e, text);
    return e;
  };
  const status = el("p", "zw-skin-status");
  status.setAttribute("role", "status");
  // Tells a screen reader that play began, then names the tile under the cursor; the board is a picture.
  const tileNote = el("p", "zs-sr");
  tileNote.setAttribute("aria-live", "polite");
  const row = el("div", "zw-skin-row");
  const button = (label: string, onClick: () => void, primary = false) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = primary ? "zw-btn zw-btn--go" : "zw-btn";
    setItalicText(b, label);
    b.addEventListener("click", onClick);
    return b;
  };
  panels.dock.replaceChildren(status, tileNote, row);

  // The campaign game has the same menu and Back catch as the other play screens; the debug
  // standalone entry has no title to go back to, so neither.
  const help = run ? createHelp(ui, { lines: skinHelpLines() }) : null;
  const shell = createScreenShell(env, run ?? null, {
    menu:
      run && help && !run.standalone
        ? {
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
              menuItems({
                arc: run.arc,
                screen: "life",
                fightOver: false,
              }),
            on: {
              help: () => help.open(),
              ...runMenuActions(env, run, run.variant),
            },
          }
        : null,
    // The outcome card owns Escape once the game has been resolved.
    otherOpen: () => resolved,
    // Nothing is ever picked here, so Escape always goes to the menu.
    pick: () => false,
    helpOpen: () => help?.isOpen() ?? false,
    closeHelp: () => help?.close(),
    onPickCancel: () => {},
    onOther: () => {},
  });
  shell.own(view);
  shell.own(pieces);
  if (help) shell.own(help);
  shell.listen();

  const draw = (shown: readonly SkinTile[], pop: readonly number[] = []) =>
    pieces.show(shown, pop);

  /** Highlights the tile under the pointer when the player can play it, and clears it otherwise. */
  const highlight = (tile: number | null) => {
    lit = tile;
    const playable = tile !== null && canPlay(state, tile, busy);
    view.setHover(playable ? coordOf(board, tile) : null);
  };

  /** A click on Start leaves the cursor on the board but undrawn, until the first key. */
  const syncCursor = () =>
    view.setCursor(
      started && cursor.shown && lastInputWasKey() ? cursor.at : null,
    );

  /** The keyboard takes the board: the cursor shows, its tile is named and the pointer's highlight goes. */
  const showCursor = (next: BoardCursor = cursor) => {
    cursor = { ...next, shown: true };
    highlight(null);
    syncCursor();
    // While a move plays out `state` is the board before it, so the note would name the tile as it was.
    setItalicText(tileNote, busy ? "" : cursorLine(state, cursor.at));
  };

  /** The mouse or a finger takes the board. The cursor keeps its tile for the next arrow key. */
  const hideCursor = () => {
    cursor = { ...cursor, shown: false };
    syncCursor();
  };

  /** Focus on the board, with the cursor on `at`. */
  const focusBoard = (at: Coord = cursor.at) => {
    cursor = { ...cursor, at };
    stop?.focus();
    showCursor();
  };

  const play = (tile: number | null) => {
    if (!started || tile === null || !canPlay(state, tile, busy)) return;
    moves++;
    // The note's line (the Start cue, or the tile it named) no longer holds once a dot is placed.
    setItalicText(tileNote, "");
    animate(playMove(state, tile));
  };

  const campaignEnd = run
    ? {
        run,
        overlay: createOutcomeOverlay(
          ui,
          {
            onNext: () => shell.nextWeek(),
            onPlayAgain: () => {},
            onNewSeed: () => {},
            onReplay: () => {},
          },
          shell.signal,
        ),
      }
    : null;

  const end = () => {
    if (campaignEnd) {
      const { run, overlay } = campaignEnd;
      // The campaign is untouched until the game ends, and only once.
      if (resolved) return;
      resolved = true;
      run.resolveSkin(
        state.winner === "player" ? "cleared" : "notCleared",
        moves,
      );
      const result = run.campaign().result;
      if (result?.kind !== "skirmish")
        throw new Error("skin skirmish ended without a skirmish result");
      overlay.showSkirmish(result.outcome, outcomeExtraFor(run.campaign()));
      return;
    }
    const again = button(
      SKIN_PLAY_AGAIN,
      () =>
        env.go(skinReplay(req, skin.id, Math.floor(Math.random() * 1_000_000))),
      true,
    );
    row.replaceChildren(again);
    again.focus();
  };

  /** Plays a move out one beat at a time with input locked, then hands the turn on. */
  const animate = (step: SkinStep) => {
    busy = true;
    highlight(lit);
    setItalicText(status, statusLine(state, true));
    const frames = stepFrames(step);
    frames.forEach((f, k) =>
      shell.later(() => draw(f.tiles, f.pop), k * WAVE_MS),
    );
    shell.later(() => {
      state = step.state;
      setItalicText(status, statusLine(state));
      draw(state.tiles);
      if (state.winner !== null) {
        // The arrows still read the final board out.
        busy = false;
        highlight(null);
        end();
        return;
      }
      if (state.toMove === "germ") {
        shell.later(() => {
          const pick = chooseMove(state, req.tier, rng);
          rng = pick.rng;
          animate(playMove(state, pick.tile));
        }, REPLY_MS);
        return;
      }
      busy = false;
      highlight(lit);
    }, frames.length * WAVE_MS);
  };

  // Pointer events (not mouse) so touch works; the canvas must not pan or zoom on touch.
  canvas.style.touchAction = "none";
  shell.own(() => {
    canvas.style.touchAction = "";
  });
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
      if (!started || (cursor.shown && pointerAtRest(e))) return;
      hideCursor();
      highlight(pickAt(e));
    },
    { signal: shell.signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!started) return;
      hideCursor();
      const tile = pickAt(e);
      highlight(tile);
      play(tile);
    },
    { signal: shell.signal },
  );
  canvas.addEventListener(
    "pointerleave",
    () => {
      if (started) highlight(null);
    },
    { signal: shell.signal },
  );
  canvas.addEventListener(
    "focus",
    () => {
      if (started && lastInputWasKey()) showCursor();
    },
    { signal: shell.signal },
  );
  // The lung board's keys (battleScreen.ts): the arrows and Enter on the board, T from anywhere.
  window.addEventListener(
    "keydown",
    (e) => {
      if (!started || !boardKeysOn(e)) return;
      const onBoard = e.target === canvas;
      if (isArrow(e.key)) {
        if (!onBoard) return;
        e.preventDefault();
        if (!busy) showCursor(arrowCursor(cursor, e.key, board));
      } else if (e.key === "Enter" || e.key === " ") {
        if (!onBoard) return;
        e.preventDefault();
        if (e.repeat || busy) return;
        // A cursor the pointer hid comes back first.
        if (cursor.shown) play(tileId(board, cursor.at));
        else showCursor();
      } else if (e.key.toLowerCase() === "t" && !e.repeat && !busy) {
        const to = jumpTile(
          cursor.at,
          usefulTiles(state),
          e.shiftKey ? "previous" : "next",
        );
        if (to) focusBoard(to);
      }
    },
    { signal: shell.signal },
  );
  shell.own(onInputChange(syncCursor));
  // A card closed by key, whose way back is gone, leaves focus on the board and not on the page.
  shell.own(
    onBoardFreed(() => {
      if (started && lastInputWasKey() && focusLost()) focusBoard();
    }),
  );

  const intro = shell.own(createMenu(ui));
  intro.show({
    title: TITLE,
    paragraphs: [skinIntroParagraph(acnesName())],
    overBoard: { look: "Look at the board", show: "Show the rules" },
    buttons: [
      {
        label: "Start",
        primary: true,
        onClick: () => {
          intro.hide();
          started = true;
          // By key or by click, Enter right after Start plays the centre tile (#35).
          stop = shell.own(
            createBoardStop(canvas, ui, {
              label: SKIN_BOARD_LABEL,
              keys: SKIN_BOARD_KEYS_TEXT,
            }),
          );
          focusBoard();
          // The cursor's next step replaces this line, and a move clears it.
          setItalicText(
            tileNote,
            `${SKIN_START_CUE} ${cursorLine(state, cursor.at)}`,
          );
        },
      },
    ],
  });

  setItalicText(status, statusLine(state));
  draw(state.tiles);

  return {
    tick(dt) {
      view.tick(dt);
      pieces.tick(dt);
    },
    setStats: () => {},
    back: shell.menu ? () => shell.handleBack() : undefined,
    dispose: () => shell.dispose(),
  };
}
