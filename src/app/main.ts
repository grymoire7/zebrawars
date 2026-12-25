import * as THREE from "three";
import { takePieceIcons } from "../render/pieceIcons";
import { createScene } from "../render/scene";
import { battleFromLoadout } from "../sim/battle/setup";
import { PARAMS } from "../sim/params";
import { DEFAULT_SCENARIO, defaultSeedFor } from "../sim/scenarios";
import { getPanels, getUiRoot } from "../ui";
import { mountBattle } from "./battleScreen";
import { mountInterlude } from "./interludeScreen";
import { mountLife } from "./lifeScreen";
import { mountSkin } from "./skinScreen";
import { parseSkin } from "./skinModel";
import { createRun } from "./run";
import { afterPart, type PartAReadings } from "./tutorialModel";
import { arcById } from "./arcs";
import { initFacilitator } from "./facilitator";
import { epilogue, initEpilogue } from "./epilogue";
import { mountMenu } from "./menuScreens";
import { parseStart, screenAfterWeek } from "./arcModel";
import { planRoute, type RouteDeps } from "./router";
import {
  clearHeld,
  heldRun,
  holdRun,
  restoreHeld,
  saveHeldOnLeave,
} from "./heldRun";
import {
  DEFAULT_OPTIONS,
  loadoutFor,
  parseLoadoutParams,
} from "./loadoutOptions";
import { parseMode, type Screen, type ScreenRequest } from "./screen";
import { GUARD_STATE, shouldWarnOnLeave } from "./navGuardModel";
import { createHistoryGuard } from "./historyGuard";
import { applyCssTokens } from "../theme/palette";
import { createBoardBackdrop } from "../ui/titleScene";
import { createZoreoCorner } from "../ui/zoreoCorner";
import { createCoachSession } from "./coachStore";

applyCssTokens(document.documentElement);

createBoardBackdrop(document.getElementById("stage") as HTMLElement);
const canvas = document.getElementById("scene") as HTMLCanvasElement;
const ui = getUiRoot();
const panels = getPanels();
const corner = createZoreoCorner(
  document.getElementById("board") as HTMLElement,
);
const params = new URLSearchParams(window.location.search);
// Facilitator mode and the developer-start check are read once here and kept for the page session.
initFacilitator(params);
initEpilogue(params);

// Both screens share the battle board's footprint, so one camera framing serves them.
const extent = battleFromLoadout(
  loadoutFor(DEFAULT_SCENARIO, PARAMS.defaultSeed, parseLoadoutParams(params)),
).board;
// The coach bubble's band, while a fight shows it, is kept clear of the board.
const ctx = createScene(
  canvas,
  { width: extent.width, depth: extent.height },
  document.getElementById("coachBand") ?? undefined,
);

let screen: Screen | null = null;
let root: THREE.Scene | null = null;

let arcFightInPlay = false;
/** Arc 1: what part A ended on, kept in memory for part B's table. Nothing is stored. */
let partA: PartAReadings | undefined;
/** The coach's state (#106, #108): every fight shares it, and its seen marks and switch are stored. */
const coach = createCoachSession();

// Back during play: see createHistoryGuard.
const guard = createHistoryGuard(
  {
    state: () => window.history.state,
    push: () => window.history.pushState(GUARD_STATE, "", window.location.href),
    back: () => window.history.back(),
    forward: () => window.history.forward(),
    replace: (url) =>
      window.history.replaceState(window.history.state, "", url),
  },
  () => screen?.back?.(),
  new URL(window.location.href),
);
window.addEventListener("popstate", guard.onPopState);

// A phone may drop a hidden page without another word, so both are a last chance to save.
const onLeave = () => {
  screen?.leave?.();
  saveHeldOnLeave();
};
window.addEventListener("pagehide", onLeave);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") onLeave();
});

// A reload or tab close would lose the arc fight in play. It still asks about a held summer too (#72 removes it).
window.addEventListener("beforeunload", (e) => {
  if (shouldWarnOnLeave({ held: heldRun() !== null, arcFightInPlay })) {
    e.preventDefault();
    e.returnValue = "";
  }
});

/** Mounts the requested screen, then makes the history match it. */
function go(req: ScreenRequest) {
  mount(req);
  guard.sync(screen?.back !== undefined);
}

const routeDeps: RouteDeps = {
  heldRun,
  epilogueOn: () => epilogue.on,
  arcById,
};

/**
 * Tears down the current screen and mounts the requested one. The campaign loop drives this.
 * `planRoute` decides everything (the screen, the URL, the held run); this carries it out. The
 * order is: record a Continue, reset the arc flags, point Zoreo, dispose the old screen, set the
 * address, apply the held-run effect, then build the screen. The address is set before the screen
 * is built for every screen. The old code built some screens first, but the only mount-time read of
 * `window.location` is `mountBattle`'s (scenario, seed, loadout), and the plan only ever changes
 * `mode` before a battle, which it does not read, so the order is not observable.
 */
function mount(req: ScreenRequest) {
  let plan = planRoute(req, new URL(window.location.href), routeDeps);
  if (plan.kind === "advance") {
    // Effects on the run cannot be planned: record the Continue, then move the week on (the
    // skirmish was played and resolved; Next on its card is what is left). What follows depends
    // on the run after that, so it is planned now, once; screenAfterWeek never asks to advance.
    plan.run.resume(plan.target);
    plan.run.next();
    plan = planRoute(
      screenAfterWeek(plan.run),
      new URL(window.location.href),
      routeDeps,
    );
    if (plan.kind !== "mount") throw new Error("a week cannot advance twice");
  } else if (plan.continueUi) {
    // Logged on the run (a fight left mid-play restarts), so it is an effect and stays here.
    plan.continueUi.run.resume(plan.continueUi.target);
  }
  arcFightInPlay = plan.arcFightInPlay;
  if (plan.clearPartA) partA = undefined;
  corner.set(plan.gaze);
  screen?.dispose();
  if (root) ctx.scene.remove(root);
  root = new THREE.Scene();
  ctx.scene.add(root);
  const env = {
    canvas,
    camera: ctx.camera,
    mouth: corner.mouth,
    zoreo: corner,
    root,
    panels,
    ui,
    go,
    coach,
  };
  guard.setUrl(plan.url);
  const { held, screen: s } = plan;
  if (held.kind === "clear") clearHeld();
  else if (held.kind === "clearRun") clearHeld(held.run);
  // Before the fight builds its Key and coach bubble, which show them.
  if (s.kind === "battle" || s.kind === "arcFight")
    takePieceIcons(ctx.renderer);
  switch (s.kind) {
    case "menu":
      screen = mountMenu(env, s.req);
      return;
    case "life": {
      const run = "create" in s ? createRun(s.create) : s.run;
      if (held.kind === "hold") holdRun(run);
      screen = mountLife(env, run);
      return;
    }
    case "battle":
      screen = mountBattle(env, s.battle, s.run);
      return;
    case "arcFight": {
      // A single battle from a scenario, with the variant's residual kill chance (a scenario that
      // fixes its own, like tutorial-a, keeps it).
      const battle = battleFromLoadout(
        loadoutFor(s.scenario, defaultSeedFor(s.scenario), {
          ...DEFAULT_OPTIONS,
          residual: PARAMS.residualByVariant[s.variant],
        }),
      );
      const complete = () =>
        go({ mode: "arcComplete", arc: s.arc, variant: s.variant });
      const part = s.part;
      screen = mountBattle(
        env,
        battle,
        undefined,
        part === undefined
          ? {
              label: "Finish",
              arc: s.arc,
              variant: s.variant,
              onDone: complete,
            }
          : {
              label: "Finish",
              arc: s.arc,
              variant: s.variant,
              part,
              before: part === "b" ? partA : undefined,
              onReadings: (readings) => {
                partA = readings;
              },
              onDone: () => {
                const next = afterPart(part);
                if (next === "complete") complete();
                else
                  // Tutorial-only hop: carries no difficulty on purpose.
                  go({
                    mode: "arcPlay",
                    arc: s.arc,
                    variant: s.variant,
                    part: next,
                  });
              },
            },
      );
      return;
    }
    case "skin":
      screen = mountSkin(env, s.req);
      return;
    case "skinWeek":
      screen = mountSkin(
        env,
        { mode: "skin", boardId: s.boardId, tier: s.tier, seed: s.seed },
        s.run,
      );
      return;
    case "interlude":
      screen = mountInterlude(env, s.run, s.mode);
      return;
  }
}
// Before the first route, so the title can offer Continue.
restoreHeld();
const start = parseStart(params);
if (start.kind === "title") go({ mode: "title" });
else if (start.kind === "arcs") go({ mode: "arcs", variant: start.variant });
else if (start.kind === "arc")
  go({
    mode: "arcPlay",
    arc: start.arc,
    variant: start.variant,
    part: start.part,
    difficulty: start.difficulty,
  });
else {
  const first = parseMode(params);
  go(
    first === "campaign"
      ? { mode: "campaign" }
      : first === "skin"
        ? { mode: "skin", ...parseSkin(params) }
        : { mode: first },
  );
}

let last = performance.now();
let statFrames = 0;
let statTime = 0;
let statMax = 0;
function frame(now: number = performance.now()) {
  const raw = now - last;
  last = now;
  statFrames++;
  statTime += raw;
  statMax = Math.max(statMax, raw);
  if (statTime >= 500) {
    const ms = statTime / statFrames;
    screen?.setStats(
      `${Math.round(1000 / ms)} fps  ${ms.toFixed(1)} ms (max ${statMax.toFixed(1)})`,
    );
    statFrames = 0;
    statTime = 0;
    statMax = 0;
  }
  screen?.tick(Math.min(raw / 1000, 0.1));
  ctx.render();
  requestAnimationFrame(frame);
}
frame();
