import glossary from "../../GLOSSARY.md?raw";
import { ARCS } from "./arcs";
import {
  CHOICES_LABEL,
  CHOICES_SCORE_LABEL,
  OUTCOME_LABEL,
  OUTCOME_SCORE_LABEL,
} from "./scoreLabels";
import { EXPOSURE_COPY } from "./lifeOdds";
import { germName } from "../sim/germNames";
import { skinSkirmish } from "../sim/skirmish";
import { describe, expect, it } from "vitest";
import type { WeekScore } from "../sim/score";
import type { RecordResult } from "./bestScores";
import type { CycleRecord, CycleResult } from "../sim/campaign";
import type { LifeState } from "../sim/life/types";
import {
  bestBadges,
  SUMMARY_COPY,
  SUMMARY_TITLE,
  summaryCard,
  thisWeekRows,
} from "./summaryModel";

const week: WeekScore = {
  version: 5,
  choices: {
    living: 120,
    dodged: 65,
    meds: 30,
    doctorVisited: 0,
    goalMet: 0,
    total: 215,
  },
  outcomeScore: { tissue: 40, fight: 40, clear: 20, total: 100 },
  total: 315,
};
const entry = { total: 600, choices: 300, outcomeScore: 300, runs: 2, at: "x" };
const rec = (over: Partial<RecordResult>): RecordResult => ({
  entry,
  previous: entry,
  newBestTotal: false,
  newBestChoices: false,
  stored: true,
  ...over,
});

const record = (
  score: WeekScore,
  over: Partial<CycleRecord> = {},
): CycleRecord =>
  ({
    score,
    points: 14,
    goalTarget: 13,
    goalMet: false,
    exposure: 0.35,
    doctor: null,
    carried: [],
    result: battle("skirmish", "cleared", false),
    ...over,
  }) as unknown as CycleRecord;
const battle = (
  battleKind: "full" | "skirmish",
  grade: "cleared" | "contained" | "neededBackup" | "notCleared",
  exposed: boolean,
) =>
  ({
    kind: battleKind === "full" ? "battle" : "skirmish",
    ...(battleKind === "full" ? { battleKind } : { game: "lung" }),
    reasons: exposed ? ["exposure"] : [],
    outcome: {
      grade,
      game: "lung",
      tissue: { health: 19, max: 20, lost: 1 },
    },
  }) as unknown as CycleResult;

describe("thisWeekRows", () => {
  const life = (points: number) =>
    ({ goal: { points, target: 13 } }) as unknown as LifeState;
  const outcome = (grade: "cleared" | "contained" | "neededBackup") => ({
    grade,
    tissue: { health: 10, max: 20, lost: 10 },
  });
  const full = (grade: "cleared" | "contained" | "neededBackup") =>
    ({
      kind: "battle",
      battleKind: "full",
      reasons: ["exposure"],
      outcome: outcome(grade),
    }) as unknown as CycleResult;
  const odds = { value: "35%", band: "some" } as const;

  it("reads the sketch: lived, odds, fight, score", () => {
    expect(
      thisWeekRows(life(13), full("neededBackup"), odds, true, week),
    ).toEqual([
      { label: "Lived", text: "13 of 13 living points, goal met" },
      { label: "Odds", text: "35%: you were exposed anyway" },
      { label: "Fight", text: "backup arrived, tissue 10 of 20" },
      {
        label: "Score",
        text: `315 = ${CHOICES_SCORE_LABEL} 215 + ${OUTCOME_SCORE_LABEL} 100`,
      },
    ]);
  });
  it("says short of the goal and you were not exposed, without blame", () => {
    const rows = thisWeekRows(life(9), full("cleared"), odds, false, week);
    expect(rows[0].text).toBe("9 of 13 living points, short of the goal");
    expect(rows[1].text).toBe("35%: you were not exposed");
    expect(rows[2].text).toBe("all clear, tissue 10 of 20");
    expect(JSON.stringify(rows)).not.toMatch(/lost|failed|defeat|fault/i);
  });
  it("calls a big week's landing just that", () => {
    const rows = thisWeekRows(
      life(13),
      full("contained"),
      { value: "70%", band: "likely" },
      true,
      week,
    );
    expect(rows[1].text).toBe("70%: you were exposed");
    expect(rows[2].text).toBe("contained, tissue 10 of 20");
  });
  it("leaves the tissue out of a skin skirmish's Fight row", () => {
    const skin = (grade: "cleared" | "notCleared") =>
      ({
        kind: "skirmish",
        game: "skin",
        reasons: [],
        outcome: skinSkirmish(grade, 6),
      }) as CycleResult;
    expect(
      thisWeekRows(life(13), skin("cleared"), odds, false, week)[2].text,
    ).toBe("all quiet");
    expect(
      thisWeekRows(life(13), skin("notCleared"), odds, false, week)[2].text,
    ).toBe("still stirring");
  });
  it("keeps the tissue in a lung skirmish's Fight row", () => {
    const lung = {
      kind: "skirmish",
      game: "lung",
      reasons: [],
      outcome: {
        game: "lung",
        grade: "notCleared",
        tissue: { health: 10, max: 20, lost: 10 },
        energy: 1,
        turnsPlayed: 5,
      },
    } as CycleResult;
    expect(thisWeekRows(life(13), lung, odds, false, week)[2].text).toBe(
      "still stirring, tissue 10 of 20",
    );
  });
  it("uses All quiet and Still stirring for a skirmish", () => {
    const skirmish = (grade: "cleared" | "notCleared") =>
      ({
        kind: "skirmish",
        game: "lung",
        reasons: [],
        outcome: {
          game: "lung",
          grade,
          tissue: { health: 10, max: 20, lost: 10 },
          energy: 1,
          turnsPlayed: 5,
        },
      }) as CycleResult;
    expect(
      thisWeekRows(life(13), skirmish("cleared"), odds, false, week)[2].text,
    ).toBe("all quiet, tissue 10 of 20");
    expect(
      thisWeekRows(life(13), skirmish("notCleared"), odds, false, week)[2].text,
    ).toBe("still stirring, tissue 10 of 20");
  });
});

describe("bestBadges", () => {
  it("says New best, and nothing else, when it is one", () => {
    expect(bestBadges(rec({ newBestTotal: true }))).toEqual([
      { text: SUMMARY_COPY.newBest, isNew: true },
    ]);
  });
  it("otherwise names the best", () => {
    expect(bestBadges(rec({}))).toEqual([
      { text: SUMMARY_COPY.best(600), isNew: false },
    ]);
  });
  it("adds the best choices only when a previous best exists", () => {
    expect(bestBadges(rec({ newBestChoices: true }))).toEqual([
      { text: SUMMARY_COPY.best(600), isNew: false },
      { text: SUMMARY_COPY.bestChoices, isNew: true },
    ]);
    expect(
      bestBadges(rec({ newBestChoices: true, previous: null })),
    ).toHaveLength(1);
  });
  it("is empty without a saved record", () => {
    expect(bestBadges(null)).toEqual([]);
    expect(bestBadges(rec({ stored: false, entry: null }))).toEqual([]);
  });
});

describe("summaryCard", () => {
  const summer = ARCS[1]!;
  const totals = { choices: 430, outcomeScore: 200, total: 630 };
  const card = (...weeks: CycleRecord[]) =>
    summaryCard(summer, weeks, 2, totals, null);
  const texts = (r: CycleRecord) => card(r).weeks[0]!.lines.map((l) => l.text);

  it("is titled as GLOSSARY.md says: Reflect, the third beat of Plan, Battle, Reflect", () => {
    expect(glossary).toContain(`Its title is ${SUMMARY_TITLE}.`);
  });

  it("shows a battle week as six short lines", () => {
    const c = card(
      record(week, {
        exposure: 0.75,
        result: battle("full", "contained", true),
        carried: [{ kind: "staph", size: 1, hidden: true }],
      }),
    );
    expect(c.weeks[0]).toMatchObject({ head: "Week 1", total: 315 });
    expect(c.weeks[0]!.lines.map((l) => l.text)).toEqual([
      "14/13",
      SUMMARY_COPY.odds("75%", true),
      "Contained",
      "19/20",
      SUMMARY_COPY.visits.none,
      SUMMARY_COPY.carried(1),
    ]);
  });

  it("shows every carried germ, and names them for screen readers", () => {
    const carried = (["staph", "aspergillus"] as const).map((kind) => ({
      kind,
      size: 1,
      hidden: true,
    }));
    const line = card(record(week, { carried })).weeks[0]!.lines.at(-1)!;
    expect(line.icon).toEqual({ germs: ["staph", "aspergillus"] });
    expect(line.label).toContain(germName("staph"));
    expect(line.label).toContain(germName("aspergillus"));
  });

  it("says each grade in the glossary's words, exposed or not", () => {
    const said = (result: CycleResult, exposure = 0.35) =>
      texts(record(week, { exposure, result })).slice(1, 3);
    expect(said(battle("full", "cleared", false))).toEqual([
      SUMMARY_COPY.odds("35%", false),
      "All clear",
    ]);
    expect(said(battle("full", "neededBackup", true), 0.7)).toEqual([
      SUMMARY_COPY.odds("70%", true),
      "Backup arrived",
    ]);
    expect(said(battle("skirmish", "cleared", false), 0.02)).toEqual([
      SUMMARY_COPY.odds(EXPOSURE_COPY.under5, false),
      "All quiet",
    ]);
    expect(said(battle("skirmish", "notCleared", false))[1]).toBe(
      "Still stirring",
    );
  });

  it("gives a skin skirmish no tissue reading, and keeps its line so the weeks line up", () => {
    const skin = {
      kind: "skirmish",
      game: "skin",
      reasons: [],
      outcome: skinSkirmish("notCleared", 6),
    } as CycleResult;
    const tissue = card(record(week, { result: skin })).weeks[0]!.lines[3]!;
    expect(tissue.text).toBe(SUMMARY_COPY.onSkin);
    expect(tissue.meter).toBeUndefined();
  });

  it("says when the doctor was visited", () => {
    const visit = (timing: "early" | "late") =>
      texts(
        record(week, {
          doctor: { timing, finding: "viral" } as CycleRecord["doctor"],
        }),
      )[4];
    expect(visit("early")).toBe(SUMMARY_COPY.visits.early);
    expect(visit("late")).toBe(SUMMARY_COPY.visits.late);
  });

  it("counts the goals met and closes warmly for none, one and both", () => {
    const met = record(week, { goalMet: true });
    const not = record(week);
    const all = [card(not, not), card(met, not), card(met, met)];
    expect(all.map((c) => c.goals.met)).toEqual([0, 1, 2]);
    expect(all.map((c) => c.goals.text)).toEqual([
      SUMMARY_COPY.goals(0, 2),
      SUMMARY_COPY.goals(1, 2),
      SUMMARY_COPY.goals(2, 2),
    ]);
    expect(new Set(all.map((c) => c.closing)).size).toBe(3);
  });

  it("splits the total into what you control and what includes the dice", () => {
    expect(card(record(week), record(week)).score).toEqual({
      label: SUMMARY_COPY.total,
      total: 630,
      badges: [],
      choices: {
        label: CHOICES_LABEL,
        value: 430,
        caption: SUMMARY_COPY.choicesCaption,
      },
      outcome: {
        label: OUTCOME_LABEL,
        value: 200,
        caption: SUMMARY_COPY.outcomeCaption,
      },
    });
  });

  it("keeps every part of the score in the details, a column per week", () => {
    const met: WeekScore = {
      ...week,
      choices: { ...week.choices, goalMet: 40, total: 255 },
      total: 355,
    };
    const { parts } = SUMMARY_COPY;
    const d = card(record(week), record(met)).details;
    expect(d.weeks).toEqual(["Week 1", "Week 2"]);
    expect(d.rows.map((r) => [r.label, ...r.values])).toEqual([
      [CHOICES_LABEL, 215, 255],
      [parts.living, 120, 120],
      [parts.dodged, 65, 65],
      [parts.meds, 30, 30],
      [parts.doctorVisited, 0, 0],
      [parts.goalMet, 0, 40],
      [OUTCOME_LABEL, 100, 100],
      [parts.tissue, 40, 40],
      [parts.fight, 40, 40],
      [parts.clear, 20, 20],
    ]);
  });

  it("never blames", () => {
    const worst = record(week, {
      result: battle("full", "neededBackup", true),
      carried: [{ kind: "staph", size: 1, hidden: true }],
    });
    expect(JSON.stringify(card(worst, worst))).not.toMatch(
      /lost|fail|defeat|fault/i,
    );
  });
});
