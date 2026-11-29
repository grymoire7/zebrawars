import { describe, expect, it } from "vitest";
import { advanceDay, weekOver } from "../sim/life/calendar";
import { battleDue } from "../sim/life/loadout";
import { parseSessionLog } from "../sim/sessionLog";
import { eventFor } from "../sim/life/events";
import { createRun } from "./run";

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
      support: null,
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
});

describe("createRun skin skirmish", () => {
  /** A run whose first week is played at home to its end, with a skirmish due. */
  const skirmishRun = () => {
    for (let seed = 1; seed < 100; seed++) {
      const run = createRun({ seed, event: null });
      while (!weekOver(run.campaign().life)) run.life((l) => advanceDay(l));
      if (battleDue(run.campaign().life).battleKind === "skirmish") return run;
    }
    throw new Error("no skirmish week found");
  };

  it("remembers the pick, lungs by default, and starts with no skin board", () => {
    const run = createRun({ seed: 1 });
    expect(run.skirmishPick()).toBe("lung");
    expect(run.lastSkinBoard()).toBeNull();
    run.setSkirmishPick("skin");
    expect(run.skirmishPick()).toBe("skin");
  });

  it("resolves a skin skirmish into an outcome, logs it and records the board", () => {
    const run = skirmishRun();
    run.resolveSkin("cleared", 4, "plus");
    expect(run.campaign().mode).toBe("outcome");
    expect(run.lastSkinBoard()).toBe("plus");
    const entry = run
      .log()
      .entries.find(
        (e) => e.type === "outcome" && (e as { game?: string }).game === "skin",
      );
    expect(entry).toBeDefined();
  });

  it("leaves the last skin board alone when the step fails", () => {
    const run = createRun({ seed: 1 });
    const entries = run.log().entries.length;
    const campaign = run.campaign();
    expect(() => run.resolveSkin("cleared", 4, "plus")).toThrow();
    expect(run.log().entries).toHaveLength(entries);
    expect(run.campaign()).toEqual(campaign);
    expect(run.lastSkinBoard()).toBeNull();
  });
});
