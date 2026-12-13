import type {
  CampaignSummary,
  CycleRecord,
  CycleResult,
} from "../sim/campaign";
import type { LifeState } from "../sim/life/types";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";
import type { CampaignScore, WeekScore } from "../sim/score";
import { showsTissue } from "../sim/skirmish";
import type { ScoreCardModel } from "../ui/interlude";
import type { RecordResult } from "./bestScores";
import type { ArcDef } from "./arcs";
import { oddsLabel, type WeekOdds } from "./lifeOdds";

// The campaign-complete score view (docs/specs/b1a-design.md 1.6). Plain and non-blaming:
// Choices is "what you chose", Outcome is "how it went"; nothing is subtracted or shamed.

/** The summary card's title: the Reflect beat of Plan, Battle, Reflect (GLOSSARY.md). */
export const SUMMARY_TITLE = "Reflect";

/** The summary card's lead and notes; the counts are filled in by `summaryText`. */
export const SUMMARY_COPY = {
  lead: (
    points: number,
    weeks: number,
    battles: number,
    skirmishes: number,
  ): string =>
    `${points} living points across ${weeks} weeks. ` +
    `${battles} ${battles === 1 ? "battle" : "battles"}, ${skirmishes} ${skirmishes === 1 ? "skirmish" : "skirmishes"}.`,
  battles: (cleared: number, contained: number, neededBackup: number): string =>
    `Battles: ${cleared} all clear, ${contained} contained, ${neededBackup} needed backup. `,
  skirmishes: (cleared: number, notCleared: number): string =>
    `Skirmishes: ${cleared} cleared, ${notCleared} left something stirring. `,
  doctorVisits: (visits: number, early: number): string =>
    `Doctor visits: ${visits}${early > 0 ? ` (${early} early)` : ""}. `,
  carried: (left: number): string =>
    `${left} still carried over at the end, and could show up as symptoms.`,
  nothingCarried: "Nothing carried over at the end.",
  /** A week's group heading on the card. */
  weekHead: (week: number, livingPoints: string): string =>
    `Week ${week}: ${livingPoints}`,
} as const;

/** The parts of the campaign summary the card's text reads. */
export type SummaryCounts = Pick<
  CampaignSummary,
  | "weeks"
  | "points"
  | "grades"
  | "skirmishes"
  | "doctorVisits"
  | "earlyVisits"
  | "reservoirsLeft"
>;

/** The summary card's lead line and notes for a finished summer. */
export function summaryText(sum: SummaryCounts): {
  lead: string;
  notes: string[];
} {
  const g = sum.grades;
  const sk = sum.skirmishes;
  return {
    lead: SUMMARY_COPY.lead(
      sum.points,
      sum.weeks,
      g.cleared + g.contained + g.neededBackup,
      sk.cleared + sk.notCleared,
    ),
    notes: [
      SUMMARY_COPY.battles(g.cleared, g.contained, g.neededBackup) +
        SUMMARY_COPY.skirmishes(sk.cleared, sk.notCleared) +
        SUMMARY_COPY.doctorVisits(sum.doctorVisits, sum.earlyVisits) +
        (sum.reservoirsLeft > 0
          ? SUMMARY_COPY.carried(sum.reservoirsLeft)
          : SUMMARY_COPY.nothingCarried),
    ],
  };
}

export const SCORE_FRAMING = `Infections happen whatever you do. The ${CHOICES_SCORE_LABEL} is what you chose, and the part you control. The ${OUTCOME_SCORE_LABEL} is how it went, and includes the dice.`;

/** The summer's headline (outcomes design 4.3): goals met, said as a fact with no judgement. */
export function goalsHeadline(met: number, of: number): string {
  const word =
    met >= of
      ? "You lived it fully."
      : met === 0
        ? "A quieter summer."
        : met === 1
          ? "One goal met."
          : `${met} goals met.`;
  return `Goals met: ${met} of ${of}. ${word}`;
}

/**
 * The summary's closing lines for the summer arc, from how many goals were met: warm either way,
 * matching the headline above it. The saved line is added only when the best score was written.
 */
export function summerEnding(
  arc: ArcDef,
  met: number,
  of: number,
  saved: boolean,
): string[] {
  const play = arc.play;
  if (play.kind !== "campaign") return [];
  const line =
    met >= of ? play.endAll : met === 0 ? play.endNone : play.endSome;
  return saved ? [line, play.endSaved] : [line];
}

/** One week's Odds row for the summer: the odds, whether you were exposed, and how the fight went. */
export function summerOddsRow(h: CycleRecord): string {
  const { value } = oddsLabel(h.exposure);
  const { result } = h;
  const exposed = result.reasons.includes("exposure");
  const happened = exposed ? "you were exposed" : "you were not exposed";
  return `Odds ${value}, ${happened}. ${capital(fightWord(result))}.`;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Label for the doctor-visited part of a week's Choices score. */
export const DOCTOR_VISITED_LABEL = "doctor visited";

export const choicesParts = (w: WeekScore) =>
  `living ${w.choices.living}, odds pushed ${w.choices.dodged}, routine kept ${w.choices.meds}, ${DOCTOR_VISITED_LABEL} ${w.choices.doctorVisited}` +
  (w.choices.goalMet > 0 ? `, goal met +${w.choices.goalMet}` : "");

export const outcomeScoreParts = (w: WeekScore) =>
  `tissue ${w.outcomeScore.tissue}, fight ${w.outcomeScore.fight}, clear ${w.outcomeScore.clear}`;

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

/** The best-score lines; empty when nothing could be saved. */
export function bestLines(rec: RecordResult | null): string[] {
  if (!rec || !rec.stored || !rec.entry) return [];
  const lines: string[] = [];
  if (rec.newBestTotal) lines.push("New best on this summer!");
  else lines.push(`Best on this summer: ${rec.entry.total}`);
  if (rec.newBestChoices && rec.previous)
    lines.push("Your best choices yet on this summer.");
  return lines;
}

export function scoreCard(
  history: readonly CycleRecord[],
  cycles: number,
  totals: CampaignScore,
  rec: RecordResult | null,
): ScoreCardModel {
  return {
    headline: goalsHeadline(history.filter((h) => h.goalMet).length, cycles),
    weeks: history.map((h, i) => {
      const w = h.score;
      return {
        head: `Week ${i + 1}: ${w.total}`,
        odds: summerOddsRow(h),
        choices: `${CHOICES_SCORE_LABEL} ${w.choices.total}: ${choicesParts(w)}`,
        outcomeScore: `${OUTCOME_SCORE_LABEL} ${w.outcomeScore.total}: ${outcomeScoreParts(w)}`,
      };
    }),
    total: `Total: ${CHOICES_SCORE_LABEL} ${totals.choices} + ${OUTCOME_SCORE_LABEL} ${totals.outcomeScore} = ${totals.total}`,
    best: bestLines(rec),
    framing: SCORE_FRAMING,
  };
}
