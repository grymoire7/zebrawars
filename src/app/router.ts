import type { SkinTier } from "../sim/skin/bots";
import type { BattleState } from "../sim/types";
import type { ScenarioName } from "../sim/scenarios";
import { DEBUG_KEYS, resumeTarget, type ResumeTarget } from "./arcModel";
import type { ArcDef, ArcId, VariantId } from "./arcs";
import type { Run, RunOptions } from "./run";
import { runOptionsFromQuery } from "./runOptions";
import type { ScreenRequest } from "./screen";
import type { TutorialPart } from "./tutorialModel";
import { gazeFor, screenKindFor, type Gaze } from "./zoreoModel";

// Pure routing: what a screen request does, as data. `main.ts` executes it. Nothing here touches
// `window`, `document` or three; the URL arrives as a `URL` and leaves as one.

type Req<M extends ScreenRequest["mode"]> = Extract<ScreenRequest, { mode: M }>;
export type MenuRequest = Req<"title" | "arcs" | "arcComplete" | "arcIntro">;
export type InterludeMode = "summary" | "epilogue";

/** The one screen to build, with the facts its builder needs. */
export type RouteScreen =
  | { kind: "menu"; req: MenuRequest }
  /** A life screen: for a run already made, or one to create from these options. */
  | { kind: "life"; run: Run }
  | { kind: "life"; create: RunOptions }
  | { kind: "battle"; battle: BattleState | undefined; run: Run | undefined }
  /** An arc's fight: both tutorial parts (`part` set) and a single-fight arc (`part` absent). */
  | {
      kind: "arcFight";
      arc: ArcId;
      variant: VariantId;
      scenario: ScenarioName;
      part?: TutorialPart;
    }
  | { kind: "skin"; req: Req<"skin"> }
  | {
      kind: "skinWeek";
      run: Run;
      boardId: string | null;
      tier: SkinTier;
      seed: number | null;
    }
  | { kind: "interlude"; run: Run; mode: InterludeMode };

/** What happens to the held run: nothing, hold the run this plan creates, clear all, or clear one. */
export type HeldEffect =
  | { kind: "keep" }
  | { kind: "hold" }
  | { kind: "clear" }
  | { kind: "clearRun"; run: Run };

/** Mount `screen` at `url`. Every field is the final word: redirect chains are already resolved. */
export interface RoutePlan {
  kind: "mount";
  screen: RouteScreen;
  url: URL;
  held: HeldEffect;
  /** True only while an arc fight is on screen. */
  arcFightInPlay: boolean;
  /** Forget what part A ended on (the tutorial's intro, part A, or no part). */
  clearPartA: boolean;
  /** Where Zoreo looks, from the final screen. */
  gaze: Gaze | null;
  /**
   * Continue only: the executor first records `run.resume(target)`. That writes to the run's log
   * (and restarts a fight left mid-play), so it is an effect and cannot be planned away.
   */
  continueUi?: { run: Run; target: ResumeTarget };
}

/**
 * Continue on a resolved skirmish with nothing to show. The executor records the continue,
 * calls `run.next()` (an effect on the run), then plans `screenAfterWeek(run)` with `planRoute`,
 * which yields a life or summary mount plan, never another advance.
 */
export interface AdvancePlan {
  kind: "advance";
  run: Run;
  target: "nextWeek";
}

export interface RouteDeps {
  /** The held run, if any (read only; holding and clearing are the executor's). */
  heldRun: () => Run | null;
  epilogueOn: () => boolean;
  arcById: (id: ArcId) => ArcDef;
}

type Plain = Exclude<ScreenRequest, { mode: "continue" }>;

/** What a menu drops from the address: every debug lever, plus the arc, skin and event picks. */
const MENU_STRIPPED_KEYS: readonly string[] = [
  ...DEBUG_KEYS,
  "variant",
  "arc",
  "part",
  "board",
  "tier",
  "event",
];

export function planRoute(
  req: ScreenRequest,
  current: URL,
  deps: RouteDeps,
): RoutePlan | AdvancePlan {
  if (req.mode !== "continue") return plan(req, current, deps);
  // A held summer picks up where the campaign was left: a week as it was, a fight from turn 1.
  const run = deps.heldRun();
  if (!run) return plan({ mode: "title" }, current, deps);
  const target = resumeTarget(run.campaign());
  // The skirmish was played and resolved; Next on its card is what is left.
  if (target === "nextWeek") return { kind: "advance", run, target };
  // A held skirmish remounts its skin game, on the board and seed the campaign holds.
  const to: Plain =
    target === "skin" ? { mode: "skinWeek", run } : { mode: target, run };
  return { ...plan(to, current, deps), continueUi: { run, target } };
}

function plan(req: Plain, current: URL, deps: RouteDeps): RoutePlan {
  // With the epilogue hidden it cannot be reached, whoever asks.
  if (req.mode === "epilogue" && !deps.epilogueOn())
    return plan({ mode: "summary", run: req.run }, current, deps);
  const url = new URL(current);
  const setMode = (m: string | null) => {
    if (m) url.searchParams.set("mode", m);
    else url.searchParams.delete("mode");
  };
  const done = (
    screen: RouteScreen,
    o: Partial<Pick<RoutePlan, "held" | "arcFightInPlay" | "clearPartA">> = {},
  ): RoutePlan => ({
    kind: "mount",
    screen,
    url,
    held: { kind: "keep" },
    arcFightInPlay: false,
    clearPartA: false,
    gaze: gazeFor(screenKindFor(req, (a) => deps.arcById(a).play.kind)),
    ...o,
  });

  switch (req.mode) {
    case "title":
    case "arcs":
    case "arcComplete":
    case "arcIntro":
      // Menus are not a debug start: reloading one lands on the title, and no debug lever
      // (?difficulty, ?med and the rest) or event pick reaches a run started from the menu.
      for (const k of MENU_STRIPPED_KEYS) url.searchParams.delete(k);
      return done({ kind: "menu", req });
    case "arcPlay": {
      setMode(null);
      const arc = deps.arcById(req.arc);
      if (arc.play.kind === "campaign") {
        if (!req.introSeen)
          return plan(
            {
              mode: "arcIntro",
              arc: arc.id,
              variant: req.variant,
              seed: req.seed,
              difficulty: req.difficulty,
            },
            url,
            deps,
          );
        // Arc play is held for Continue; a new summer replaces the one held.
        return done(
          {
            kind: "life",
            create: runOptionsFromQuery(url.searchParams, {
              seed: req.seed,
              variant: req.variant,
              arc: arc.id,
              difficulty: req.difficulty,
              standalone: false,
            }),
          },
          { held: { kind: "hold" } },
        );
      }
      if (arc.play.kind === "tutorial") {
        // Only a part A played in this run feeds part B: the intro, or starting at B, forgets it.
        const clearPartA = req.part !== "b";
        if (!req.part)
          // Tutorial-only hop: carries no difficulty on purpose.
          return {
            ...plan(
              { mode: "arcIntro", arc: arc.id, variant: req.variant },
              url,
              deps,
            ),
            clearPartA,
          };
        return done(
          {
            kind: "arcFight",
            arc: arc.id,
            variant: req.variant,
            scenario: req.part === "a" ? arc.play.partA : arc.play.partB,
            part: req.part,
          },
          { arcFightInPlay: true, clearPartA },
        );
      }
      return done(
        {
          kind: "arcFight",
          arc: arc.id,
          variant: req.variant,
          scenario: arc.play.scenario,
        },
        { arcFightInPlay: true },
      );
    }
    case "skin":
      // A debug start like ?mode=battle; a replay's fresh seed goes in the address so a reload keeps it.
      setMode("skin");
      if (req.seed !== null) url.searchParams.set("seed", String(req.seed));
      // So is the board it skips, or the reload would pick from all the boards.
      if (req.lastBoardId) url.searchParams.set("lastBoard", req.lastBoardId);
      else url.searchParams.delete("lastBoard");
      return done({ kind: "skin", req });
    case "campaign":
      if (req.seed !== undefined)
        url.searchParams.set("seed", String(req.seed));
      if (req.variant !== undefined)
        url.searchParams.set("variant", req.variant);
      {
        // The options are read before mode is dropped, as the old newRun read them; mode is not one.
        const create = runOptionsFromQuery(url.searchParams, {
          seed: req.seed,
          variant: req.variant,
          standalone: false,
        });
        setMode(null);
        return done({ kind: "life", create }, { held: { kind: "clear" } });
      }
    case "skinWeek": {
      // Played for the run in progress, so no debug query goes in the address.
      setMode(null);
      const week = req.run.campaign().skin;
      if (!week)
        throw new Error("skinWeek mounted without a skin week in the campaign");
      const { boardId, tier, seed } = week;
      return done({ kind: "skinWeek", run: req.run, boardId, tier, seed });
    }
    case "life":
      if (req.run) {
        setMode(req.run.standalone ? "life" : null);
        return done({ kind: "life", run: req.run });
      }
      setMode("life");
      return done(
        {
          kind: "life",
          create: runOptionsFromQuery(current.searchParams, {
            standalone: true,
          }),
        },
        { held: { kind: "clear" } },
      );
    case "battle":
      // Only arc play is held; the debug entries start runs that Continue never offers.
      setMode(req.run ? null : "battle");
      return done(
        { kind: "battle", battle: req.battle, run: req.run },
        req.run ? {} : { held: { kind: "clear" } },
      );
    case "summary":
      setMode(null);
      return done(
        { kind: "interlude", run: req.run, mode: req.mode },
        { held: { kind: "clearRun", run: req.run } },
      );
    case "epilogue":
      setMode(null);
      return done({ kind: "interlude", run: req.run, mode: req.mode });
  }
}
