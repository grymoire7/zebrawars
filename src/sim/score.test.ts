import { describe, expect, it } from "vitest";
import type { CycleResult } from "./campaign";
import { createLife, placeActivity } from "./life/calendar";
import type {
  ActivityId,
  Dose,
  DoctorVisit,
  ExposureRoll,
  LifeState,
  Symptom,
} from "./life/types";
import { activityDef } from "./life/activities";
import { PARAMS } from "./params";
import type { BattleGrade } from "./types";
import {
  campaignScore,
  activityChoices,
  plannedChoices,
  weekChoices,
  weekOutcomeScore,
  weekScore,
} from "./score";

// Hand-built weeks: a fresh life with the finished-week fields overridden.

const roll = (activity: ActivityId): ExposureRoll => ({
  day: 0,
  slot: 0,
  activity,
  kind: activityDef(activity).exposure.kind,
  chance: activityDef(activity).exposure.chance,
  roll: 0.99,
  exposed: false,
});

const dose = (day: number, taken: boolean, week = 1): Dose => ({
  week,
  day,
  taken,
  cause: taken ? "tapped" : "skipped",
});

const week = (over: Partial<LifeState> = {}): LifeState => ({
  ...createLife({ seed: 1 }),
  goal: { points: 0, target: PARAMS.life.goalTarget },
  ...over,
});

const visit = (
  timing: "early" | "late",
  finding: "reservoir" | "viral",
): DoctorVisit => ({ day: 1, slot: 0, timing, finding, energy: 0 });

const fever: Symptom = { kind: "lowFever", day: 0 };

const battle = (grade: BattleGrade, health: number): CycleResult => ({
  kind: "battle",
  battleKind: "full",
  reasons: [],
  outcome: {
    grade,
    backupReasons: [],
    freeGerms: 0,
    reservoirs: [],
    tissue: {
      health,
      max: PARAMS.maxTissueHealth,
      lost: PARAMS.maxTissueHealth - health,
    },
    energy: 0,
    turnsPlayed: 0,
  },
});

const skirmish = (
  grade: "cleared" | "notCleared",
  health: number,
  game: "lung" | "skin" = "lung",
): CycleResult => ({
  kind: "skirmish",
  game,
  reasons: [],
  outcome: {
    game,
    grade,
    tissue: {
      health,
      max: PARAMS.maxTissueHealth,
      lost: PARAMS.maxTissueHealth - health,
    },
    energy: 0,
    turnsPlayed: 0,
  },
});

describe("Choices", () => {
  it("pays ten per life point", () => {
    expect(weekChoices(week({ goal: { points: 12, target: 12 } })).living).toBe(
      120,
    );
  });

  it("pays the avoided chance for a smarter activity, nothing for a risky one", () => {
    expect(weekChoices(week({ rolls: [roll("yardIndoor")] })).dodged).toBe(25);
    expect(weekChoices(week({ rolls: [roll("beach")] })).dodged).toBe(21);
    expect(
      weekChoices(week({ rolls: [roll("yard"), roll("lake"), roll("band")] }))
        .dodged,
    ).toBe(0);
    expect(
      weekChoices(week({ rolls: [roll("yardIndoor"), roll("beach")] })).dodged,
    ).toBe(46);
  });

  it("pays per dose taken this week and drops that much per skipped dose", () => {
    const pre = dose(2, true, 0);
    const taken = week({
      doses: [pre, dose(0, true), dose(1, true), dose(2, true)],
    });
    const skipped = week({
      doses: [pre, dose(0, true), dose(1, false), dose(2, true)],
    });
    expect(weekChoices(taken).meds).toBe(3 * PARAMS.score.perDose);
    expect(weekChoices(skipped).meds).toBe(2 * PARAMS.score.perDose);
  });

  it("adds the goal bonus only when the goal is met, and keeps the total consistent", () => {
    const met = weekChoices(week({ goal: { points: 12, target: 12 } }));
    expect(met.goalMet).toBe(PARAMS.score.goal);
    expect(met.total).toBe(met.living + met.goalMet);
    expect(
      weekChoices(week({ goal: { points: 11, target: 12 } })).goalMet,
    ).toBe(0);
  });

  it("counts a late night's dose at one minus its slip chance, slipped or not", () => {
    let l = createLife({ seed: 1 });
    l = placeActivity(l, 1, 1, "game").state;
    const taken = {
      ...l,
      doses: [dose(0, true), dose(1, true), dose(2, true)],
    };
    const slipped = {
      ...l,
      doses: [
        dose(0, true),
        { ...dose(1, false), cause: "slipped" as const },
        dose(2, true),
      ],
    };
    const per = PARAMS.score.perDose;
    expect(weekChoices(taken).meds).toBe(2.5 * per);
    expect(weekChoices(slipped).meds).toBe(2.5 * per);
    // A forced or actual miss is 0 for the day.
    expect(
      weekChoices({
        ...l,
        doses: [dose(0, true), dose(1, false), dose(2, true)],
      }).meds,
    ).toBe(2 * per);
    expect(plannedChoices(l).meds).toBe(2.5 * per);
  });

  it("pays for checking a symptom, early more than late, a viral visit the same", () => {
    const base = { symptoms: [fever] };
    expect(
      weekChoices(week({ ...base, doctor: visit("early", "reservoir") }))
        .doctorVisited,
    ).toBe(20);
    expect(
      weekChoices(week({ ...base, doctor: visit("early", "viral") }))
        .doctorVisited,
    ).toBe(20);
    expect(
      weekChoices(week({ ...base, doctor: visit("late", "reservoir") }))
        .doctorVisited,
    ).toBe(10);
    expect(weekChoices(week(base)).doctorVisited).toBe(0);
    expect(
      weekChoices(week({ doctor: visit("early", "viral") })).doctorVisited,
    ).toBe(0);
  });

  it("sums its parts", () => {
    const c = weekChoices(
      week({
        goal: { points: 10, target: 12 },
        rolls: [roll("yardIndoor")],
        symptoms: [fever],
        doctor: visit("early", "reservoir"),
        doses: [dose(0, true), dose(1, true), dose(2, true)],
      }),
    );
    expect(c).toEqual({
      living: 100,
      dodged: 25,
      meds: 90,
      doctorVisited: 20,
      goalMet: 0,
      total: 235,
    });
  });
});

describe("Outcome", () => {
  it("scores a quiet week 100 with nothing carried", () => {
    expect(weekOutcomeScore({ kind: "quiet" }, 0)).toEqual({
      tissue: 40,
      fight: 40,
      clear: 20,
      total: 100,
    });
  });

  it("scores full battles by grade and tissue kept", () => {
    expect(weekOutcomeScore(battle("cleared", 20), 0).total).toBe(100);
    expect(weekOutcomeScore(battle("contained", 15), 0)).toMatchObject({
      tissue: 30,
      fight: 20,
    });
    expect(weekOutcomeScore(battle("neededBackup", 8), 0)).toMatchObject({
      tissue: 16,
      fight: 10,
    });
  });

  it("scores a skirmish cleared or notCleared", () => {
    expect(weekOutcomeScore(skirmish("cleared", 20), 0).fight).toBe(40);
    expect(weekOutcomeScore(skirmish("notCleared", 20), 0).fight).toBe(20);
  });

  it("scores a skin and a lung skirmish alike", () => {
    for (const grade of ["cleared", "notCleared"] as const)
      expect(weekOutcomeScore(skirmish(grade, 13, "skin"), 0)).toEqual(
        weekOutcomeScore(skirmish(grade, 13, "lung"), 0),
      );
  });

  it("takes ten off the clear part per carried reservoir, never below zero", () => {
    const r = battle("contained", 20);
    expect(weekOutcomeScore(r, 1).clear).toBe(10);
    expect(weekOutcomeScore(r, 2).clear).toBe(0);
    expect(weekOutcomeScore(r, 5).clear).toBe(0);
  });
});

describe("week and campaign totals", () => {
  it("adds Choices and Outcome", () => {
    const w = weekScore(
      week({ goal: { points: 5, target: 12 } }),
      { kind: "quiet" },
      0,
    );
    expect(w.total).toBe(w.choices.total + w.outcomeScore.total);
    expect(w.version).toBe(PARAMS.score.version);
  });

  it("sums weeks into Choices, Outcome and a total", () => {
    const a = weekScore(
      week({ goal: { points: 10, target: 12 } }),
      battle("cleared", 20),
      0,
    );
    const b = weekScore(
      week({ goal: { points: 4, target: 12 } }),
      { kind: "quiet" },
      1,
    );
    const t = campaignScore([a, b]);
    expect(t.choices).toBe(a.choices.total + b.choices.total);
    expect(t.outcomeScore).toBe(a.outcomeScore.total + b.outcomeScore.total);
    expect(t.total).toBe(t.choices + t.outcomeScore);
  });

  it("has no negative part on any input", () => {
    const w = weekScore(week(), battle("neededBackup", 0), 9);
    for (const n of [
      ...Object.values(w.choices),
      ...Object.values(w.outcomeScore),
      w.total,
    ])
      expect(n).toBeGreaterThanOrEqual(0);
  });
});

describe("plannedChoices", () => {
  it("counts an empty fresh week as its default doses only", () => {
    const p = plannedChoices(createLife({ seed: 1 }));
    expect(p.living).toBe(0);
    expect(p.dodged).toBe(0);
    expect(p.meds).toBe(PARAMS.score.perDose * PARAMS.life.days);
    expect(p.total).toBe(p.meds);
  });

  it("adds placed activities: points and the odds a smarter version pushes", () => {
    let l = createLife({ seed: 1 });
    l = placeActivity(l, 0, 0, "yardIndoor").state;
    const p = plannedChoices(l);
    expect(p.living).toBe(
      PARAMS.score.perPoint * activityDef("yardIndoor").points,
    );
    expect(p.dodged).toBe(25);
    expect(p.total).toBe(
      p.living + p.dodged + p.meds + p.doctorVisited + p.goalMet,
    );
  });

  it("matches weekChoices once nothing is left to play", () => {
    const done = week({
      day: PARAMS.life.days,
      goal: { points: 11, target: PARAMS.life.goalTarget },
      doses: [dose(0, true), dose(1, false), dose(2, true)],
    });
    expect(plannedChoices(done)).toEqual(weekChoices(done));
  });
});

describe("a goal override", () => {
  it("createLife takes the target, and the bonus follows it", () => {
    expect(createLife({ seed: 1, goalTarget: 13 }).goal.target).toBe(13);
    const at = (points: number) =>
      weekChoices(week({ day: PARAMS.life.days, goal: { points, target: 13 } }))
        .goalMet;
    expect(at(12)).toBe(0);
    expect(at(13)).toBe(PARAMS.score.goal);
  });
});

describe("activityChoices", () => {
  it("is points only for a base activity", () => {
    expect(activityChoices("yard")).toEqual({
      living: 40,
      dodged: 0,
      total: 40,
    });
    expect(activityChoices("lake")).toEqual({
      living: 50,
      dodged: 0,
      total: 50,
    });
  });

  it("adds the landing chance a smarter version avoids", () => {
    expect(activityChoices("yardIndoor")).toEqual({
      living: 30,
      dodged: 25,
      total: 55,
    });
    expect(activityChoices("beach")).toEqual({
      living: 40,
      dodged: 21,
      total: 61,
    });
  });

  it("keeps the risky version's life points above the smarter one's", () => {
    expect(activityChoices("yard").living).toBeGreaterThan(
      activityChoices("yardIndoor").living,
    );
    expect(activityChoices("lake").living).toBeGreaterThan(
      activityChoices("beach").living,
    );
  });

  it("is nothing for the doctor visit", () => {
    expect(activityChoices("doctor").total).toBe(0);
  });
});
