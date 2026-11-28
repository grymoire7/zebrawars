import { calm } from "../render/motion";
import { acnesName, acnesShort } from "../sim/organisms";
import { PARAMS } from "../sim/params";
import { rngFromSeed } from "../sim/rng";
import { SKIN_SIZE, boardById, pickBoard } from "../sim/skin/boards";
import { chooseMove } from "../sim/skin/bots";
import {
  newGame,
  playMove,
  type SkinState,
  type SkinStep,
  type SkinTile,
} from "../sim/skin/rules";
import { createMenu, type MenuModel } from "../ui/menu";
import type { Screen, ScreenEnv, ScreenRequest } from "./screen";
import {
  canPlay,
  statusLine,
  stepFrames,
  tileLabel,
  tileMark,
  tileView,
  type TileView,
} from "./skinModel";

/** One wave of spreading on screen. */
const WAVE_MS = 250;
/** The beat before the germ replies. */
const REPLY_MS = 450;

const TILE_BASE =
  "box-sizing:border-box;min-width:44px;min-height:44px;aspect-ratio:1;padding:0;margin:0;" +
  "display:flex;align-items:center;justify-content:center;font:700 17px system-ui,sans-serif;";

// Each side has its own shape and border as well as its colour, so the sides read in grayscale too.
const TILE_LOOK: Record<TileView["kind"], string> = {
  empty:
    "background:var(--zw-surface);color:var(--zw-text);border:2px solid var(--zw-line-strong);border-radius:8px;cursor:pointer;",
  player:
    "background:var(--zw-swarm);color:var(--zw-bg);border:3px solid var(--zw-white);border-radius:8px;cursor:pointer;",
  germ: "background:var(--zw-heat);color:var(--zw-heat-ink);border:3px dashed var(--zw-heat-ink);border-radius:50%;cursor:default;",
  blocked:
    "background:var(--zw-tissue-damaged);color:var(--zw-tissue);border:2px solid transparent;border-radius:4px;cursor:default;",
};

const TITLE = "Skin skirmish";

/** The skin skirmish: a 5x5 territory game against a few cells of C. acnes, on a card over the title scene. */
export function mountSkin(
  env: ScreenEnv,
  req: Extract<ScreenRequest, { mode: "skin" }>,
): Screen {
  const seed = req.seed ?? PARAMS.defaultSeed;
  const board = req.boardId ? boardById(req.boardId) : pickBoard(seed);
  let state: SkinState = newGame(board);
  let rng = rngFromSeed(seed);
  let busy = false;
  let disposed = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const body = document.createElement("div");
  body.style.cssText = "display:flex;flex-direction:column;gap:10px;";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.style.cssText =
    "margin:0;font:700 18px system-ui,sans-serif;text-align:center;min-height:1.4em;";
  const grid = document.createElement("div");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "The skin");
  grid.style.cssText =
    `display:grid;grid-template-columns:repeat(${SKIN_SIZE},minmax(44px,1fr));gap:6px;` +
    "width:100%;max-width:330px;margin:0 auto;";
  const legend = document.createElement("p");
  legend.style.cssText =
    "margin:0;font-size:14px;text-align:center;color:var(--zw-text-muted);";
  legend.textContent = `+ your neutrophils · × ${acnesShort()} · ■ inflamed, no one can play there`;
  body.append(status, grid, legend);

  const tiles: HTMLButtonElement[] = [];
  for (let i = 0; i < SKIN_SIZE * SKIN_SIZE; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", () => {
      if (!canPlay(state, i, busy)) return;
      animate(playMove(state, i));
    });
    tiles.push(b);
    grid.append(b);
  }

  const draw = (shown: readonly SkinTile[], pop: readonly number[] = []) => {
    const view: SkinState = { ...state, tiles: shown };
    tiles.forEach((b, i) => {
      const v = tileView(view, i);
      b.style.cssText = TILE_BASE + TILE_LOOK[v.kind];
      b.textContent = tileMark(v);
      b.setAttribute("aria-label", tileLabel(v, i));
      b.setAttribute("aria-disabled", String(!canPlay(view, i, busy)));
    });
    if (calm()) return;
    for (const i of pop)
      tiles[i].animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.18)" },
          { transform: "scale(1)" },
        ],
        { duration: 200, easing: "ease-out" },
      );
  };

  const menu = createMenu(env.ui);
  const card = (end: boolean): MenuModel => ({
    title: TITLE,
    paragraphs: end
      ? []
      : [
          `Your neutrophils against ${acnesName()}. You go first: tap an empty tile or one of yours to add a dot. ` +
            "A tile with more dots than open neighbors bursts, sends one dot to each, and takes them over. " +
            "Hold every open tile to win.",
        ],
    body,
    scene: { wordmark: false },
    // On a phone the grid is the game, so the card starts near the top rather than under the scene.
    tight: true,
    // The end card lands on "Play again", so a phone does not scroll back up to the card's top.
    focusFirstButton: end,
    buttons: end
      ? [
          {
            label: "Play again",
            primary: true,
            onClick: () =>
              env.go({ ...req, seed: Math.floor(Math.random() * 1_000_000) }),
          },
          { label: "Title", onClick: () => env.go({ mode: "title" }) },
        ]
      : [],
  });

  /** Plays a move out one beat at a time with input locked, then hands the turn on. */
  const animate = (step: SkinStep) => {
    busy = true;
    status.textContent = statusLine(state, true);
    const frames = stepFrames(state, step);
    frames.forEach((f, k) => later(k * WAVE_MS, () => draw(f.tiles, f.pop)));
    later(frames.length * WAVE_MS, () => {
      state = step.state;
      status.textContent = statusLine(state);
      if (state.winner !== null) {
        draw(state.tiles);
        menu.show(card(true));
        return;
      }
      if (state.toMove === "germ") {
        draw(state.tiles);
        later(REPLY_MS, () => {
          const pick = chooseMove(state, req.tier, rng);
          rng = pick.rng;
          animate(playMove(state, pick.tile));
        });
        return;
      }
      busy = false;
      draw(state.tiles);
    });
  };

  status.textContent = statusLine(state);
  draw(state.tiles);
  menu.show(card(false));

  return {
    tick: () => {},
    setStats: () => {},
    dispose() {
      disposed = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      menu.dispose();
      env.ui.replaceChildren();
    },
  };
}
