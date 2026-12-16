import { describe, expect, it } from "vitest";
import { advanceDay, weekOver } from "../sim/life/calendar";
import { battleDue } from "../sim/life/loadout";
import { parseSessionLog } from "../sim/sessionLog";
import { eventFor } from "../sim/life/events";
import { battleTurn } from "../sim/campaign";
import type { BattleState, Order } from "../sim/types";
import { battleFromLoadout } from "../sim/battle/setup";
import { placeSwarms } from "../sim/battle/placement";
import { resolveTurn } from "../sim/battle/resolve";
import { PARAMS } from "../sim/params";
import { createRun, settings } from "./run";

describe("createRun", () => {
  it("logs the session start and week start, and exports parseable JSON", () => {
    let t = 0;
    const run = createRun({ seed: 5, now: () => (t += 10) });
    run.life((l) => advanceDay(l));
    run.ui("setting", "probe=true");
    const log = parseSessionLog(run.exportJson());
    const types = log.entries.map((e) => e.type);
    expect(types[0]).toBe("session");
    expect(types).toContain("weekStarted");
    expect(types).toContain("ui");
    const stamps = log.entries.map((e) => e.t);
    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
  });

  it("starts with the debug reservoirs and med level", () => {
    const run = createRun({
      seed: 1,
      med: 0.67,
      reservoirs: [{ kind: "staph", size: 2, hidden: true }],
    });
    const life = run.campaign().life;
    expect(life.reservoirs.length).toBe(1);
    expect(life.medLevel).toBeCloseTo(0.67, 1);
  });

  it("caps the carried reservoirs on a debug start with a med level", () => {
    const run = createRun({
      seed: 1,
      med: 0.67,
      reservoirs: [
        { kind: "staph", size: 2, hidden: true },
        { kind: "staph", size: 1, hidden: true },
        { kind: "staph", size: 1, hidden: false },
      ],
    });
    expect(run.campaign().life.reservoirs.length).toBe(
      PARAMS.campaign.carry.maxReservoirs,
    );
  });

  it("reports the week a debug start deals as the week started", () => {
    const run = createRun({ seed: 1, week: 2 });
    expect(run.lastEvents()).toContainEqual(
      expect.objectContaining({ type: "WeekStarted", week: 2 }),
    );
  });

  it("starts week 1 with the debug event, or none, and otherwise draws by seed", () => {
    expect(
      createRun({ seed: 1, event: "stomachBug" }).campaign().life.event,
    ).toBe("stomachBug");
    expect(
      createRun({ seed: 1, event: null }).campaign().life.event,
    ).toBeNull();
    // Left alone, the draw is by seed and week (week 1 here, week 2 is drawn the same way).
    expect(createRun({ seed: 1 }).campaign().life.event).toBe(eventFor(1, 1));
    expect(createRun({ seed: 1, week: 2 }).campaign().life.event).toBe(
      eventFor(1, 2),
    );
  });

  it("logs turns and probes with the campaign's cycle", () => {
    const run = createRun({ seed: 1 });
    run.turn({
      turn: 1,
      orders: [],
      chargeOrder: null,
      planningMs: 1200,
      playbackMs: 800,
      skipped: false,
      replays: 0,
      speed: 1,
    });
    run.probe(2, "Germs grow or spread");
    const last = run.log().entries.slice(-2);
    expect(last.map((e) => e.type)).toEqual(["turn", "probe"]);
  });
});

describe("createRun difficulty", () => {
  it("builds a harder campaign and says so", () => {
    const run = createRun({ seed: 2, difficulty: "harder" });
    expect(run.difficulty).toBe("harder");
    expect(run.campaign().difficulty).toBe("harder");
    const first = parseSessionLog(run.exportJson()).entries[0];
    expect(first).toMatchObject({ type: "session", difficulty: "harder" });
  });
  it("is standard by default, with nothing about it in the log", () => {
    const run = createRun({ seed: 2 });
    expect(run.difficulty).toBe("standard");
    expect(run.campaign().difficulty).toBeUndefined();
    expect(run.exportJson()).not.toContain("difficulty");
  });

  it("keeps the harder starting energy when a debug med level or week rebuilds the life", () => {
    const harder = createRun({ seed: 2, difficulty: "harder" });
    const withMed = createRun({ seed: 2, difficulty: "harder", med: 0.67 });
    expect(withMed.campaign().life.energy).toBe(harder.campaign().life.energy);
    const standardWeek2 = createRun({ seed: 2, week: 2 });
    const harderWeek2 = createRun({ seed: 2, week: 2, difficulty: "harder" });
    expect(harderWeek2.campaign().life.energy).toBe(
      standardWeek2.campaign().life.energy -
        PARAMS.difficulty.harder.startEnergyLess,
    );
  });
});

describe("createRun skirmish", () => {
  /** A run whose first week is played at home to its end, with a skirmish due. */
  const skirmishRun = () => {
    for (let seed = 1; seed < 100; seed++) {
      const run = createRun({ seed, event: null });
      while (!weekOver(run.campaign().life)) run.life((l) => advanceDay(l));
      if (battleDue(run.campaign().life).battleKind === "skirmish") return run;
    }
    throw new Error("no skirmish week found");
  };
  /** A first turn played with no orders, as the battle screen logs it. */
  const turn1 = {
    turn: 1,
    orders: [],
    chargeOrder: null,
    planningMs: 900,
    playbackMs: 600,
    skipped: false,
    replays: 0,
    speed: 1,
  };

  it("builds the next battle with the new rules when the debug switch is on, and logs it", () => {
    const run = skirmishRun();
    expect(settings.newRules).toBe(false);
    settings.newRules = true;
    try {
      run.endWeek();
    } finally {
      settings.newRules = false;
    }
    expect(run.campaign().battle).toMatchObject({
      kind: "skirmish",
      maxTurns: 5,
      settings: { moveRange: 2 },
    });
    const started = parseSessionLog(run.exportJson()).entries.find(
      (e) => e.type === "battleStarted",
    );
    expect(started).toMatchObject({ newRules: true });
  });

  it("logs the placement with the turns, and the battle replays from the log alone", () => {
    const run = skirmishRun();
    settings.newRules = true;
    try {
      run.endWeek();
    } finally {
      settings.newRules = false;
    }
    const start = run.campaign().battle!;
    const placement = [
      { x: 1, y: 1 },
      { x: 3, y: 3 },
      { x: 5, y: 1 },
    ];
    run.placement({ swarms: placement, planningMs: 1200 });
    let played = placeSwarms(start, placement).state;
    const turns: Order[][] = [
      [{ type: "move", swarmId: "s2", to: { x: 2, y: 3 } }],
      [],
    ];
    for (const [i, orders] of turns.entries()) {
      run.turn({ ...turn1, turn: i + 1, orders });
      played = resolveTurn(played, orders).state;
    }

    const entries = parseSessionLog(run.exportJson()).entries;
    const logged = entries.find((e) => e.type === "placement");
    expect(logged).toMatchObject({ swarms: placement, planningMs: 1200 });
    expect(entries.findIndex((e) => e.type === "placement")).toBeLessThan(
      entries.findIndex((e) => e.type === "turn"),
    );
    // The rebuild reads the switch, the placement and the orders from the log.
    const started = entries.find((e) => e.type === "battleStarted");
    let replay = battleFromLoadout({
      ...run.campaign().loadout!,
      newRules: started?.type === "battleStarted" && started.newRules === true,
    });
    if (logged?.type === "placement")
      replay = placeSwarms(replay, logged.swarms).state;
    for (const e of entries)
      if (e.type === "turn") replay = resolveTurn(replay, e.orders).state;
    expect(replay).toEqual(played);
  });

  it("remembers the pick, lungs by default", () => {
    const run = createRun({ seed: 1 });
    expect(run.skirmishPick()).toBe("lung");
    run.setSkirmishPick("skin");
    expect(run.skirmishPick()).toBe("skin");
  });

  it("startSkin moves the campaign to skin mode and logs the step", () => {
    const run = skirmishRun();
    const entries = run.log().entries.length;
    run.startSkin();
    const c = run.campaign();
    expect(c.mode).toBe("skin");
    expect(c.skin).not.toBeNull();
    expect(run.log().entries.length).toBeGreaterThan(entries);
    expect(run.lastEvents().some((e) => e.type === "BattleStarted")).toBe(true);
  });

  it("resolves a skin skirmish into an outcome, logs it and the campaign keeps the board", () => {
    const run = skirmishRun();
    run.startSkin();
    const board = run.campaign().skin?.boardId;
    run.resolveSkin("cleared", 4);
    expect(run.campaign().mode).toBe("outcome");
    expect(run.campaign().lastSkinBoard).toBe(board);
    const entry = run
      .log()
      .entries.find(
        (e) => e.type === "outcome" && (e as { game?: string }).game === "skin",
      );
    expect(entry).toBeDefined();
  });

  it("continuing a skin game left mid-play closes the abandoned game in the log", () => {
    const run = skirmishRun();
    run.startSkin();
    const skin = run.campaign().skin;
    run.resume("skin");
    expect(run.campaign().mode).toBe("skin");
    expect(run.campaign().skin).toEqual(skin);
    run.resolveSkin("cleared", 4);
    const battle = parseSessionLog(run.exportJson()).entries.filter(
      (e) => e.type === "battleStarted" || e.type === "outcome",
    );
    expect(battle.map((e) => [e.type, "result" in e ? e.result : ""])).toEqual([
      ["battleStarted", ""],
      ["outcome", "abandoned"],
      ["battleStarted", ""],
      ["outcome", "cleared"],
    ]);
  });

  it("continuing a lung skirmish left mid-play closes the abandoned game, and replays from turn 1", () => {
    const run = skirmishRun();
    run.endWeek();
    const start = run.campaign().battle as BattleState;
    // The player plays a turn, then leaves; the controller only hands the battle back once over.
    run.turn(turn1);
    run.resume("battle");
    expect(run.campaign().mode).toBe("battle");
    expect(run.campaign().battle).toEqual(start);
    run.turn(turn1);
    let c = run.campaign();
    while (c.mode === "battle") c = battleTurn(c, []).state;
    run.finishBattle(c.battle as BattleState);
    const battle = parseSessionLog(run.exportJson()).entries.filter(
      (e) =>
        e.type === "battleStarted" || e.type === "outcome" || e.type === "turn",
    );
    expect(
      battle.map((e) => [
        e.type,
        "result" in e ? e.result : "",
        "game" in e ? e.game : "",
      ]),
    ).toEqual([
      ["battleStarted", "", "lung"],
      ["turn", "", ""],
      ["outcome", "abandoned", "lung"],
      ["battleStarted", "", "lung"],
      ["turn", "", ""],
      ["outcome", run.campaign().result?.outcome.grade, "lung"],
    ]);
  });

  it("starting a lung skirmish over from the game menu closes the abandoned game, as Continue does", () => {
    const run = skirmishRun();
    run.endWeek();
    const start = run.campaign().battle as BattleState;
    run.turn(turn1);
    run.restartFight(2);
    expect(run.campaign().mode).toBe("battle");
    expect(run.campaign().battle).toEqual(start);
    run.turn(turn1);
    const battle = parseSessionLog(run.exportJson()).entries.filter((e) =>
      ["battleStarted", "outcome", "turn", "ui"].includes(e.type),
    );
    expect(
      battle.map((e) => [
        e.type,
        "result" in e ? e.result : "detail" in e ? e.detail : "",
      ]),
    ).toEqual([
      ["battleStarted", ""],
      ["turn", ""],
      ["ui", "fight restarted from turn 1 (was turn 2)"],
      ["outcome", "abandoned"],
      ["battleStarted", ""],
      ["turn", ""],
    ]);
  });

  it("continuing a finished lung skirmish from its outcome card restarts nothing", () => {
    const run = skirmishRun();
    run.endWeek();
    let c = run.campaign();
    while (c.mode === "battle") c = battleTurn(c, []).state;
    run.finishBattle(c.battle as BattleState);
    const entries = run.log().entries.length;
    const campaign = run.campaign();
    run.resume("battle");
    expect(run.campaign()).toBe(campaign);
    expect(run.log().entries.slice(entries)).toMatchObject([
      { type: "ui", action: "continue", detail: "battle" },
    ]);
  });

  it("leaves the run alone when a step fails", () => {
    const run = createRun({ seed: 1 });
    const entries = run.log().entries.length;
    const campaign = run.campaign();
    expect(() => run.resolveSkin("cleared", 4)).toThrow();
    expect(() => run.startSkin()).toThrow();
    expect(() => run.resume("skin")).toThrow();
    expect(() => run.resume("battle")).toThrow();
    expect(() => run.restartFight(1)).toThrow();
    expect(run.log().entries).toHaveLength(entries);
    expect(run.campaign()).toEqual(campaign);
  });
});
