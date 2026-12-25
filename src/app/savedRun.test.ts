import { describe, expect, it } from "vitest";
import { version } from "../../package.json";
import { placed } from "../sim/battle/testSupport";
import { battleTurn, syncBattle } from "../sim/campaign";
import { advanceDay, weekOver } from "../sim/life/calendar";
import { battleDue } from "../sim/life/loadout";
import type { BattleKind, BattleState } from "../sim/types";
import { resumeTarget, type ResumeTarget } from "./arcModel";
import { createRun, rebuildRun, type Run } from "./run";
import { readSavedRun, savedRunOf } from "./savedRun";
import type { WeekView } from "./weekView";

/** A clock the test moves by hand. */
function clock(start = 0) {
  let t = start;
  return { now: () => t, pass: (ms: number) => (t += ms) };
}

/** Saves a run as text, reads it back and rebuilds it, on a page whose clock starts over. */
function reload(run: Run, now: () => number = () => 0): Run {
  const saved = readSavedRun(JSON.stringify(savedRunOf(run)));
  if (!saved) throw new Error("the save was not read back");
  return rebuildRun(saved, now);
}

/** Rests through the week in play. */
function restWeek(run: Run): Run {
  while (!weekOver(run.campaign().life)) run.life((l) => advanceDay(l));
  return run;
}

/** A run at the end of its first week, with the given battle due. */
function weekEndingIn(kind: BattleKind): Run {
  for (let seed = 1; seed < 200; seed++) {
    const run = restWeek(
      createRun({
        seed,
        event: null,
        // A carried reservoir can turn active, which brings a full battle.
        reservoirs:
          kind === "full" ? [{ kind: "staph", size: 3, hidden: true }] : [],
      }),
    );
    if (battleDue(run.campaign().life).battleKind === kind) return run;
  }
  throw new Error(`no week ending in a ${kind} found`);
}

/** Plays `turns` turns of the fight with no orders, or all of it, and hands it back. */
function fight(run: Run, turns = Infinity): Run {
  let c = run.campaign();
  c = syncBattle(c, placed(c.battle as BattleState)).state;
  for (let i = 0; i < turns && c.mode === "battle"; i++)
    c = battleTurn(c, []).state;
  run.finishBattle(c.battle as BattleState);
  return run;
}

function inFight(kind: BattleKind): Run {
  const run = weekEndingIn(kind);
  run.endWeek();
  return run;
}

function inSkin(): Run {
  const run = weekEndingIn("skirmish");
  run.startSkin();
  return run;
}

function skinOutcome(): Run {
  const run = inSkin();
  run.resolveSkin("notCleared", 4);
  return run;
}

function finishedSummer(): Run {
  const run = skinOutcome();
  run.next();
  while (run.campaign().mode !== "done") {
    restWeek(run).endWeek();
    fight(run).next();
  }
  return run;
}

/** Every place a held summer can wait, and where Continue takes it. */
const WAITING: readonly [string, () => Run, ResumeTarget][] = [
  ["a week being planned", () => createRun({ seed: 3 }), "life"],
  ["a skin skirmish", inSkin, "skin"],
  ["a lung skirmish", () => fight(inFight("skirmish"), 1), "battle"],
  ["a full battle", () => fight(inFight("full"), 1), "battle"],
  [
    "a lung skirmish's outcome card",
    () => fight(inFight("skirmish")),
    "battle",
  ],
  ["a full battle's outcome card", () => fight(inFight("full")), "battle"],
  ["a skin skirmish's outcome", skinOutcome, "nextWeek"],
  ["the summer's summary", finishedSummer, "summary"],
];

describe("a summer saved and rebuilt", () => {
  it("keeps what the run holds outside the campaign", () => {
    const run = createRun({
      seed: 7,
      arc: "summer",
      variant: "ar",
      difficulty: "harder",
    });
    run.setSkirmishPick("skin");
    const back = reload(run);
    expect(back.seed).toBe(7);
    expect(back.arc).toBe("summer");
    expect(back.variant).toBe("ar");
    expect(back.difficulty).toBe("harder");
    expect(back.skirmishPick()).toBe("skin");
  });

  it("carries the elapsed time on, so the log still runs forward", () => {
    const before = clock(1_000);
    const run = createRun({ seed: 1, now: before.now });
    before.pass(90_000);
    run.ui("setting", "probe=true");
    before.pass(500);

    const after = clock(20);
    const back = reload(run, after.now);
    expect(back.elapsed()).toBe(90_500);
    after.pass(250);
    expect(back.elapsed()).toBe(90_750);
    back.life((l) => advanceDay(l));
    expect(back.log().entries.at(-1)?.t).toBe(90_750);
  });

  it.each(WAITING)("keeps the campaign and log of %s", (_, make) => {
    const run = make();
    const back = reload(run);
    expect(back.campaign()).toEqual(run.campaign());
    expect(back.log()).toEqual(run.log());
  });

  it.each(WAITING)("continues %s as the first run would", (_, make, target) => {
    const run = make();
    const back = reload(run);
    const entries = run.log().entries.length;
    expect(resumeTarget(back.campaign())).toBe(target);
    run.resume(target);
    back.resume(target);
    expect(back.campaign()).toEqual(run.campaign());
    const added = (r: Run) =>
      r
        .log()
        .entries.slice(entries)
        .map((e) => ({ ...e, t: 0 }));
    expect(added(back)).toEqual(added(run));
  });

  it.each(["skirmish", "full"] as const)(
    "starts a %s left mid-play over from turn 1",
    (kind) => {
      const run = fight(inFight(kind), 1);
      expect(run.campaign().battle?.turn).toBe(2);
      const back = reload(run);
      back.resume("battle");
      expect(back.campaign().battle).toMatchObject({ kind, turn: 1 });
      expect(
        back
          .log()
          .entries.slice(-3)
          .map((e) => ("result" in e ? e.result : e.type)),
      ).toEqual(["ui", "abandoned", "battleStarted"]);
    },
  );
});

describe("readSavedRun", () => {
  /** A good save with some of it changed, as stored text. */
  const altered = (change: object, run = createRun({ seed: 1 })) =>
    JSON.stringify({ ...savedRunOf(run), ...change });

  it("stamps a save with this build's version", () => {
    expect(savedRunOf(createRun({ seed: 1 })).version).toBe(version);
  });

  it("finds nothing where nothing is saved", () => {
    expect(readSavedRun(null)).toBeNull();
    expect(readSavedRun("")).toBeNull();
  });

  it("drops a save from another build", () => {
    expect(readSavedRun(altered({}))).not.toBeNull();
    expect(readSavedRun(altered({ version: "0.0.1" }))).toBeNull();
    expect(readSavedRun(altered({ version: undefined }))).toBeNull();
  });

  it("drops text that is not JSON", () => {
    expect(readSavedRun("not json")).toBeNull();
    expect(readSavedRun(altered({}).slice(0, -20))).toBeNull();
  });

  it.each(["null", "3", '"summer"', "[]", "{}"])("drops %s", (text) => {
    expect(readSavedRun(text)).toBeNull();
  });

  it.each([
    ["seed", "1"],
    ["seed", 2],
    ["arc", "winter"],
    ["variant", "zz"],
    ["difficulty", "easy"],
    ["difficulty", "harder"],
    ["skirmishPick", "gut"],
    ["elapsed", "10"],
    ["elapsed", null],
    ["elapsed", -1],
    ["campaign", undefined],
    ["campaign", null],
    ["campaign", {}],
    ["log", undefined],
    ["log", { schema: 1 }],
    ["log", { schema: 1, entries: [] }],
    ["log", { schema: 1, entries: [null] }],
    ["log", { schema: 1, entries: [{ t: 0, type: "nap" }] }],
  ])("drops a save whose %s is %j", (key, value) => {
    expect(readSavedRun(altered({ [key]: value }))).toBeNull();
  });

  it.each([
    ["schema", 2],
    ["seed", "1"],
    ["cycles", undefined],
    ["mode", "nap"],
    ["mode", "battle"],
    ["life", null],
    ["history", null],
    ["residualKillChance", undefined],
  ])("drops a save whose campaign %s is %j", (key, value) => {
    const campaign = { ...createRun({ seed: 1 }).campaign(), [key]: value };
    expect(readSavedRun(altered({ campaign }))).toBeNull();
  });

  it("drops a save of an arc that is never held", () => {
    expect(readSavedRun(altered({ arc: "tutorial" }))).toBeNull();
  });

  /** `at` names a value inside the campaign; the save comes back without it. */
  const without = (run: Run, at: string) => {
    const saved = JSON.parse(JSON.stringify(savedRunOf(run)));
    const keys = at.split(".");
    const last = keys.pop() as string;
    const parent = keys.reduce((o, k) => o[k], saved.campaign);
    expect(parent, at).toHaveProperty(last);
    delete parent[last];
    return JSON.stringify(saved);
  };
  const secondWeek = () => {
    const run = skinOutcome();
    run.next();
    return run;
  };

  it.each<[string, () => Run, string[]]>([
    [
      "the week",
      () => createRun({ seed: 1 }),
      [
        ...["goal", "goal.points", "rolls", "exposures", "planned", "rng"],
        ...["rng.state", "week", "streak", "event", "plan.0.0.activity"],
      ].map((k) => `life.${k}`),
    ],
    [
      "the skin game",
      inSkin,
      ["skin", "skin.boardId", "skin.tier", "skin.seed"],
    ],
    [
      "the battle's loadout",
      () => inFight("full"),
      ["loadout", "loadout.exposures", "loadout.reservoirs", "loadout.load"],
    ],
    [
      "a finished week",
      secondWeek,
      ["history.0.result", "history.0.result.outcome", "history.0.score"],
    ],
  ])("drops a save with a hole in %s", (_, make, holes) => {
    const run = make();
    expect(readSavedRun(altered({}, run))).not.toBeNull();
    for (const at of holes)
      expect(readSavedRun(without(run, at)), at).toBeNull();
  });

  it("drops a save whose skin board is not one we have", () => {
    const run = inSkin();
    const c = run.campaign();
    const campaign = { ...c, skin: { ...c.skin, boardId: "nowhere" } };
    expect(readSavedRun(altered({ campaign }, run))).toBeNull();
  });

  it("drops a save whose log runs backwards or past its elapsed time", () => {
    const t = clock();
    const run = createRun({ seed: 1, now: t.now });
    t.pass(100);
    run.ui("setting", "probe=true");
    const { log } = savedRunOf(run);
    expect(readSavedRun(altered({}, run))).not.toBeNull();
    expect(readSavedRun(altered({ elapsed: 99 }, run))).toBeNull();
    const entries = [...log.entries, { ...log.entries[0], t: 50 }];
    expect(readSavedRun(altered({ log: { ...log, entries } }, run))).toBeNull();
  });
});

describe("the week screen's view", () => {
  const view: Omit<WeekView, "cycle"> = {
    beats: [{ day: "Day 1", lines: ["You went to the lake."] }],
    banner: {
      kind: "symptom",
      day: 1,
      symptoms: ["a low fever"],
      text: "A low fever showed up.",
    },
    bookNote: "No free slot.",
    chosen: [["lake", "beach"]],
  };
  const viewed = () => {
    const run = createRun({ seed: 1 });
    run.setWeekView(view);
    return run;
  };

  it("is nothing until the screen has shown the week", () => {
    const run = createRun({ seed: 1 });
    expect(run.weekView()).toBeNull();
    expect(reload(run).weekView()).toBeNull();
  });

  it("comes back with the rebuilt run, Try instead picks and all", () => {
    expect(reload(viewed()).weekView()).toEqual({ cycle: 1, ...view });
  });

  it("is not applied to a later week, before or after a reload", () => {
    const run = skinOutcome();
    run.setWeekView(view);
    const back = reload(run);
    for (const r of [run, back]) {
      expect(r.weekView()).not.toBeNull();
      r.next();
      expect(r.campaign().cycle).toBe(2);
      expect(r.weekView()).toBeNull();
    }
    const stale = { ...savedRunOf(run), weekView: { cycle: 1, ...view } };
    const read = readSavedRun(JSON.stringify(stale));
    expect(read && rebuildRun(read).weekView()).toBeNull();
  });

  it.each<[string, unknown]>([
    ["missing", undefined],
    ["not a view", "week 1"],
    ["empty", {}],
    ["without a cycle", view],
    ["with broken beats", { cycle: 1, ...view, beats: [{ day: "Day 1" }] }],
    ["with a broken banner", { cycle: 1, ...view, banner: { day: 1 } }],
    ["with a broken note", { cycle: 1, ...view, bookNote: null }],
    ["with broken picks", { cycle: 1, ...view, chosen: [null] }],
    [
      "picking an unknown activity",
      { cycle: 1, ...view, chosen: [["moon", "moon"]] },
    ],
    [
      "picking another activity's version",
      { cycle: 1, ...view, chosen: [["lake", "woodDry"]] },
    ],
  ])("is let go when %s, and the summer is kept", (_, weekView) => {
    const run = viewed();
    const read = readSavedRun(JSON.stringify({ ...savedRunOf(run), weekView }));
    expect(read?.campaign).toEqual(run.campaign());
    expect(read && rebuildRun(read).weekView()).toBeNull();
  });
});
