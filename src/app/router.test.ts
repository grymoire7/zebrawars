import { describe, expect, it } from "vitest";
import type { Campaign } from "../sim/campaign";
import { DEFAULT_SCENARIO } from "../sim/scenarios";
import { arcById, type ArcDef, type ArcId } from "./arcs";
import { runOptionsFromQuery } from "./runOptions";
import { createRun, type Run } from "./run";
import {
  planRoute,
  type AdvancePlan,
  type RouteDeps,
  type RoutePlan,
} from "./router";
import type { ScreenRequest } from "./screen";

const JUNK = "scenario=x&still=1&med=0.5&week=2&event=none";
const urlOf = (q: string) => new URL(`http://zebra.test/play/?${q}`);
/** What a menu leaves of JUNK: the page-wide flag, every debug lever gone. */
const JUNK_AFTER_MENU = { still: "1" };

const deps = (o: Partial<RouteDeps> = {}): RouteDeps => ({
  heldRun: () => null,
  epilogueOn: () => true,
  arcById,
  ...o,
});

const mountPlan = (
  req: ScreenRequest,
  q = JUNK,
  d: RouteDeps = deps(),
): RoutePlan => {
  const p = planRoute(req, urlOf(q), d);
  if (p.kind !== "mount") throw new Error(`expected a mount plan: ${p.kind}`);
  return p;
};
const params = (p: RoutePlan) => Object.fromEntries(p.url.searchParams);

/** A run whose campaign is in the given mode, enough for resumeTarget. */
const runIn = (c: Partial<Campaign>): Run =>
  ({ campaign: () => c }) as unknown as Run;

describe("planRoute: menus", () => {
  const menus: ScreenRequest[] = [
    { mode: "title" },
    { mode: "arcs", variant: "xl" },
    { mode: "arcComplete", arc: "tutorial", variant: "ar" },
    { mode: "arcIntro", arc: "summer", variant: "xl", seed: 3 },
  ];
  for (const req of menus) {
    it(`${req.mode} mounts the menu, strips debug params, keeps the rest`, () => {
      const p = mountPlan(
        req,
        `${JUNK}&mode=life&seed=9&variant=ar&arc=summer&part=a&board=b&tier=2` +
          `&difficulty=harder&goal=10&reservoirs=staph:3&doctor=1&residual=0.2` +
          `&facilitator=1&epilogue=0`,
      );
      expect(p.screen).toEqual({ kind: "menu", req });
      expect(params(p)).toEqual({
        ...JUNK_AFTER_MENU,
        facilitator: "1",
        epilogue: "0",
      });
      expect(p.held).toEqual({ kind: "keep" });
      expect(p.arcFightInPlay).toBe(false);
      expect(p.clearPartA).toBe(false);
      expect(p.gaze).toBeNull();
      expect(p.continueUi).toBeUndefined();
    });
  }

  it("a debug ?difficulty=harder does not reach the standard arc picked from the menu", () => {
    const picker = mountPlan(
      { mode: "arcs", variant: "xl" },
      "mode=campaign&difficulty=harder",
    );
    const p = planRoute(
      { mode: "arcPlay", arc: "summer", variant: "xl", introSeen: true },
      picker.url,
      deps(),
    );
    if (
      p.kind !== "mount" ||
      p.screen.kind !== "life" ||
      !("create" in p.screen)
    )
      throw new Error("expected a created life");
    expect(p.screen.create.difficulty).toBeUndefined();
  });
});

describe("planRoute: arcPlay", () => {
  it("a campaign arc without introSeen hops to the intro, carrying everything", () => {
    const p = mountPlan(
      {
        mode: "arcPlay",
        arc: "summer",
        variant: "ar",
        seed: 4,
        difficulty: "harder",
      },
      `${JUNK}&mode=life&seed=9`,
    );
    expect(p.screen).toEqual({
      kind: "menu",
      req: {
        mode: "arcIntro",
        arc: "summer",
        variant: "ar",
        seed: 4,
        difficulty: "harder",
      },
    });
    expect(params(p)).toEqual(JUNK_AFTER_MENU);
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.clearPartA).toBe(false);
    expect(p.arcFightInPlay).toBe(false);
  });

  it("a campaign arc with introSeen creates and holds a run, and drops mode only", () => {
    const p = mountPlan(
      {
        mode: "arcPlay",
        arc: "summer",
        variant: "ar",
        seed: 4,
        difficulty: "harder",
        introSeen: true,
      },
      `${JUNK}&mode=life&seed=9&variant=xl&board=b`,
    );
    const q = urlOf(`${JUNK}&seed=9&variant=xl&board=b`).searchParams;
    expect(p.screen).toEqual({
      kind: "life",
      create: runOptionsFromQuery(q, {
        seed: 4,
        variant: "ar",
        arc: "summer",
        difficulty: "harder",
        standalone: false,
      }),
    });
    expect(
      p.screen.kind === "life" && "create" in p.screen && p.screen.create.seed,
    ).toBe(4);
    expect(p.held).toEqual({ kind: "hold" });
    expect(params(p)).toEqual(Object.fromEntries(q));
    expect(p.gaze).toBe("panel");
    expect(p.arcFightInPlay).toBe(false);
    expect(p.clearPartA).toBe(false);
  });

  it("reads the same options from the URL it leaves behind as from the one it was given", () => {
    const given = urlOf(
      `${JUNK}&mode=life&seed=9&variant=xl&difficulty=harder`,
    );
    const p = planRoute(
      { mode: "arcPlay", arc: "summer", variant: "ar", introSeen: true },
      given,
      deps(),
    );
    if (
      p.kind !== "mount" ||
      p.screen.kind !== "life" ||
      !("create" in p.screen)
    )
      throw new Error("expected a created life");
    expect(p.screen.create).toEqual(
      runOptionsFromQuery(p.url.searchParams, {
        variant: "ar",
        arc: "summer",
        standalone: false,
      }),
    );
  });

  it("the tutorial with no part hops to the intro without a difficulty and forgets part A", () => {
    const p = mountPlan(
      { mode: "arcPlay", arc: "tutorial", variant: "xl" },
      `${JUNK}&mode=battle&part=a`,
    );
    expect(p.screen).toEqual({
      kind: "menu",
      req: { mode: "arcIntro", arc: "tutorial", variant: "xl" },
    });
    expect(p.clearPartA).toBe(true);
    expect(p.arcFightInPlay).toBe(false);
    expect(p.gaze).toBeNull();
    expect(params(p)).toEqual(JUNK_AFTER_MENU);
  });

  it("tutorial part A is an arc fight and forgets part A", () => {
    const play = arcById("tutorial").play;
    if (play.kind !== "tutorial") throw new Error("arc 1 is a tutorial");
    const p = mountPlan(
      { mode: "arcPlay", arc: "tutorial", variant: "ar", part: "a" },
      `${JUNK}&mode=battle`,
    );
    expect(p.screen).toEqual({
      kind: "arcFight",
      arc: "tutorial",
      variant: "ar",
      scenario: play.partA,
      part: "a",
    });
    expect(p.arcFightInPlay).toBe(true);
    expect(p.clearPartA).toBe(true);
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.gaze).toBe("board");
    expect(params(p)).toEqual(Object.fromEntries(urlOf(JUNK).searchParams));
  });

  it("tutorial part B keeps part A", () => {
    const play = arcById("tutorial").play;
    if (play.kind !== "tutorial") throw new Error("arc 1 is a tutorial");
    const p = mountPlan({
      mode: "arcPlay",
      arc: "tutorial",
      variant: "xl",
      part: "b",
    });
    expect(p.screen).toEqual({
      kind: "arcFight",
      arc: "tutorial",
      variant: "xl",
      scenario: play.partB,
      part: "b",
    });
    expect(p.arcFightInPlay).toBe(true);
    expect(p.clearPartA).toBe(false);
  });

  it("a single-fight arc is an arc fight that leaves part A alone", () => {
    // No shipped arc is a single fight, so look one up through a stand-in.
    const single = (id: ArcId): ArcDef => ({
      ...arcById(id),
      play: { kind: "battle", scenario: DEFAULT_SCENARIO },
    });
    const p = mountPlan(
      { mode: "arcPlay", arc: "summer", variant: "ar" },
      `${JUNK}&mode=life`,
      deps({ arcById: single }),
    );
    expect(p.screen).toEqual({
      kind: "arcFight",
      arc: "summer",
      variant: "ar",
      scenario: DEFAULT_SCENARIO,
    });
    expect(p.arcFightInPlay).toBe(true);
    expect(p.clearPartA).toBe(false);
    expect(p.gaze).toBe("board");
    expect(params(p)).toEqual(Object.fromEntries(urlOf(JUNK).searchParams));
  });
});

describe("planRoute: skin", () => {
  it("sets mode=skin and a given seed", () => {
    const req: ScreenRequest = {
      mode: "skin",
      boardId: "b1",
      tier: "easy" as never,
      seed: 77,
    };
    const p = mountPlan(req, `${JUNK}&mode=battle&seed=1`);
    expect(p.screen).toEqual({ kind: "skin", req });
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      mode: "skin",
      seed: "77",
    });
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.gaze).toBe("board");
    expect(p.arcFightInPlay).toBe(false);
  });
  it("leaves the seed alone when null", () => {
    const req: ScreenRequest = {
      mode: "skin",
      boardId: null,
      tier: "easy" as never,
      seed: null,
    };
    const p = mountPlan(req, `${JUNK}&seed=5`);
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      mode: "skin",
      seed: "5",
    });
    expect(mountPlan(req, JUNK).url.searchParams.has("seed")).toBe(false);
  });
  it("writes the board just played as lastBoard, and clears a stale one", () => {
    const fresh: ScreenRequest = {
      mode: "skin",
      boardId: null,
      tier: "easy" as never,
      seed: 9,
    };
    const req: ScreenRequest = { ...fresh, lastBoardId: "b2" };
    expect(params(mountPlan(req, JUNK)).lastBoard).toBe("b2");
    expect(
      mountPlan(fresh, `${JUNK}&lastBoard=b2`).url.searchParams.has(
        "lastBoard",
      ),
    ).toBe(false);
  });
});

describe("planRoute: campaign", () => {
  it("keeps the held run, sets seed and variant, drops mode, and creates a run", () => {
    const p = mountPlan(
      { mode: "campaign", seed: 8, variant: "ar" },
      `${JUNK}&mode=campaign&seed=1&variant=xl`,
    );
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      seed: "8",
      variant: "ar",
    });
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.screen).toEqual({
      kind: "life",
      create: runOptionsFromQuery(p.url.searchParams, {
        seed: 8,
        variant: "ar",
        standalone: false,
      }),
    });
    expect(p.gaze).toBe("panel");
    expect(p.arcFightInPlay).toBe(false);
    expect(p.clearPartA).toBe(false);
  });
  it("without seed or variant leaves the URL's own", () => {
    const p = mountPlan(
      { mode: "campaign" },
      `${JUNK}&mode=campaign&seed=6&variant=ar`,
    );
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      seed: "6",
      variant: "ar",
    });
    expect(p.screen).toEqual({
      kind: "life",
      create: runOptionsFromQuery(
        urlOf(`${JUNK}&seed=6&variant=ar`).searchParams,
        { standalone: false },
      ),
    });
  });
  it("options equal what the old newRun read from the edited URL (mode in place)", () => {
    const given = urlOf(
      `${JUNK}&mode=campaign&seed=1&variant=xl&goal=10&reservoirs=staph:3`,
    );
    const p = planRoute(
      { mode: "campaign", seed: 8, variant: "ar" },
      given,
      deps(),
    );
    const old = new URL(given);
    old.searchParams.set("seed", "8");
    old.searchParams.set("variant", "ar");
    if (
      p.kind !== "mount" ||
      p.screen.kind !== "life" ||
      !("create" in p.screen)
    )
      throw new Error("expected a created life");
    expect(p.screen.create).toEqual(
      runOptionsFromQuery(old.searchParams, {
        seed: 8,
        variant: "ar",
        standalone: false,
      }),
    );
  });
});

describe("planRoute: runs in progress", () => {
  const run = createRun({ seed: 3 });
  it("skinWeek reads the week's skin game and drops mode", () => {
    const skinRun = runIn({
      mode: "skin",
      skin: { boardId: "b2", tier: "easy" as never, seed: 12 } as never,
    });
    const p = mountPlan(
      { mode: "skinWeek", run: skinRun },
      `${JUNK}&mode=skin&seed=3`,
    );
    expect(p.screen).toEqual({
      kind: "skinWeek",
      run: skinRun,
      boardId: "b2",
      tier: "easy",
      seed: 12,
    });
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      seed: "3",
    });
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.gaze).toBe("board");
  });
  it("skinWeek without a skin week is an error", () => {
    expect(() =>
      planRoute(
        { mode: "skinWeek", run: runIn({ mode: "skin" }) },
        urlOf(JUNK),
        deps(),
      ),
    ).toThrow(/skin week/);
  });
  it("life with a run drops mode and keeps the held run", () => {
    const p = mountPlan({ mode: "life", run }, `${JUNK}&mode=life`);
    expect(p.screen).toEqual({ kind: "life", run });
    expect(params(p)).toEqual(Object.fromEntries(urlOf(JUNK).searchParams));
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.gaze).toBe("panel");
  });
  it("life with a standalone run keeps mode=life, as the old mount did", () => {
    const solo = createRun({ seed: 3, standalone: true });
    const p = mountPlan({ mode: "life", run: solo }, JUNK);
    expect(p.screen).toEqual({ kind: "life", run: solo });
    expect(params(p).mode).toBe("life");
  });
  it("standalone life keeps the held run, creates a standalone run and sets mode=life", () => {
    const given = urlOf(`${JUNK}&seed=5&variant=ar&mode=life`);
    const p = planRoute({ mode: "life" }, given, deps());
    if (p.kind !== "mount") throw new Error("mount");
    expect(p.screen).toEqual({
      kind: "life",
      create: runOptionsFromQuery(given.searchParams, { standalone: true }),
    });
    // Options are the same with or without mode in the query.
    expect(p.screen).toEqual({
      kind: "life",
      create: runOptionsFromQuery(
        urlOf(`${JUNK}&seed=5&variant=ar`).searchParams,
        { standalone: true },
      ),
    });
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      seed: "5",
      variant: "ar",
      mode: "life",
    });
    expect(p.held).toEqual({ kind: "keep" });
  });
  it("battle with a run drops mode and keeps the held run", () => {
    const p = mountPlan({ mode: "battle", run }, `${JUNK}&mode=battle`);
    expect(p.screen).toEqual({ kind: "battle", battle: undefined, run });
    expect(params(p)).toEqual(Object.fromEntries(urlOf(JUNK).searchParams));
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.gaze).toBe("board");
    expect(p.arcFightInPlay).toBe(false);
  });
  it("battle without a run sets mode=battle and keeps the held run", () => {
    const p = mountPlan({ mode: "battle" }, JUNK);
    expect(p.screen).toEqual({
      kind: "battle",
      battle: undefined,
      run: undefined,
    });
    expect(params(p)).toEqual({
      ...Object.fromEntries(urlOf(JUNK).searchParams),
      mode: "battle",
    });
    expect(p.held).toEqual({ kind: "keep" });
  });
  for (const mode of ["summary", "epilogue"] as const) {
    it(`${mode} mounts the interlude and drops mode`, () => {
      const p = mountPlan({ mode, run }, `${JUNK}&mode=life`);
      expect(p.screen).toEqual({ kind: "interlude", run, mode });
      expect(params(p)).toEqual(Object.fromEntries(urlOf(JUNK).searchParams));
      expect(p.held).toEqual(
        mode === "summary" ? { kind: "clearRun", run } : { kind: "keep" },
      );
      expect(p.gaze).toBeNull();
      expect(p.arcFightInPlay).toBe(false);
    });
  }
  it("a hidden epilogue ends in the summary, which clears its run", () => {
    const p = mountPlan(
      { mode: "epilogue", run },
      `${JUNK}&mode=life`,
      deps({ epilogueOn: () => false }),
    );
    expect(p.screen).toEqual({ kind: "interlude", run, mode: "summary" });
    expect(p.held).toEqual({ kind: "clearRun", run });
    expect(p.gaze).toBeNull();
  });
});

describe("planRoute: continue", () => {
  it("with no held run is the title", () => {
    const p = mountPlan({ mode: "continue" }, `${JUNK}&mode=life&seed=2`);
    expect(p.screen).toEqual({ kind: "menu", req: { mode: "title" } });
    expect(p.continueUi).toBeUndefined();
    expect(params(p)).toEqual(JUNK_AFTER_MENU);
  });
  const held = (c: Partial<Campaign>) => {
    const run = runIn(c);
    return { run, d: deps({ heldRun: () => run }) };
  };
  it("a life week resumes in life", () => {
    const { run, d } = held({ mode: "life" });
    const p = mountPlan({ mode: "continue" }, `${JUNK}&mode=life`, d);
    expect(p.screen).toEqual({ kind: "life", run });
    expect(p.continueUi).toEqual({ run, target: "life" });
    expect(p.held).toEqual({ kind: "keep" });
    expect(p.gaze).toBe("panel");
  });
  it("a held fight resumes in battle", () => {
    const { run, d } = held({ mode: "battle" });
    const p = mountPlan({ mode: "continue" }, JUNK, d);
    expect(p.screen).toEqual({ kind: "battle", battle: undefined, run });
    expect(p.continueUi).toEqual({ run, target: "battle" });
    expect(p.gaze).toBe("board");
  });
  it("an outcome with a lung fight to show resumes in battle", () => {
    const { run, d } = held({
      mode: "outcome",
      result: { kind: "skirmish", outcome: { game: "lung" } } as never,
    });
    const p = mountPlan({ mode: "continue" }, JUNK, d);
    expect(p.screen).toEqual({ kind: "battle", battle: undefined, run });
    expect(p.continueUi).toEqual({ run, target: "battle" });
  });
  it("a held skirmish resumes as the week's skin game", () => {
    const { run, d } = held({
      mode: "skin",
      skin: { boardId: null, tier: "easy" as never, seed: 4 } as never,
    });
    const p = mountPlan({ mode: "continue" }, `${JUNK}&mode=skin`, d);
    expect(p.screen).toEqual({
      kind: "skinWeek",
      run,
      boardId: null,
      tier: "easy",
      seed: 4,
    });
    expect(p.continueUi).toEqual({ run, target: "skin" });
    expect(p.gaze).toBe("board");
  });
  it("a finished summer resumes in the summary, which clears its run", () => {
    const { run, d } = held({ mode: "done" });
    const p = mountPlan({ mode: "continue" }, JUNK, d);
    expect(p.screen).toEqual({ kind: "interlude", run, mode: "summary" });
    expect(p.continueUi).toEqual({ run, target: "summary" });
    expect(p.held).toEqual({ kind: "clearRun", run });
  });
  it("a resolved skirmish with nothing to show asks the executor to advance the week", () => {
    const { run, d } = held({
      mode: "outcome",
      result: { kind: "skirmish", outcome: { game: "skin" } } as never,
    });
    expect(planRoute({ mode: "continue" }, urlOf(JUNK), d)).toEqual({
      kind: "advance",
      run,
      target: "nextWeek",
    } satisfies AdvancePlan);
  });
  it("the plan after advancing is an ordinary life or summary plan", () => {
    const run = createRun({ seed: 3 });
    const p = mountPlan({ mode: "life", run }, `${JUNK}&mode=life`);
    expect(p.screen).toEqual({ kind: "life", run });
  });
});
