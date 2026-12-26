import type { CycleRecord, CycleResult } from "../sim/campaign";
import { germName } from "../sim/germNames";
import type { LifeState } from "../sim/life/types";
import type { CampaignScore, WeekScore } from "../sim/score";
import { showsTissue } from "../sim/skirmish";
import type {
  ScoreBadge,
  ScoreRow,
  SummaryCardModel,
  WeekTile,
  WeekTileLine,
} from "../ui/interlude";
import type { ArcDef } from "./arcs";
import type { RecordResult } from "./bestScores";
import { oddsLabel, type WeekOdds } from "./lifeOdds";
import {
  CHOICES_LABEL,
  CHOICES_SCORE_LABEL,
  OUTCOME_LABEL,
  OUTCOME_SCORE_LABEL,
} from "./scoreLabels";

// The campaign-complete score view (docs/specs/b1a-design.md 1.6). Plain and non-blaming:
// Choices is what you control, Outcome includes the dice; nothing is subtracted or shamed.

/** The summary card's title: the Reflect beat of Plan, Battle, Reflect (GLOSSARY.md). */
export const SUMMARY_TITLE = "Reflect";

/** The summary card's words. The lines are short: each sits beside a small picture. */
export const SUMMARY_COPY = {
  goals: (met: number, of: number): string => `${met} of ${of} goals`,
  week: (n: number): string => `Week ${n}`,
  /** What each picture stands for, read out before its line. */
  lineLabels: {
    lived: "Living points",
    odds: "Odds",
    fight: "Fight",
    tissue: "Tissue health",
    where: "Where",
    doctor: "Doctor",
    carried: "Carried over",
  },
  odds: (value: string, exposed: boolean): string =>
    `${value}, ${exposed ? "exposed" : "not exposed"}`,
  /** A skin skirmish has no tissue health. */
  onSkin: "On the skin",
  visits: { early: "Early visit", late: "Late visit", none: "No visit" },
  carried: (n: number): string =>
    n === 0 ? "None carried" : `${n} carried over`,
  total: "Score",
  choicesCaption: "what you control",
  outcomeCaption: "including dice",
  newBest: "New best!",
  best: (total: number): string => `Best: ${total}`,
  bestChoices: "Best choices yet!",
  details: "How the score adds up",
  detailsBack: "Back",
  /** The details' rows under each part of the score. */
  parts: {
    living: "Living",
    dodged: "Odds pushed",
    meds: "Routine kept",
    doctorVisited: "Doctor visited",
    goalMet: "Goal met",
    tissue: "Tissue",
    fight: "Fight",
    clear: "Clear",
  },
  framing: `Infections happen whatever you do. The ${CHOICES_SCORE_LABEL} is the part you control. The ${OUTCOME_SCORE_LABEL} includes the dice.`,
} as const;

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** One labelled row of the outcome card's "This week" block. */
export interface WeekRow {
  readonly label: string;
  readonly text: string;
}

const FIGHT_WORD = {
  cleared: "all clear",
  contained: "contained",
  neededBackup: "backup arrived",
} as const;

const SKIRMISH_WORD = {
  cleared: "all quiet",
  notCleared: "still stirring",
} as const;

/** How the week's fight went, in a word or two (lower case). */
const fightWord = (result: CycleResult): string =>
  result.kind === "skirmish"
    ? SKIRMISH_WORD[result.outcome.grade]
    : FIGHT_WORD[result.outcome.grade];

/**
 * The "This week" block (outcomes design 4.2): how you lived, the odds and what happened, the
 * fight, and the score as Choices plus Outcome. Display only; the numbers come from `weekScore`.
 */
export function thisWeekRows(
  life: LifeState,
  result: CycleResult,
  odds: Pick<WeekOdds, "value" | "band">,
  exposed: boolean,
  score: WeekScore,
): WeekRow[] {
  const { points, target } = life.goal;
  const happened = exposed
    ? odds.band === "likely"
      ? "you were exposed"
      : "you were exposed anyway"
    : "you were not exposed";
  const { tissue } = result.outcome;
  const word = fightWord(result);
  const fight =
    result.kind === "skirmish" && !showsTissue(result.outcome)
      ? word
      : `${word}, tissue ${tissue.health} of ${tissue.max}`;
  return [
    {
      label: "Lived",
      text: `${points} of ${target} living points, ${points >= target ? "goal met" : "short of the goal"}`,
    },
    { label: "Odds", text: `${odds.value}: ${happened}` },
    { label: "Fight", text: fight },
    {
      label: "Score",
      text: `${score.total} = ${CHOICES_SCORE_LABEL} ${score.choices.total} + ${OUTCOME_SCORE_LABEL} ${score.outcomeScore.total}`,
    },
  ];
}

/** The badges beside the total; empty when nothing could be saved. */
export function bestBadges(rec: RecordResult | null): ScoreBadge[] {
  if (!rec || !rec.stored || !rec.entry) return [];
  if (rec.newBestTotal) return [{ text: SUMMARY_COPY.newBest, isNew: true }];
  const best = { text: SUMMARY_COPY.best(rec.entry.total), isNew: false };
  return rec.newBestChoices && rec.previous
    ? [best, { text: SUMMARY_COPY.bestChoices, isNew: true }]
    : [best];
}

function tissueLine(result: CycleResult): WeekTileLine {
  const labels = SUMMARY_COPY.lineLabels;
  if (result.kind === "skirmish" && !showsTissue(result.outcome))
    return {
      icon: { emoji: "✋" },
      label: labels.where,
      text: SUMMARY_COPY.onSkin,
    };
  const { health, max } = result.outcome.tissue;
  return {
    icon: { emoji: "🫁" },
    label: labels.tissue,
    text: `${health}/${max}`,
    meter: { share: health / max, tone: "tissue" },
  };
}

function carriedLine(carried: CycleRecord["carried"]): WeekTileLine {
  const text = SUMMARY_COPY.carried(carried.length);
  if (carried.length === 0)
    return {
      icon: { emoji: "✓" },
      label: SUMMARY_COPY.lineLabels.carried,
      text,
    };
  return {
    icon: { germs: carried.map((r) => r.kind) },
    label: carried.map((r) => germName(r.kind)).join(", "),
    text,
  };
}

/**
 * A week in the order it was lived: the points, the odds, the fight and what it left. Always six
 * lines: `.zw-int-weeks` in styles.css counts them to keep the weeks in step.
 */
function weekTile(h: CycleRecord, i: number): WeekTile {
  const labels = SUMMARY_COPY.lineLabels;
  return {
    head: SUMMARY_COPY.week(i + 1),
    total: h.score.total,
    lines: [
      {
        icon: { emoji: "☀️" },
        label: labels.lived,
        text: `${h.points}/${h.goalTarget}`,
        meter: { share: Math.min(1, h.points / h.goalTarget), tone: "goal" },
      },
      {
        icon: { pie: h.exposure },
        label: labels.odds,
        text: SUMMARY_COPY.odds(
          oddsLabel(h.exposure).value,
          h.result.reasons.includes("exposure"),
        ),
      },
      {
        icon: { emoji: "🛡️" },
        label: labels.fight,
        text: capital(fightWord(h.result)),
      },
      tissueLine(h.result),
      {
        icon: { emoji: "🏥" },
        label: labels.doctor,
        text: SUMMARY_COPY.visits[h.doctor?.timing ?? "none"],
      },
      carriedLine(h.carried),
    ],
  };
}

/** Every part of the score, a value per week, each group under its total. */
function scoreRows(scores: readonly WeekScore[]): ScoreRow[] {
  const parts = SUMMARY_COPY.parts;
  const row = (
    label: string,
    value: (w: WeekScore) => number,
    group?: ScoreRow["group"],
  ): ScoreRow => ({ label, values: scores.map(value), group });
  return [
    row(CHOICES_LABEL, (w) => w.choices.total, "choices"),
    row(parts.living, (w) => w.choices.living),
    row(parts.dodged, (w) => w.choices.dodged),
    row(parts.meds, (w) => w.choices.meds),
    row(parts.doctorVisited, (w) => w.choices.doctorVisited),
    row(parts.goalMet, (w) => w.choices.goalMet),
    row(OUTCOME_LABEL, (w) => w.outcomeScore.total, "outcome"),
    row(parts.tissue, (w) => w.outcomeScore.tissue),
    row(parts.fight, (w) => w.outcomeScore.fight),
    row(parts.clear, (w) => w.outcomeScore.clear),
  ];
}

/** The closing line from how many goals were met: warm either way. */
function closingLine(arc: ArcDef, met: number, of: number): string {
  const play = arc.play;
  if (play.kind !== "campaign") return "";
  return met >= of ? play.endAll : met === 0 ? play.endNone : play.endSome;
}

/** The finished summer at a glance, with the score's parts behind a button. */
export function summaryCard(
  arc: ArcDef,
  history: readonly CycleRecord[],
  cycles: number,
  totals: CampaignScore,
  rec: RecordResult | null,
): SummaryCardModel {
  const met = history.filter((h) => h.goalMet).length;
  const weeks = history.map(weekTile);
  return {
    goals: { met, of: cycles, text: SUMMARY_COPY.goals(met, cycles) },
    closing: closingLine(arc, met, cycles),
    weeks,
    score: {
      label: SUMMARY_COPY.total,
      total: totals.total,
      badges: bestBadges(rec),
      choices: {
        label: CHOICES_LABEL,
        value: totals.choices,
        caption: SUMMARY_COPY.choicesCaption,
      },
      outcome: {
        label: OUTCOME_LABEL,
        value: totals.outcomeScore,
        caption: SUMMARY_COPY.outcomeCaption,
      },
    },
    details: {
      title: SUMMARY_COPY.details,
      back: SUMMARY_COPY.detailsBack,
      weeks: weeks.map((w) => w.head),
      rows: scoreRows(history.map((h) => h.score)),
      note: SUMMARY_COPY.framing,
    },
  };
}
