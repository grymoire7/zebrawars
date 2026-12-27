import { germList, germName } from "../sim/germNames";
import { PARAMS } from "../sim/params";
import { wallOf, type GermKindId } from "../sim/germs";
import type { BattleGrade, BattleState } from "../sim/types";
import { GRADE, type CompareRow } from "../ui/outcome";
import type { DifficultyId } from "../sim/difficulty";
import { BEGIN_LABEL, type ArcDef } from "./arcs";
import { BATTLE_STATUS_COPY, tissueState } from "./battleModel";
import { MED_LABEL, MED_STATE, medDoses, medStateWord } from "./lifeOdds";

// The pure side of Arc 1's tutorial: the intro card, what follows what, and the story card that
// ends part A. The screens only draw it.

/** Arc 1's two fights: A before the diagnosis, B after it. */
export type TutorialPart = "a" | "b";

/** How each part is named in the game menu: "First infection, before the diagnosis". */
export const PART_LABEL: Record<TutorialPart, string> = {
  a: "before the diagnosis",
  b: "after the diagnosis",
};

/** The label over the board for the whole of a part's fight: "Before the diagnosis". */
export const FIGHT_LABEL: Record<TutorialPart, string> = {
  a: "Before the diagnosis",
  b: "After the diagnosis",
};

/** `?part=b` (debug) starts Part B; anything else starts at the intro. */
export const parseTutorialPart = (
  params: URLSearchParams,
): TutorialPart | undefined => (params.get("part") === "b" ? "b" : undefined);

/** A card before an arc: a title, paragraphs, and a Begin button with an optional secondary one. */
export interface IntroCard {
  readonly title: string;
  readonly paragraphs: readonly string[];
  readonly begin: string;
  readonly skip?: string;
}

/**
 * The card an arc opens with. It is data: any arc gets one from its `intro`; a tutorial arc adds
 * its own title, extra paragraphs and the skip button. A harder arc swaps in its own title and opening.
 */
export function introCardFor(
  arc: ArcDef,
  difficulty: DifficultyId = "standard",
): IntroCard {
  const play = arc.play;
  const harder = difficulty === "harder" ? arc.harder : undefined;
  if (play.kind === "tutorial")
    return {
      title: play.introTitle,
      paragraphs: [arc.intro, ...play.introMore],
      begin: play.begin,
      skip: play.skip,
    };
  if (play.kind === "campaign")
    return {
      title: harder?.title ?? arc.title,
      paragraphs: [harder?.intro ?? arc.intro, ...play.introMore],
      begin: play.begin,
    };
  return { title: arc.title, paragraphs: [arc.intro], begin: BEGIN_LABEL };
}

/** Which part an intro button starts: Begin plays from the top, Skip goes straight to B. */
export const partAfterIntro = (button: "begin" | "skip"): TutorialPart =>
  button === "begin" ? "a" : "b";

/** What follows a part: A goes on to B (through its story card); B ends the arc. */
export const afterPart = (part: TutorialPart): TutorialPart | "complete" =>
  part === "a" ? "b" : "complete";

/** What part A left behind, from the first board and the last one. */
export interface PartAResult {
  /** Shell-less kinds that were on the board at the start and are gone. */
  readonly finished: readonly GermKindId[];
  /** Shelled kinds still there: free on the board, carried inside a swarm, or walled off. */
  readonly left: readonly GermKindId[];
}

const kindsOf = (b: BattleState): Set<GermKindId> =>
  new Set([
    ...b.germs.map((p) => p.kind),
    ...b.swarms.flatMap((s) => s.load.map((c) => c.kind)),
    ...b.granulomas.flatMap((g) => g.contents.map((c) => c.kind)),
  ]);

export function partAResult(
  initial: BattleState,
  final: BattleState,
): PartAResult {
  const start = new Set(initial.germs.map((p) => p.kind));
  const end = kindsOf(final);
  return {
    finished: [...start].filter(
      (k) => wallOf({ kind: k }) === "leaky" && !end.has(k),
    ),
    left: [...end].filter((k) => wallOf({ kind: k }) === "sealed"),
  };
}

export const STORY_TITLE = "The day it got a name";
/** The button that moves on from an arc fight's outcome card. */
export const ARC_END_LABEL = "Finish";
export const STORY_BUTTON = "Fight it again, with medicine";
/** Brings the story card back after looking at the board. */
export const STORY_SHOW = "Show the story";

/** Part A's story card paragraphs; the germ names are filled in from germList(). */
export const STORY_COPY = {
  opening:
    "Your cells did everything they could. They came fast and swallowed the germs.",
  finished: (germs: string): string =>
    `They finished off the ${germs} with no trouble.`,
  keptComing: (germs: string): string =>
    `But the ${germs} kept coming back. Your cells were missing one tool, and without it no one could have finished this fight.`,
  tookEverything: "They got there in the end, but it took everything they had.",
  diagnosis:
    "The doctors helped your body clear it, and ran some tests. The missing tool had a name: CGD. And with a name came a plan.",
} as const;

/** Extra lines that can be slotted into the story card later: a clear outcome and a score. */
export interface StorySlots {
  readonly outcome?: string;
  readonly score?: string;
}

export interface StoryCard {
  readonly title: string;
  readonly paragraphs: readonly string[];
  readonly button: string;
}

/**
 * Part A's ending card (it replaces the outcome card and is the bridge to part B). The conditional
 * lines come from `result`, with names from germName() through germList(); `slots` adds a
 * clear outcome line and a score line after them without changing anything else.
 */
export function partAStoryCard(
  result: PartAResult,
  slots: StorySlots = {},
): StoryCard {
  const middle =
    result.left.length > 0
      ? STORY_COPY.keptComing(germList(result.left))
      : STORY_COPY.tookEverything;
  return {
    title: STORY_TITLE,
    paragraphs: [
      STORY_COPY.opening,
      ...(result.finished.length > 0
        ? [STORY_COPY.finished(germList(result.finished))]
        : []),
      middle,
      ...(slots.outcome ? [slots.outcome] : []),
      ...(slots.score ? [slots.score] : []),
      STORY_COPY.diagnosis,
    ],
    button: STORY_BUTTON,
  };
}

/** One line of a result block: "Tissue", "15 of 20, strained". `kind` marks a germ's row. */
export interface Reading {
  readonly label: string;
  readonly value: string;
  readonly kind?: GermKindId;
}

/** What part A ended on, as the story card prints it and Part B's table compares it. */
export interface PartAReadings {
  /** The result word. Part A has no score. */
  readonly result: string;
  readonly rows: readonly Reading[];
}

export const PART_A_RESULT = "Not finished";

/** The readings' and the before-and-now table's words. Tissue and Medication use the strip's labels. */
export const READINGS_COPY = {
  result: "Result",
  infection: "Infection",
  stillSick: "not finished, still sick",
  finished: "finished",
  stillThere: "still there",
  insideCells: "still there, inside your cells",
  walledOff: "still there, walled off",
  /** "15 of 20, strained", and "3 of 3, full" for the doses. */
  ofWord: (n: number, of: number, word: string): string =>
    `${n} of ${of}, ${word}`,
} as const;

const TISSUE = BATTLE_STATUS_COPY.tissue.label;

/** "15 of 20, strained": the number and its honest word. */
const tissueText = (tissue: number) =>
  READINGS_COPY.ofWord(tissue, PARAMS.maxTissueHealth, tissueState(tissue));

const whereLeft = (b: BattleState, kind: GermKindId): string =>
  b.swarms.some((s) => s.load.some((c) => c.kind === kind))
    ? READINGS_COPY.insideCells
    : b.granulomas.some((g) => g.contents.some((c) => c.kind === kind))
      ? READINGS_COPY.walledOff
      : READINGS_COPY.stillThere;

/**
 * Part A's readings: each germ that was on the first board (finished, or still there and
 * where), the infection, tissue as a number with its word, and no medication. The infection reads
 * "not finished, still sick" so the tissue reading can stay truthful (it can say 18 of 20).
 */
export function partAReadings(
  initial: BattleState,
  final: BattleState,
): PartAReadings {
  const end = kindsOf(final);
  const kinds = [...new Set(initial.germs.map((p) => p.kind))];
  return {
    result: PART_A_RESULT,
    rows: [
      ...kinds.map((kind) => ({
        label: germName(kind),
        value: end.has(kind) ? whereLeft(final, kind) : READINGS_COPY.finished,
        kind,
      })),
      { label: READINGS_COPY.infection, value: READINGS_COPY.stillSick },
      { label: TISSUE, value: tissueText(final.tissueHealth) },
      { label: MED_LABEL.label, value: MED_STATE.none },
    ],
  };
}

/** The readings as the story card's outcome paragraph: the result word, then a line per row. */
export const readingsBlock = (r: PartAReadings): string =>
  [r.result, ...r.rows.map((x) => `${x.label}: ${x.value}`)].join("\n");

/** Shown instead of the table when Part A was skipped. */
export const SKIPPED_LINE = "Before the diagnosis, this germ was not finished.";

/**
 * Part B's before and now table: Result, the shelled germ's row, Tissue and Medication. Empty when
 * Part A was skipped (`before` undefined). It shows for any grade, so a Contained or Backup arrived
 * ending still has the comparison; the Result row carries a lower tissue, which stays honest.
 */
export function compareRows(
  before: PartAReadings | undefined,
  final: BattleState,
  grade: BattleGrade,
): CompareRow[] {
  if (!before) return [];
  const end = kindsOf(final);
  const doses = medDoses(final.meds.level);
  const window = PARAMS.life.meds.window;
  const shelled = before.rows.filter(
    (r) => r.kind && wallOf({ kind: r.kind }) === "sealed",
  );
  const was = (label: string) =>
    before.rows.find((r) => r.label === label)?.value ?? "";
  return [
    {
      label: READINGS_COPY.result,
      before: before.result,
      now: GRADE[grade].title,
    },
    ...shelled.map((r) => ({
      label: r.label,
      before: r.value,
      now: end.has(r.kind!)
        ? whereLeft(final, r.kind!)
        : READINGS_COPY.finished,
    })),
    {
      label: TISSUE,
      before: was(TISSUE),
      now: tissueText(final.tissueHealth),
    },
    {
      label: MED_LABEL.label,
      before: was(MED_LABEL.label),
      now: READINGS_COPY.ofWord(doses, window, medStateWord(doses, window)),
    },
  ];
}

/**
 * Part B's outcome card text, from the arc: All clear and Contained have their own words. Backup
 * arrived keeps the standard card's kind line, so this is undefined for it.
 */
export function partBSummary(
  arc: ArcDef,
  grade: BattleGrade,
  backup: boolean,
): string | undefined {
  const play = arc.play;
  if (play.kind !== "tutorial" || backup) return undefined;
  if (grade === "cleared") return play.endClear;
  return grade === "contained" ? play.endHeld : undefined;
}
