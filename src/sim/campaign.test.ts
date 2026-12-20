import { describe, expect, it } from "vitest";
import { BOTS, planFromBots, playBattle } from "./battle/bots";
import { battleStatus } from "./battle/outcome";
import { resolveTurn } from "./battle/resolve";
import { battleFromLoadout } from "./battle/setup";
import { placeSwarms } from "./battle/placement";
import {
  battleTurn,
  weekEndPreview,
  campaignSummary,
  carryReservoirs,
  createCampaign,
  endWeek,
  lifeAction,
  nextCycle,
  resolveSkin,
  restartBattle,
  startSkin,
  syncBattle,
  type Campaign,
  type CampaignOptions,
  type CampaignStep,
  type CycleResult,
} from "./campaign";
import {
  CAMPAIGN_BOTS,
  playCampaign,
  playLifeWeek,
  thoughtfulPlay,
} from "./campaignBots";
import {
  doctorCost,
  doctorPreview,
  activeChance,
  viralFeverDay,
} from "./life/body";
import {
  advanceDay,
  createLife,
  placeActivity,
  placementProblems,
  weekOver,
} from "./life/calendar";
import {
  battleDue,
  loadoutFromLife,
  type CarriedReservoir,
} from "./life/loadout";
import { offeredFor } from "./life/activities";
import type { LifeEvent, LifeState } from "./life/types";
import { PARAMS, turnLimit } from "./params";
import { placed } from "./battle/testSupport";
import { wallOf } from "./germs";
import { skinWeekFor } from "./skin/week";
import {
  appendEntry,
  createSessionLog,
  entriesFor,
  exportSessionLog,
  logStep,
  parseSessionLog,
  type SessionLog,
} from "./sessionLog";
import { rngFromSeed } from "./rng";
import type { SkinPlayer } from "./skin/bots";
import type { BattleState, Order } from "./types";
import { validateCampaign, validateLife } from "./validate";

const C = PARAMS.campaign;
const MOLD2: CarriedReservoir = { kind: "aspergillus", size: 2, hidden: true };
const STAPH1: CarriedReservoir = { kind: "staph", size: 1, hidden: true };

const finish = (life: LifeState): LifeState => {
  while (!weekOver(life)) life = advanceDay(life).state;
  return life;
};

function eventsOf(life: LifeState): { state: LifeState; events: LifeEvent[] } {
  const events: LifeEvent[] = [];
  while (!weekOver(life)) {
    const r = advanceDay(life);
    life = r.state;
    events.push(...r.events);
  }
  return { state: life, events };
}

/** A seed whose week `week` has no viral fever (so symptoms come from reservoirs only). */
function seedWithoutVirus(week = 1, from = 1): number {
  let seed = from;
  while (viralFeverDay(seed, week) !== null) seed++;
  return seed;
}

describe("staph and the lake", () => {
  it("brings a strep and a staph when the lake lands", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const life = finish(
        placeActivity(createLife({ event: null, seed }), 1, 0, "lake").state,
      );
      if (life.exposures.length === 0) continue;
      expect(life.exposures.map((e) => e.kind)).toEqual(["strep", "staph"]);
      const battle = battleFromLoadout(loadoutFromLife(life));
      expect(battle.germs.map((p) => p.kind)).toEqual(["strep", "staph"]);
      return;
    }
    throw new Error("no lake exposure happened in 50 seeds");
  });
});

describe("symptoms", () => {
  it("shows a size-2 mold as a fever on day 0 and offers the doctor", () => {
    const seed = seedWithoutVirus();
    const life = createLife({ event: null, seed, reservoirs: [MOLD2] });
    expect(life.symptoms).toEqual([{ kind: "lowFever", day: 0 }]);
    expect(life.offered).toContain("doctor");
    expect(life.reservoirs[0]).toMatchObject({ symptomDay: 0, active: false });
    expect(validateLife(life)).toEqual([]);
  });

  it("shows a size-1 staph as a sore spot on day 1, not before", () => {
    const seed = seedWithoutVirus();
    const life = createLife({ event: null, seed, reservoirs: [STAPH1] });
    expect(life.symptoms).toEqual([]);
    expect(life.offered).not.toContain("doctor");
    expect(placementProblems(life, 0, 0, "doctor")).toContain(
      "doctor is not offered",
    );
    const r = advanceDay(life);
    expect(r.events).toContainEqual({
      type: "SymptomAppeared",
      symptom: { kind: "soreSpot", day: 1 },
    });
    expect(r.state.offered).toContain("doctor");
  });

  it("starts the week tired when the carried total is big enough", () => {
    const seed = seedWithoutVirus();
    const life = createLife({
      event: null,
      seed,
      energy: 6,
      reservoirs: [MOLD2, { kind: "staph", size: 2, hidden: true }],
    });
    expect(life.symptoms.map((s) => s.kind)).toEqual([
      "lowFever",
      "soreSpot",
      "tired",
    ]);
    expect(life.energy).toBe(6 - C.symptoms.tiredEnergy);
  });

  it("brings a viral fever in some weeks with no reservoir at all", () => {
    let viral = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const day = viralFeverDay(seed, 1);
      if (day === null) continue;
      viral++;
      const { state } = eventsOf(createLife({ event: null, seed }));
      expect(state.symptoms).toEqual([{ kind: "lowFever", day }]);
    }
    expect(viral / 400).toBeCloseTo(C.symptoms.viralChance, 1);
  });
});

describe("growth and turning active", () => {
  it("grows an untreated reservoir once, at the end of its early window", () => {
    const seed = seedWithoutVirus();
    const { state, events } = eventsOf(
      createLife({ event: null, seed, reservoirs: [MOLD2] }),
    );
    const grew = events.filter((e) => e.type === "ReservoirGrew");
    expect(grew).toEqual([
      { type: "ReservoirGrew", day: C.doctor.earlyDays, index: 0, size: 3 },
    ]);
    expect(state.reservoirs[0]).toMatchObject({ size: 3, grown: true });
  });

  it("grows the active chance each day and with size", () => {
    expect(activeChance(0, 1)).toBeCloseTo(C.active.perDay);
    expect(activeChance(2, 1)).toBeCloseTo(3 * C.active.perDay);
    expect(activeChance(1, 3)).toBeCloseTo(
      2 * C.active.perDay + 2 * C.active.perSize,
    );
  });

  it("turns active about as often as the odds say, and a week without it keeps it hidden", () => {
    // A size-2 mold: size 2 on days 0 and 1, then 3 after growing at the end of day 1.
    const expected =
      1 -
      (1 - activeChance(0, 2)) *
        (1 - activeChance(1, 3)) *
        (1 - activeChance(2, 3));
    let active = 0;
    const N = 600;
    for (let seed = 1; seed <= N; seed++) {
      const life = finish(
        createLife({ event: null, seed, reservoirs: [MOLD2] }),
      );
      const r = life.reservoirs[0];
      if (r.active) active++;
      expect(battleDue(life).battleKind).toBe(r.active ? "full" : "skirmish");
      // A skirmish leaves it off the board, still hidden, to carry on.
      if (r.active)
        expect(loadoutFromLife(life).reservoirs[0].hidden).toBe(false);
      else expect(life.reservoirs[0].hidden).toBe(true);
    }
    expect(active / N).toBeCloseTo(expected, 1);
  });
});

describe("the doctor", () => {
  const seed = seedWithoutVirus();
  const start = createLife({
    event: null,
    seed,
    energy: 4,
    reservoirs: [MOLD2],
  });

  it("is early and restful within the window, late and dearer after it", () => {
    expect(doctorPreview(start, 0)).toMatchObject({
      available: true,
      timing: "early",
      energy: C.doctor.earlyEnergy,
      earlyUntil: C.doctor.earlyDays,
    });
    expect(doctorPreview(start, 2)).toMatchObject({
      timing: "late",
      energy: C.doctor.lateEnergy,
    });
    expect(doctorPreview(start).charges.strong).toBe(
      PARAMS.meds.doctorStrongCharges,
    );
  });

  it("early: reveals, stops growth and turning active, and makes the battle due", () => {
    const placed = placeActivity(start, 0, 0, "doctor").state;
    const { state, events } = eventsOf(placed);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "DoctorVisited",
        timing: "early",
        finding: "reservoir",
        revealed: 1,
      }),
    );
    expect(events.some((e) => e.type === "ReservoirGrew")).toBe(false);
    expect(events.some((e) => e.type === "ReservoirTurnedActive")).toBe(false);
    expect(state.reservoirs[0]).toMatchObject({ size: 2, hidden: false });
    expect(battleDue(state).reasons).toEqual(["doctor"]);
    const battle = battleFromLoadout(loadoutFromLife(state));
    expect(battle.germs.every((p) => !p.hidden)).toBe(true);
    expect(battle.meds.charges.strong).toBe(PARAMS.meds.doctorStrongCharges);
  });

  it("late: still reveals, but the reservoir grew and it cost energy", () => {
    const placed = placeActivity(start, 2, 0, "doctor").state;
    const { state, events } = eventsOf(placed);
    const visit = events.find((e) => e.type === "DoctorVisited");
    expect(visit).toMatchObject({
      timing: "late",
      energy: C.doctor.lateEnergy,
    });
    expect(state.reservoirs[0]).toMatchObject({ size: 3, hidden: false });
    expect(battleDue(state).reasons).toContain("doctor");
    expect(doctorCost(placed, 2)).toBeGreaterThan(doctorCost(placed, 0));
  });

  it("viral: says so, gives energy back and still calls a skirmish", () => {
    let s = 1;
    while (viralFeverDay(s, 1) !== 0) s++;
    const life = createLife({ event: null, seed: s, energy: 3 });
    expect(life.symptoms).toEqual([{ kind: "lowFever", day: 0 }]);
    const r = advanceDay(placeActivity(life, 0, 0, "doctor").state);
    const visit = r.events.find((e) => e.type === "DoctorVisited");
    expect(visit).toMatchObject({ finding: "viral", revealed: 0 });
    // Never costlier than resting: the early visit plus the viral refund.
    const restOnly = advanceDay(life).state.energy;
    expect(r.state.energy).toBeGreaterThanOrEqual(restOnly);
    expect(battleDue(finish(r.state)).battleKind).toBe("skirmish");
  });
});

describe("carrying reservoirs", () => {
  it("keeps the two biggest, cut to the carry size and hidden, and drops the rest", () => {
    const { kept, dropped } = carryReservoirs([
      { kind: "staph", size: 1 },
      { kind: "aspergillus", size: 3 },
      { kind: "staph", size: 2 },
      { kind: "aspergillus", size: 2 },
    ]);
    expect(kept).toEqual([
      { kind: "aspergillus", size: C.carry.maxSize, hidden: true },
      { kind: "staph", size: 2, hidden: true },
    ]);
    expect(dropped).toEqual([
      { kind: "aspergillus", size: 2 },
      { kind: "staph", size: 1 },
    ]);
    expect(kept).toHaveLength(C.carry.maxReservoirs);
  });
});

/** Steps a campaign, checking it is valid and survives JSON after every transition. */
function check(step: CampaignStep): Campaign {
  expect(validateCampaign(step.state)).toEqual([]);
  expect(JSON.parse(JSON.stringify(step.state))).toEqual(step.state);
  return step.state;
}

/** The campaign's battle past its placement stage (testSupport's placed), as the UI syncs it. */
function placeIn(c: Campaign): Campaign {
  return check(syncBattle(c, placed(c.battle as BattleState)));
}

describe("campaign transitions", () => {
  it("starts in the life phase of week 1", () => {
    const step = createCampaign({ seed: 3 });
    const c = check(step);
    expect(c).toMatchObject({ mode: "life", cycle: 1, cycles: C.cycles });
    expect(step.events[0]).toMatchObject({ type: "WeekStarted", cycle: 1 });
    expect(() => endWeek(c)).toThrow(/not over/);
    expect(() => nextCycle(c)).toThrow(/outcome mode/);
    expect(() => battleTurn(c, [])).toThrow(/battle mode/);
  });

  it("a viral doctor visit still leads to a skirmish, and the energy carries", () => {
    let seed = 1;
    while (viralFeverDay(seed, 1) !== 0) seed++;
    let c = check(createCampaign({ seed }));
    c = check(lifeAction(c, (l) => placeActivity(l, 0, 0, "doctor")));
    while (!weekOver(c.life)) c = check(lifeAction(c, advanceDay));
    const step = endWeek(c);
    c = check(step);
    expect(step.events[0]).toMatchObject({
      type: "BattleStarted",
      battleKind: "skirmish",
    });
    expect(c.mode).toBe("battle");
  });

  it("plays a due battle turn by turn into its outcome, then ends after the last week", () => {
    let seed = 1;
    let c: Campaign;
    for (;;) {
      c = playLifeWeek(
        createCampaign({ seed, cycles: 1 }).state,
        CAMPAIGN_BOTS.risky(() => 0),
      );
      if (battleDue(c.life).battleKind === "full") break;
      seed++;
    }
    const start = endWeek(c);
    c = check(start);
    expect(c.mode).toBe("battle");
    expect(start.events[0]).toMatchObject({
      type: "BattleStarted",
      battleKind: "full",
      reasons: ["exposure"],
    });
    expect(c.battleKind).toBe("full");
    expect(() => lifeAction(c, advanceDay)).toThrow(/life mode/);
    c = placeIn(c);
    let ended: CampaignStep | null = null;
    while (c.mode === "battle") {
      const step = battleTurn(c, []);
      c = check(step);
      if (c.mode === "outcome") ended = step;
    }
    expect(ended?.events.at(-1)).toMatchObject({
      type: "BattleEnded",
      battleKind: "full",
    });
    expect(c.result).toMatchObject({ kind: "battle", battleKind: "full" });
    const done = nextCycle(c);
    c = check(done);
    expect(c.mode).toBe("done");
    expect(done.events.at(-1)).toMatchObject({ type: "CampaignEnded" });
  });

  it("brings a contained week-1 result into week 2 as hidden reservoirs", () => {
    let found = 0;
    for (let seed = 1; seed <= 400 && found < 5; seed++) {
      let c = createCampaign({ seed }).state;
      c = playLifeWeek(
        c,
        CAMPAIGN_BOTS.riskyNoDoctor(() => 0),
      );
      c = endWeek(c).state;
      if (c.mode !== "battle") continue;
      c = syncBattle(
        c,
        playBattle(BOTS.engulfAll, c.battle as BattleState, seed).final,
      ).state;
      if (c.result?.kind !== "battle") continue;
      const left = c.result.outcome.reservoirs;
      c = nextCycle(c).state;
      if (left.length === 0) continue;
      found++;
      expect(c.life.reservoirs.map((r) => [r.kind, r.size, r.hidden])).toEqual(
        carryReservoirs(left).kept.map((r) => [r.kind, r.size, true]),
      );
    }
    expect(found).toBeGreaterThan(0);
  });

  it("deals week 2 its own offer", () => {
    for (let seed = 1; seed <= 400; seed++) {
      let c = createCampaign({ seed }).state;
      c = playLifeWeek(
        c,
        CAMPAIGN_BOTS.riskyNoDoctor(() => 0),
      );
      c = endWeek(c).state;
      if (c.mode !== "battle") continue;
      c = syncBattle(
        c,
        playBattle(BOTS.engulfAll, c.battle as BattleState, seed).final,
      ).state;
      c = nextCycle(c).state;
      expect(c.life.week).toBe(2);
      expect(c.life.offered).toEqual(offeredFor(2));
      return;
    }
    throw new Error("no campaign reached week 2 in 400 seeds");
  });

  it("starts week 2's exposure battle with the carried reservoirs as hidden germs", () => {
    for (let seed = 1; seed <= 400; seed++) {
      let c = createCampaign({ seed, reservoirs: [MOLD2] }).state;
      c = playLifeWeek(
        c,
        CAMPAIGN_BOTS.riskyNoDoctor(() => 0),
      );
      const due = battleDue(c.life);
      if (due.battleKind !== "full" || due.reasons.includes("reservoir"))
        continue;
      c = check(endWeek(c));
      const tokens = (c.battle as BattleState).germs.filter((p) => p.hidden);
      expect(tokens.map((p) => p.kind)).toEqual(["aspergillus"]);
      return;
    }
    throw new Error("no exposure-only battle with a reservoir in 400 seeds");
  });

  it("takes a battle the UI resolved itself", () => {
    let c = createCampaign({ seed: 2, reservoirs: [MOLD2] }).state;
    c = playLifeWeek(
      c,
      CAMPAIGN_BOTS.smarter(() => 0),
    );
    c = check(endWeek(c));
    expect(c.mode).toBe("battle");
    let battle = placed(c.battle as BattleState);
    expect(check(syncBattle(c, battle)).mode).toBe("battle");
    while (!battleStatus(battle).over) battle = resolveTurn(battle, []).state;
    const done = check(syncBattle(c, battle));
    expect(done.mode).toBe("outcome");
    expect(done.battle).toEqual(battle);
  });

  it("is deterministic per seed and strategy", () => {
    for (const name of Object.keys(CAMPAIGN_BOTS)) {
      expect(playCampaign(CAMPAIGN_BOTS[name], 9)).toEqual(
        playCampaign(CAMPAIGN_BOTS[name], 9),
      );
    }
    expect(playCampaign(CAMPAIGN_BOTS.risky, 9)).not.toEqual(
      playCampaign(CAMPAIGN_BOTS.risky, 10),
    );
  }, 20_000);

  it("plays every skirmish on the lungs by default", () => {
    for (let seed = 1; seed <= 20; seed++)
      for (const h of playCampaign(CAMPAIGN_BOTS.home, seed).history)
        if (h.result.kind === "skirmish") expect(h.result.game).toBe("lung");
  });

  it("plays every skirmish on the skin board when the policy is skin", () => {
    let skinWeeks = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const c = playCampaign(CAMPAIGN_BOTS.home, seed, { skirmish: "skin" });
      expect(validateCampaign(c)).toEqual([]);
      for (const h of c.history) {
        if (h.result.kind !== "skirmish") continue;
        expect(h.result.game).toBe("skin");
        skinWeeks++;
      }
    }
    // Staying home always skirmishes, so 20 two-week campaigns hold 40 skin weeks.
    expect(skinWeeks).toBe(40);
  });

  it("plays skin weeks with the lookahead player when asked, who clears more than the ullage bot", () => {
    const cleared = (skinPlayer: SkinPlayer) => {
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const c = playCampaign(CAMPAIGN_BOTS.home, seed, {
          skirmish: "skin",
          skinPlayer,
        });
        expect(validateCampaign(c)).toEqual([]);
        for (const h of c.history)
          if (
            h.result.kind === "skirmish" &&
            h.result.outcome.grade === "cleared"
          )
            n++;
      }
      return n;
    };
    // #85: the lookahead player wins 97-99% of skin games, the ullage bot 56-74%.
    expect(cleared("lookahead")).toBeGreaterThan(cleared("ullage"));
  }, 20_000);

  it("plays the same skin weeks for the same seed", () => {
    expect(playCampaign(CAMPAIGN_BOTS.mixed, 9, { skirmish: "skin" })).toEqual(
      playCampaign(CAMPAIGN_BOTS.mixed, 9, { skirmish: "skin" }),
    );
  });

  it("rolls different dice in week 2 than in week 1", () => {
    const a = createLife({ event: null, seed: 5, week: 1 });
    const b = createLife({ event: null, seed: 5, week: 2 });
    expect(a.rng).not.toEqual(b.rng);
  });
});

/** Week 1 at home (nothing placed, no doctor): always a skirmish. */
function homeSkirmish(seed: number, opts: Partial<CampaignOptions> = {}) {
  let c = createCampaign({ seed, ...opts }).state;
  c = playLifeWeek(c, { ...CAMPAIGN_BOTS.home(() => 0), doctor: "never" });
  return { before: c, step: endWeek(c) };
}

/** Ends the skirmish with zero orders (germs left loose) or played by the thoughtful player (nearly always cleared). */
function finishSkirmish(
  c: Campaign,
  seed: number,
  thoughtful: boolean,
): Campaign {
  const battle = c.battle as BattleState;
  if (thoughtful)
    return check(syncBattle(c, thoughtfulPlay(battle, seed).final));
  c = placeIn(c);
  while (c.mode === "battle") c = check(battleTurn(c, []));
  return c;
}

describe("skirmishes", () => {
  it("is always due, a skirmish when no exposure", () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const bot of ["home", "smarter", "riskyNoDoctor", "mixed"]) {
        const c = playLifeWeek(
          createCampaign({ seed }).state,
          CAMPAIGN_BOTS[bot](() => 0.5),
        );
        const due = battleDue(c.life);
        expect(due.battleKind).toBe(
          due.reasons.length > 0 ? "full" : "skirmish",
        );
      }
    }
  });

  it("starts a short, small, leaky battle and says it is a skirmish", () => {
    const S = PARAMS.battle.skirmish;
    for (let seed = 1; seed <= 200; seed++) {
      const { step } = homeSkirmish(seed);
      const c = check(step);
      expect(step.events).toEqual([
        {
          type: "BattleStarted",
          battleKind: "skirmish",
          game: "lung",
          reasons: [],
          hiddenGerms: 0,
        },
      ]);
      const b = c.battle as BattleState;
      expect(c).toMatchObject({ mode: "battle", battleKind: "skirmish" });
      expect(b).toMatchObject({ kind: "skirmish", maxTurns: turnLimit(S) });
      // The threats come in two groups: the first on the board, the rest arriving.
      const threats = b.germs.length + b.arrivals.length;
      expect(threats).toBeGreaterThanOrEqual(S.threats.min);
      expect(threats).toBeLessThanOrEqual(S.threats.max);
      expect(b.germs).toHaveLength(PARAMS.battle.skirmish.waves.onBoard);
      for (const a of b.arrivals) {
        expect(a).toMatchObject({
          turn: 1 + PARAMS.battle.skirmish.waves.delay,
          kind: S.threats.kind,
          size: S.threats.size,
        });
      }
      for (const p of b.germs) {
        expect(p).toMatchObject({
          kind: S.threats.kind,
          size: S.threats.size,
          hidden: false,
        });
        expect(wallOf(p)).toBe("leaky");
      }
    }
  });

  it("sends more strep than there are swarms: 4-5, two on the board, the rest two turns in, each on its own tile", () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      const b = homeSkirmish(seed).step.state.battle as BattleState;
      expect(placed(b).swarms).toHaveLength(3);
      expect(b.maxTurns).toBe(5);
      const threats = b.germs.length + b.arrivals.length;
      counts.add(threats);
      expect(b.germs).toHaveLength(2);
      expect(b.arrivals.every((a) => a.turn === 3)).toBe(true);
      // Every threat has its own tile (varied germ placement draws them, #87).
      const tiles = [
        ...b.germs.map((p) => p.at),
        ...b.arrivals.map((a) => a.door),
      ];
      expect(new Set(tiles.map((t) => `${t.x},${t.y}`)).size).toBe(threats);
    }
    expect([...counts].sort()).toEqual([4, 5]);
  });

  it("is deterministic per seed and week, and varies across seeds", () => {
    expect(homeSkirmish(5).step).toEqual(homeSkirmish(5).step);
    const layouts = new Set(
      Array.from({ length: 30 }, (_, i) =>
        JSON.stringify(
          (homeSkirmish(i + 1).step.state.battle as BattleState).germs.map(
            (p) => p.at,
          ),
        ),
      ),
    );
    expect(layouts.size).toBeGreaterThan(5);
  });

  it("pays a small bonus when cleared, and is winnable by the thoughtful player", () => {
    let cleared = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let c = check(homeSkirmish(seed).step);
      c = finishSkirmish(c, seed, true);
      expect(c.result).toMatchObject({
        kind: "skirmish",
        game: "lung",
        reasons: [],
        outcome: { game: "lung" },
      });
      if (c.result?.kind !== "skirmish" || c.result.outcome.grade !== "cleared")
        continue;
      cleared++;
      expect(c.result.outcome.energy).toBe(
        PARAMS.battle.skirmish.energy.cleared,
      );
      const left = c.life.energy;
      expect(weekEndPreview(c).energy.next).toBe(
        Math.min(
          PARAMS.life.maxEnergy,
          left + C.weekRecovery + PARAMS.battle.skirmish.energy.cleared,
        ),
      );
      const next = check(nextCycle(c));
      expect(next.life.aftermath).toBeNull();
    }
    // Measured with 4-5 strep, the digest turn and one bigger strep per missed dose (#81): 188 of
    // 200 cleared (94%).
    expect(cleared / 200).toBeGreaterThanOrEqual(0.9);
  });

  it("costs energy and leaves a flavor aftermath, not a symptom, when germs stay loose", () => {
    let notCleared = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let c = check(homeSkirmish(seed).step);
      c = finishSkirmish(c, seed, false);
      if (c.result?.kind !== "skirmish" || c.result.outcome.grade === "cleared")
        continue;
      notCleared++;
      expect(c.result.outcome.energy).toBe(
        PARAMS.battle.skirmish.energy.neededBackup,
      );
      expect(PARAMS.battle.skirmish.energy.neededBackup).toBeLessThan(
        PARAMS.battle.skirmish.energy.cleared,
      );
      const carry = weekEndPreview(c);
      const step = nextCycle(c);
      const next = check(step);
      const aftermath = next.life.aftermath;
      expect(aftermath).toMatchObject({ energy: C.skirmish.aftermathEnergy });
      expect(next.life.energy).toBe(
        Math.max(0, carry.energy.next - C.skirmish.aftermathEnergy) -
          (next.life.symptoms.some((s) => s.kind === "tired")
            ? C.symptoms.tiredEnergy
            : 0),
      );
      expect(step.events).toContainEqual({
        type: "Life",
        event: { type: "SkirmishAftermath", aftermath },
      });
      // Flavor only: no symptom, no doctor, no reservoir.
      if (viralFeverDay(seed, 2) === null) {
        expect(next.life.symptoms).toEqual([]);
        expect(next.life.offered).not.toContain("doctor");
      }
      expect(next.life.reservoirs).toEqual([]);
      expect(carry.kept).toEqual([]);
      // It does not snowball: the next week's aftermath depends only on that week's skirmish.
      let d = playLifeWeek(next, {
        ...CAMPAIGN_BOTS.home(() => 0),
        doctor: "never",
      });
      d = check(endWeek(d));
      expect(d.battleKind).toBe("skirmish");
    }
    expect(notCleared).toBeGreaterThan(50);
  });

  it("never touches or creates a carried reservoir", () => {
    let checked = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { before, step } = homeSkirmish(seed, { reservoirs: [STAPH1] });
      if (step.state.mode !== "battle" || step.state.battleKind !== "skirmish")
        continue;
      checked++;
      let c = check(step);
      expect(
        (c.battle as BattleState).germs.every((p) => p.kind === "strep"),
      ).toBe(true);
      c = finishSkirmish(c, seed, seed % 2 === 0);
      const kept = weekEndPreview(c).kept;
      expect(kept).toEqual(carryReservoirs(before.life.reservoirs).kept);
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("survives JSON and validates at every step, aftermath included", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let c = check(homeSkirmish(seed).step);
      c = finishSkirmish(c, seed, false);
      c = check(nextCycle(c));
      expect(JSON.parse(JSON.stringify(c))).toEqual(c);
      expect(validateCampaign(c)).toEqual([]);
    }
    const c = check(homeSkirmish(1).step);
    expect(validateCampaign({ ...c, battleKind: "full" })).toContain(
      "battleKind and battle disagree",
    );
    const done = finishSkirmish(c, 1, true);
    expect(validateCampaign({ ...done, battleKind: "full" })).toContain(
      "result and battleKind disagree",
    );
    expect(
      validateCampaign({
        ...c,
        life: { ...c.life, aftermath: { kind: "wornOut", energy: 9 } },
      }),
    ).toContain("life: invalid skirmish aftermath");
  });
  it("accepts a standard or harder difficulty and rejects an unknown one", () => {
    const c = check(homeSkirmish(1).step);
    expect(validateCampaign(c)).toEqual([]);
    expect(validateCampaign({ ...c, difficulty: "harder" })).toEqual([]);
    expect(
      validateCampaign({ ...c, difficulty: "bogus" as unknown as "harder" }),
    ).toContain("unknown difficulty bogus");
  });
});

describe("session log", () => {
  function session(): SessionLog {
    let log = createSessionLog(4, C.cycles);
    let t = 0;
    let step = createCampaign({ seed: 4 });
    log = logStep(log, step, t);
    step = lifeAction(step.state, (l) => placeActivity(l, 0, 1, "sleepover"));
    log = logStep(log, step, (t += 1200));
    while (!weekOver(step.state.life)) {
      step = lifeAction(step.state, advanceDay);
      log = logStep(log, step, (t += 800));
    }
    step = endWeek(step.state);
    log = logStep(log, step, (t += 50));
    if (step.state.mode === "battle") {
      log = appendEntry(log, {
        t: t + 9000,
        cycle: 1,
        type: "turn",
        turn: 1,
        orders: [],
        chargeOrder: null,
        planningMs: 8700,
        playbackMs: 2500,
        skipped: false,
        replays: 0,
        speed: 1,
      });
    }
    return log;
  }

  it("records activity choices, doses and the week's result in order", () => {
    const log = session();
    const kinds = log.entries.map((e) => e.type);
    expect(kinds[0]).toBe("session");
    expect(log.entries).toContainEqual(
      expect.objectContaining({
        type: "activity",
        activity: "sleepover",
      }),
    );
    expect(kinds.filter((k) => k === "meds")).toHaveLength(PARAMS.life.days);
    expect(kinds).toContain("exposure");
    expect(kinds.includes("battleStarted") || kinds.includes("outcome")).toBe(
      true,
    );
  });

  it("round-trips through the JSON export and carries no identifiers", () => {
    const log = session();
    const text = exportSessionLog(log);
    expect(parseSessionLog(text)).toEqual(log);
    expect(text).not.toMatch(/"(name|email|date|user|id)"/i);
    expect(() => parseSessionLog('{"schema":2,"entries":[]}')).toThrow();
    expect(() =>
      parseSessionLog('{"schema":1,"entries":[{"type":"x"}]}'),
    ).toThrow();
  });

  it("refuses an entry that goes back in time", () => {
    const log = createSessionLog(1, 2, 100);
    expect(() =>
      appendEntry(log, { t: 50, type: "ui", action: "help", detail: "" }),
    ).toThrow(/before/);
  });
});

describe("battles with #87's rules", () => {
  /** The first risky week that ends in a full battle, life played, battle not yet built. */
  function fullWeek(): Campaign {
    for (let seed = 1; seed < 300; seed++) {
      const c = playLifeWeek(
        createCampaign({ seed }).state,
        CAMPAIGN_BOTS.risky(() => 0.5),
      );
      if (battleDue(c.life).battleKind === "full") return c;
    }
    throw new Error("no full week found");
  }
  const started = (step: CampaignStep) =>
    entriesFor(step, 0).find((e) => e.type === "battleStarted");

  it("builds the next full battle with #87's rules", () => {
    const on = endWeek(fullWeek());
    expect(on.state.battle).toMatchObject({
      kind: "full",
      maxTurns: 6,
      settings: { moveRange: 2, bigGermSize: 3, fightHeat: 1 },
    });
    expect(on.state.battle?.swarms).toEqual([]);
  });

  it("builds the next lung skirmish with #87's rules and a fifth turn", () => {
    const on = endWeek(homeSkirmish(8).before);
    expect(on.state.battle).toMatchObject({
      kind: "skirmish",
      maxTurns: 5,
      settings: { moveRange: 2, digestTurns: 1 },
    });
    expect(started(on)).toMatchObject({ game: "lung" });
  });

  it("keeps the same opening when the fight starts over", () => {
    const c = endWeek(fullWeek()).state;
    const again = restartBattle(c);
    expect(again.state.battle).toEqual(c.battle);
    expect(started(again)).toBeDefined();
  });

  it("replays a placed battle exactly from its logged orders", () => {
    const c = endWeek(fullWeek()).state;
    const start = c.battle as BattleState;
    const planner = planFromBots(BOTS.careful);
    const rng = { state: rngFromSeed(5) };
    const turns: Order[][] = [];
    // It opens in placement: the swarms go on three vessels first.
    const placement = [
      { x: 1, y: 5 },
      { x: 3, y: 3 },
      { x: 5, y: 5 },
    ];
    let played = placeSwarms(start, placement).state;
    while (!battleStatus(played).over) {
      const { orders } = planner.planTurn(played, rng);
      turns.push([...orders]);
      played = resolveTurn(played, orders).state;
    }
    let replay = battleFromLoadout(c.loadout!);
    replay = placeSwarms(replay, placement).state;
    for (const orders of turns) replay = resolveTurn(replay, orders).state;
    expect(replay).toEqual(played);
    expect(turns.length).toBeGreaterThan(1);
  });
});

describe("difficulty", () => {
  const H = PARAMS.difficulty.harder;

  /** A seed and bot whose week ends in a full battle. */
  function fullWeek(difficulty: "standard" | "harder"): Campaign {
    for (let seed = 1; seed < 300; seed++) {
      const c = playLifeWeek(
        createCampaign({ seed, difficulty }).state,
        CAMPAIGN_BOTS.risky(() => 0.5),
      );
      if (battleDue(c.life).battleKind === "full") return c;
    }
    throw new Error("no full week found");
  }

  it("leaves standard campaigns untouched", () => {
    const a = createCampaign({ seed: 1 }).state;
    const b = createCampaign({ seed: 1, difficulty: "standard" }).state;
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect("difficulty" in a).toBe(false);
  });

  it("starts a harder campaign with less energy, unless energy is given", () => {
    const c = createCampaign({ seed: 1, difficulty: "harder" }).state;
    expect(c.difficulty).toBe("harder");
    expect(c.life.energy).toBe(PARAMS.life.startEnergy - H.startEnergyLess);
    expect(
      createCampaign({ seed: 1, difficulty: "harder", energy: 6 }).state.life
        .energy,
    ).toBe(6);
  });

  /** The outcome of a home week 1 that cleared its skirmish. */
  const homeWeekEnd = (difficulty: "standard" | "harder", energy?: number) => {
    let c = createCampaign({ seed: 1, difficulty, energy }).state;
    c = playLifeWeek(c, { ...CAMPAIGN_BOTS.home(() => 0), doctor: "never" });
    return finishSkirmish(endWeek(c).state, 1, true);
  };

  /** weekEndPreview after a home week 1 that cleared its skirmish. */
  const homeCarry = (difficulty: "standard" | "harder") =>
    weekEndPreview(homeWeekEnd(difficulty)).energy;

  /** What week 2 opens with: the carried energy, less tiredness (a cleared skirmish leaves no aftermath). */
  const weekTwoEnergy = (outcome: Campaign) => {
    const next = check(nextCycle(outcome));
    expect(next.cycle).toBe(2);
    expect(next.life.aftermath).toBeNull();
    const tired = next.life.symptoms.some((s) => s.kind === "tired")
      ? C.symptoms.tiredEnergy
      : 0;
    return next.life.energy + tired;
  };

  it("recovers what the harder params say between weeks", () => {
    const outcome = homeWeekEnd("harder");
    const e = weekEndPreview(outcome).energy;
    expect(e.recovery).toBe(C.weekRecovery - H.weekRecoveryLess);
    expect(e.next).toBe(
      Math.min(PARAMS.life.maxEnergy, e.left + e.recovery + e.outcome),
    );
    // Week 2 really starts with what the preview promised.
    expect(weekTwoEnergy(outcome)).toBe(e.next);
  });

  it("caps a harder week's recovery at maxEnergy when the week ends with energy to spare", () => {
    const outcome = homeWeekEnd("harder", PARAMS.life.maxEnergy);
    const e = weekEndPreview(outcome).energy;
    // The uncapped sum overshoots, so the cap is what decides.
    expect(e.left + e.recovery + e.outcome).toBeGreaterThan(
      PARAMS.life.maxEnergy,
    );
    expect(e.next).toBe(PARAMS.life.maxEnergy);
    expect(weekTwoEnergy(outcome)).toBe(PARAMS.life.maxEnergy);
  });

  it("takes weekRecoveryLess off the recovery when it is set", () => {
    // Harder's recovery lever is 0 today (params.ts); set it to 1 here to prove the wiring.
    const h = PARAMS.difficulty.harder as { weekRecoveryLess: number };
    const saved = h.weekRecoveryLess;
    try {
      h.weekRecoveryLess = 1;
      const e = homeCarry("harder");
      expect(e.recovery).toBe(C.weekRecovery - 1);
      expect(e.next).toBe(
        Math.min(PARAMS.life.maxEnergy, e.left + e.recovery + e.outcome),
      );
      h.weekRecoveryLess = 10;
      expect(homeCarry("harder").next).toBeLessThanOrEqual(
        PARAMS.life.maxEnergy,
      );
      h.weekRecoveryLess = -10;
      expect(homeCarry("harder").next).toBe(PARAMS.life.maxEnergy);
      expect(homeCarry("standard").recovery).toBe(C.weekRecovery);
    } finally {
      h.weekRecoveryLess = saved;
    }
  });

  it("shortens the full battle only", () => {
    const full = endWeek(fullWeek("harder")).state;
    expect(full.loadout?.kind).toBe("full");
    expect(full.loadout?.maxTurns).toBe(
      PARAMS.battle.full.maxTurns - H.fullTurnsLess,
    );
    expect(full.battle?.maxTurns).toBe(
      PARAMS.battle.full.maxTurns - H.fullTurnsLess,
    );
    const skirmish = homeSkirmish(1, { difficulty: "harder" }).step.state;
    expect(skirmish.battle?.maxTurns).toBe(turnLimit(PARAMS.battle.skirmish));
    const std = endWeek(fullWeek("standard")).state;
    expect(std.loadout?.maxTurns).toBeUndefined();
  });

  it("survives a week boundary and a JSON round trip", () => {
    let c = createCampaign({ seed: 1, difficulty: "harder" }).state;
    c = playLifeWeek(c, { ...CAMPAIGN_BOTS.home(() => 0), doctor: "never" });
    c = finishSkirmish(endWeek(c).state, 1, true);
    const next = nextCycle(c).state;
    expect(next.difficulty).toBe("harder");
    const back = JSON.parse(JSON.stringify(next)) as Campaign;
    expect(back.difficulty).toBe("harder");
    expect(back).toEqual(next);
  });
});

describe("skin skirmishes", () => {
  const skin = (seed: number, grade: "cleared" | "notCleared", moves = 7) =>
    resolveSkin(startSkin(homeSkirmish(seed).before).state, grade, moves);

  it("resolves a cleared skin skirmish like a lung one", () => {
    const step = skin(3, "cleared", 7);
    const c = check(step);
    expect(c).toMatchObject({
      mode: "outcome",
      battle: null,
      loadout: null,
      battleKind: "skirmish",
    });
    const outcome = {
      game: "skin",
      grade: "cleared",
      energy: 2,
      turnsPlayed: 7,
      tissue: { health: 20, max: 20, lost: 0 },
    };
    expect(c.result).toEqual({
      kind: "skirmish",
      game: "skin",
      reasons: [],
      outcome,
    });
    expect(step.events.map((e) => e.type)).toEqual(["BattleEnded"]);
    for (const e of step.events)
      expect(e).toMatchObject({ battleKind: "skirmish", game: "skin" });
    const o = (c.result as { outcome: object }).outcome;
    expect(o).not.toHaveProperty("freeGerms");
    expect(o).not.toHaveProperty("reservoirs");
  });

  it("a notCleared skin skirmish grades notCleared, pays 1 energy and brings the aftermath", () => {
    const notCleared = check(skin(4, "notCleared", 5));
    expect(notCleared.result).toMatchObject({
      outcome: { grade: "notCleared", energy: 1 },
    });
    const next = nextCycle(notCleared).state;
    expect(next.life.aftermath).toBeTruthy();
    expect(next.history[0].score.outcomeScore.fight).toBe(
      PARAMS.score.skirmish.notCleared,
    );
  });

  it("a cleared skin skirmish scores the cleared fight and leaves no aftermath", () => {
    const next = nextCycle(check(skin(4, "cleared", 5))).state;
    expect(next.life.aftermath).toBeNull();
    expect(next.history[0].score.outcomeScore.fight).toBe(
      PARAMS.score.skirmish.cleared,
    );
    expect(PARAMS.score.skirmish.cleared).toBe(40);
  });

  // The stand-in follows players who try (#81). Measured with 4-5 strep, the digest turn and one
  // bigger strep per missed dose, seeds 1 to 400: the thoughtful player loses 0 tissue (median) in
  // a cleared skirmish, and 3 (median; range 1-4 on home weeks, 1-6 on smarter weeks) in one it
  // loses. Attacking the nearest germ also loses a median of 3 when it loses. Only zero orders
  // lose far more (median 15), and a skin skirmish takes at least one move. So this
  // compares each grade with the first COMPARED home-week lung skirmishes the thoughtful player
  // ends in it (about 6% of them are lost, so seeds up to MAX_SEED); the widest gap allowed is 4
  // tissue (8 points).
  const COMPARED = 10;
  const MAX_SEED = 400;
  for (const grade of ["cleared", "notCleared"] as const) {
    it(`scores like a lung skirmish of the same grade, tissue included (${grade})`, () => {
      const S = PARAMS.score;
      const max = PARAMS.maxTissueHealth;
      const tolerance = S.perTissue * 4;
      const lost = PARAMS.campaign.skirmish.skinTissueStandIn[grade];
      const skinTotal = nextCycle(check(skin(4, grade, 5))).state.history[0]
        .score.outcomeScore;
      expect(skinTotal.tissue).toBe(S.perTissue * (max - lost));
      expect(skinTotal.total).toBe(
        S.perTissue * (max - lost) + S.skirmish[grade] + skinTotal.clear,
      );
      let compared = 0;
      for (let seed = 1; seed <= MAX_SEED && compared < COMPARED; seed++) {
        const lungEnd = finishSkirmish(
          check(homeSkirmish(seed).step),
          seed,
          true,
        );
        const lung = nextCycle(lungEnd).state.history[0];
        if (lung.result.kind !== "skirmish") continue;
        if (lung.result.outcome.grade !== grade) continue;
        compared++;
        expect(lung.score.outcomeScore.fight).toBe(skinTotal.fight);
        expect(
          Math.abs(lung.score.outcomeScore.total - skinTotal.total),
          `seed ${seed}`,
        ).toBeLessThanOrEqual(tolerance);
      }
      expect(compared).toBe(COMPARED);
    });
  }

  it("carries the week's own reservoirs untouched, like a lung skirmish", () => {
    let checked = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { before, step } = homeSkirmish(seed, { reservoirs: [STAPH1] });
      if (step.state.battleKind !== "skirmish") continue;
      checked++;
      const c = check(resolveSkin(startSkin(before).state, "cleared", 3));
      expect(weekEndPreview(c).kept).toEqual(
        carryReservoirs(before.life.reservoirs).kept,
      );
      expect(c.life.reservoirs).toEqual(before.life.reservoirs);
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("refuses a skin skirmish out of turn", () => {
    const home = homeSkirmish(6);
    const inBattle = home.step.state;
    const inOutcome = skin(6, "cleared").state;
    const early = createCampaign({ seed: 6 }).state;
    let full: Campaign | null = null;
    for (let seed = 1; seed <= 300 && !full; seed++) {
      const c = playLifeWeek(
        createCampaign({ seed }).state,
        CAMPAIGN_BOTS.risky(() => 0.5),
      );
      if (battleDue(c.life).battleKind === "full") full = c;
    }
    expect(full).not.toBeNull();
    const cases: Campaign[] = [
      inBattle,
      inOutcome,
      early,
      full as Campaign,
      home.before,
    ];
    for (const c of cases) {
      const copy = JSON.parse(JSON.stringify(c)) as Campaign;
      expect(() => resolveSkin(c, "cleared", 3)).toThrow();
      expect(c).toEqual(copy);
    }
    for (const moves of [0, -1, 2.5]) {
      const c = startSkin(home.before).state;
      const copy = JSON.parse(JSON.stringify(c)) as Campaign;
      expect(() => resolveSkin(c, "cleared", moves)).toThrow();
      expect(c).toEqual(copy);
    }
  });

  it("validation tells a skin result from a missing battle", () => {
    const s = skin(7, "cleared");
    const r = s.state.result as Extract<CycleResult, { kind: "skirmish" }>;
    const bad = (result: CycleResult) =>
      validateCampaign({ ...s.state, result });
    expect(validateCampaign(s.state)).toEqual([]);
    expect(bad({ ...r, game: "lung" }).length).toBeGreaterThan(0);
    expect(
      validateCampaign({ ...s.state, battleKind: null }).length,
    ).toBeGreaterThan(0);
    expect(bad({ ...r, outcome: { ...r.outcome, game: "lung" } })).not.toEqual(
      [],
    );
    expect(bad({ ...r, outcome: { ...r.outcome, energy: 3 } })).not.toEqual([]);
    expect(bad({ ...r, reasons: ["exposure"] })).not.toEqual([]);
    // A cleared skin skirmish loses no tissue; a notCleared one must not record full tissue.
    expect(
      bad({
        ...r,
        outcome: { ...r.outcome, tissue: { health: 19, max: 20, lost: 1 } },
      }),
    ).not.toEqual([]);
    const notCleared = skin(7, "notCleared");
    const lr = notCleared.state.result as Extract<
      CycleResult,
      { kind: "skirmish" }
    >;
    expect(validateCampaign(notCleared.state)).toEqual([]);
    expect(
      validateCampaign({
        ...notCleared.state,
        result: {
          ...lr,
          outcome: { ...lr.outcome, tissue: { health: 20, max: 20, lost: 0 } },
        },
      }),
    ).not.toEqual([]);
    expect(
      validateCampaign({ ...s.state, loadout: { reservoirs: [] } as never }),
    ).toContain("a skin skirmish with a loadout");
  });

  it("the session log tells the games apart", () => {
    const started = startSkin(homeSkirmish(8).before);
    const step = resolveSkin(started.state, "cleared", 7);
    const log = logStep(logStep(createSessionLog(8, 10), started, 0), step, 0);
    expect(log.entries.find((e) => e.type === "outcome")).toMatchObject({
      battleKind: "skirmish",
      result: "cleared",
      game: "skin",
    });
    expect(log.entries.find((e) => e.type === "battleStarted")).toMatchObject({
      game: "skin",
    });
    let c = placeIn(check(endWeek(homeSkirmish(8).before)));
    let lung = createSessionLog(8, 10);
    while (c.mode === "battle") {
      const lungStep = battleTurn(c, []);
      c = check(lungStep);
      lung = logStep(lung, lungStep, 0);
    }
    const o = lung.entries.find((e) => e.type === "outcome");
    expect(o).toBeDefined();
    expect(o).toMatchObject({ game: "lung", reservoirs: 0 });
  });

  it("a run mixing lung and skin skirmishes finishes", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let c = createCampaign({ seed }).state;
      let skirmishes = 0;
      while (c.mode !== "done") {
        c = playLifeWeek(c, {
          ...CAMPAIGN_BOTS.home(() => 0),
          doctor: "never",
        });
        const due = battleDue(c.life);
        if (due.battleKind === "skirmish") {
          skirmishes++;
          if (c.cycle % 2 === 1) {
            c = check(
              resolveSkin(
                startSkin(c).state,
                c.cycle % 4 === 1 ? "cleared" : "notCleared",
                3,
              ),
            );
          } else {
            c = check(endWeek(c));
            c = finishSkirmish(c, seed, false);
          }
        } else {
          c = check(endWeek(c));
          while (c.mode === "battle") c = check(battleTurn(c, []));
        }
        c = check(nextCycle(c));
      }
      expect(c.history).toHaveLength(c.cycles);
      const sum = campaignSummary(c).skirmishes;
      expect(sum.cleared + sum.notCleared).toBe(skirmishes);
    }
  });
});

describe("starting a skin week", () => {
  it("moves a finished skirmish week into skin mode and logs the start", () => {
    const { before } = homeSkirmish(3);
    const step = startSkin(before);
    const c = check(step);
    expect(c).toMatchObject({
      mode: "skin",
      loadout: null,
      battle: null,
      battleKind: "skirmish",
    });
    expect(c.skin).toEqual(
      skinWeekFor({
        seed: before.seed,
        cycle: before.cycle,
        goal: before.life.goal,
        lastBoardId: before.lastSkinBoard,
      }),
    );
    expect(c.lastSkinBoard).toBe(c.skin?.boardId);
    expect(step.events).toEqual([
      {
        type: "BattleStarted",
        battleKind: "skirmish",
        game: "skin",
        reasons: [],
        hiddenGerms: 0,
      },
    ]);
  });

  it("refuses outside life mode, before the week is over, and with no skirmish due", () => {
    const home = homeSkirmish(6);
    let full: Campaign | null = null;
    for (let seed = 1; seed <= 300 && !full; seed++) {
      const c = playLifeWeek(
        createCampaign({ seed }).state,
        CAMPAIGN_BOTS.risky(() => 0.5),
      );
      if (battleDue(c.life).battleKind === "full") full = c;
    }
    expect(full).not.toBeNull();
    const cases: Campaign[] = [
      home.step.state,
      startSkin(home.before).state,
      createCampaign({ seed: 6 }).state,
      full as Campaign,
    ];
    for (const c of cases) {
      const copy = JSON.parse(JSON.stringify(c)) as Campaign;
      expect(() => startSkin(c)).toThrow();
      expect(c).toEqual(copy);
    }
  });

  it("resolves only from skin mode", () => {
    const { before } = homeSkirmish(3);
    expect(() => resolveSkin(before, "cleared", 3)).toThrow();
    const c = resolveSkin(startSkin(before).state, "cleared", 3).state;
    expect(c.skin).toBeNull();
    expect(c.mode).toBe("outcome");
  });

  it("keeps the board across weeks, clears the skin, and offers another board next", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { before } = homeSkirmish(seed);
      const started = startSkin(before).state;
      const next = check(nextCycle(check(resolveSkin(started, "cleared", 3))));
      expect(next.skin).toBeNull();
      expect(next.lastSkinBoard).toBe(started.skin?.boardId);
      const week2 = playLifeWeek(next, {
        ...CAMPAIGN_BOTS.home(() => 0),
        doctor: "never",
      });
      if (battleDue(week2.life).battleKind !== "skirmish") continue;
      expect(startSkin(week2).state.skin?.boardId).not.toBe(
        started.skin?.boardId,
      );
    }
  });

  it("nextCycle clears a skin left on the campaign", () => {
    const { before } = homeSkirmish(3);
    const c = resolveSkin(startSkin(before).state, "notCleared", 3).state;
    expect(nextCycle(c).state.skin).toBeNull();
  });
});
