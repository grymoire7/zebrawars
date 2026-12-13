import glossary from "../../GLOSSARY.md?raw";
import { ARCS } from "./arcs";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";
import { skinSkirmish } from "../sim/skirmish";
import { describe, expect, it } from "vitest";
import type { WeekScore } from "../sim/score";
import type { RecordResult } from "./bestScores";
import type { CycleRecord, CycleResult } from "../sim/campaign";
import type { LifeState } from "../sim/life/types";
import {
  DOCTOR_VISITED_LABEL,
  bestLines,
  goalsHeadline,
  summerEnding,
  SUMMARY_TITLE,
  scoreCard,
  summerOddsRow,
  SUMMARY_COPY,
  summaryText,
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
    goalMet: false,
    exposure: 0.35,
    result: {
      kind: "skirmish",
      game: "lung",
      reasons: [],
      outcome: { grade: "cleared" },
    },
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
    outcome: { grade },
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

describe("a met goal", () => {
  const met: WeekScore = {
    ...week,
    choices: { ...week.choices, goalMet: 40, total: 255 },
    total: 355,
  };
  it("shows the +40 on the summary", () => {
    expect(
      scoreCard(
        [record(met)],
        2,
        { choices: 255, outcomeScore: 100, total: 355 },
        null,
      ).weeks[0].choices,
    ).toContain("goal met +40");
  });
});

describe("bestLines", () => {
  it("says New best when it is one", () => {
    expect(bestLines(rec({ newBestTotal: true }))).toEqual([
      "New best on this summer!",
    ]);
  });
  it("otherwise names the best", () => {
    expect(bestLines(rec({}))).toEqual(["Best on this summer: 600"]);
  });
  it("adds the best-choices line only when a previous best exists", () => {
    expect(bestLines(rec({ newBestChoices: true }))).toHaveLength(2);
    expect(
      bestLines(rec({ newBestChoices: true, previous: null })),
    ).toHaveLength(1);
  });
  it("is empty without a saved record", () => {
    expect(bestLines(null)).toEqual([]);
    expect(bestLines(rec({ stored: false, entry: null }))).toEqual([]);
  });
});

describe("scoreCard", () => {
  it("is titled as GLOSSARY.md says: Reflect, the third beat of Plan, Battle, Reflect", () => {
    expect(glossary).toContain(`Its title is ${SUMMARY_TITLE}.`);
  });
  it("lists every part per week and a total row", () => {
    const card = scoreCard(
      [record(week), record(week)],
      2,
      { choices: 430, outcomeScore: 200, total: 630 },
      null,
    );
    expect(card.weeks).toHaveLength(2);
    expect(card.weeks[0]).toEqual({
      head: "Week 1: 315",
      odds: "Odds 35%, you were not exposed. All quiet.",
      choices: `${CHOICES_SCORE_LABEL} 215: living 120, odds pushed 65, routine kept 30, ${DOCTOR_VISITED_LABEL} 0`,
      outcomeScore: `${OUTCOME_SCORE_LABEL} 100: tissue 40, fight 40, clear 20`,
    });
    expect(card.total).toBe(
      `Total: ${CHOICES_SCORE_LABEL} 430 + ${OUTCOME_SCORE_LABEL} 200 = 630`,
    );
    expect(card.best).toEqual([]);
    expect(card.headline).toBe("Goals met: 0 of 2. A quieter summer.");
  });
  it("counts the met goals in the headline", () => {
    const met = record(week, { goalMet: true });
    expect(
      scoreCard(
        [met, met],
        2,
        { choices: 430, outcomeScore: 200, total: 630 },
        null,
      ).headline,
    ).toBe("Goals met: 2 of 2. You lived it fully.");
  });
});

describe("goalsHeadline", () => {
  it("reads 2, 1 and 0 of 2 plainly", () => {
    expect(goalsHeadline(2, 2)).toBe("Goals met: 2 of 2. You lived it fully.");
    expect(goalsHeadline(1, 2)).toBe("Goals met: 1 of 2. One goal met.");
    expect(goalsHeadline(0, 2)).toBe("Goals met: 0 of 2. A quieter summer.");
  });
});

describe("summerOddsRow", () => {
  const row = (exposure: number, result: CycleResult) =>
    summerOddsRow(record(week, { exposure, result }));
  it("says each full-battle grade, exposed or not", () => {
    expect(row(0.35, battle("full", "cleared", false))).toBe(
      "Odds 35%, you were not exposed. All clear.",
    );
    expect(row(0.7, battle("full", "contained", true))).toBe(
      "Odds 70%, you were exposed. Contained.",
    );
    expect(row(0.7, battle("full", "neededBackup", true))).toBe(
      "Odds 70%, you were exposed. Backup arrived.",
    );
    expect(row(0.35, battle("full", "contained", false))).toBe(
      "Odds 35%, you were not exposed. Contained.",
    );
  });
  it("uses All quiet and Still stirring for a skirmish", () => {
    expect(row(0.02, battle("skirmish", "cleared", false))).toBe(
      "Odds under 5%, you were not exposed. All quiet.",
    );
    expect(row(0.35, battle("skirmish", "notCleared", false))).toBe(
      "Odds 35%, you were not exposed. Still stirring.",
    );
  });
  it("never blames", () => {
    const all = [
      goalsHeadline(0, 2),
      goalsHeadline(1, 2),
      row(0.7, battle("full", "neededBackup", true)),
      row(0.35, battle("skirmish", "notCleared", false)),
    ].join(" ");
    expect(all).not.toMatch(/lost|failed|defeat|fault/i);
  });
});

describe("summerEnding", () => {
  const summer = ARCS[1]!;
  it("picks the line from goals met, warm for each", () => {
    const none = summerEnding(summer, 0, 2, false);
    const one = summerEnding(summer, 1, 2, false);
    const all = summerEnding(summer, 2, 2, false);
    expect(none).toHaveLength(1);
    expect(new Set([none[0], one[0], all[0]]).size).toBe(3);
    expect(none[0]).toMatch(/quieter summer/);
    for (const l of [...none, ...one, ...all])
      expect(l).not.toMatch(/lost|fail|defeat|your fault/i);
  });
  it("adds the saved line only when the best score was saved", () => {
    expect(summerEnding(summer, 1, 2, true)).toEqual([
      summerEnding(summer, 1, 2, false)[0],
      "Your best score is saved.",
    ]);
  });
  it("is empty for an arc that is not the summer", () => {
    expect(summerEnding(ARCS[0]!, 2, 2, true)).toEqual([]);
  });
});

describe("summaryText", () => {
  const sum = {
    weeks: 3,
    points: 240,
    grades: { cleared: 1, contained: 1, neededBackup: 1 },
    skirmishes: { cleared: 0, notCleared: 2 },
    doctorVisits: 0,
    earlyVisits: 0,
    reservoirsLeft: 0,
  };
  it("counts every battle grade and every skirmish in the lead", () => {
    expect(summaryText(sum).lead).toBe(SUMMARY_COPY.lead(240, 3, 3, 2));
  });
  it("says what is still carried over at the end, or that nothing is", () => {
    const none = summaryText(sum).notes.join(" ");
    const two = summaryText({ ...sum, reservoirsLeft: 2 }).notes.join(" ");
    expect(none).toContain(SUMMARY_COPY.nothingCarried);
    expect(none).not.toContain(SUMMARY_COPY.carried(0));
    expect(two).toContain(SUMMARY_COPY.carried(2));
    expect(two).not.toContain(SUMMARY_COPY.nothingCarried);
  });
  it("counts the early doctor visits only when there was one", () => {
    const notes = (doctorVisits: number, earlyVisits: number) =>
      summaryText({ ...sum, doctorVisits, earlyVisits }).notes.join(" ");
    expect(notes(2, 1)).toContain(SUMMARY_COPY.doctorVisits(2, 1));
    expect(notes(2, 0)).toContain(SUMMARY_COPY.doctorVisits(2, 0));
    expect(SUMMARY_COPY.doctorVisits(2, 1)).toContain("(1 early)");
    expect(SUMMARY_COPY.doctorVisits(2, 0)).not.toContain("early");
  });
});
