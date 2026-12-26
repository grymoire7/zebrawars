import type { Campaign } from "../sim/campaign";
import { EVENT_IDS } from "../sim/life/events";
import type { EventId } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { hasBattleToShow } from "../sim/skirmish";
import { difficultyOf, type DifficultyId } from "../sim/difficulty";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";
import { bestId, idDifficulty, listBest, type BestEntry } from "./bestScores";
import {
  ARCS,
  VARIANTS,
  arcById,
  variantById,
  type ArcDef,
  type ArcId,
  type VariantId,
} from "./arcs";
import type { Run } from "./run";
import type { ScreenRequest } from "./screen";
import type { MenuModel } from "../ui/menuModel";
import { EXPORT_FIRST } from "./facilitatorModel";
import { parseTutorialPart, type TutorialPart } from "./tutorialModel";
import { MENU_LABELS } from "./gameMenuModel";

// The pure side of the title, the pickers and the arc-complete screen: what is offered, what each
// choice leads to, and the text. The screens in menuScreens.ts only draw it.

export const TITLE = "Zebra Wars";
/** The title while the game is in beta, for screen readers: the logo shows it as a sticker. */
export const TITLE_BETA = "Zebra Wars, beta";
export const titleFor = (beta: boolean): string => (beta ? TITLE_BETA : TITLE);
export const TAGLINE = "Live your life, manage your disease, win the day.";
export const VARIANT_HEADING = "Choose your disease";
/** Free of variant names and comparisons on purpose, so one line fits every variant (spec 6.1). */
export const VARIANT_ACK = "Game settings have been adjusted for this variant.";

/** The arc picker's heading. */
export const ARC_PICKER_HEADING = "Choose an arc";

/** The button on the picker and an arc intro that steps back one screen. */
export const BACK_LABEL = "Back";

export interface MenuChoice {
  readonly label: string;
  readonly sub: string;
  /** Absent when the choice is shown but cannot be picked. */
  readonly to?: ScreenRequest;
  /** Extra lines under the choice (best scores). */
  readonly lines: readonly string[];
}

/** The next game, shown greyed on the disease picker until it exists: no `to`, so it cannot be picked. */
export const NEXT_GAME: MenuChoice = {
  label: "SCID",
  sub: "Another immune disease, coming later",
  lines: [],
};

export const variantChoices = (): MenuChoice[] =>
  VARIANTS.map((v) => ({
    label: v.label,
    sub: v.blurb,
    to: { mode: "arcs", variant: v.id },
    lines: [],
  }));

/** The title's disease picker: every variant, then the greyed entry that cannot be picked yet. */
export const diseaseChoices = (): MenuChoice[] => [
  ...variantChoices(),
  NEXT_GAME,
];

/** The arc picker's words: each arc's label and its best-score lines. */
export const ARC_PICKER_COPY = {
  arc: (number: number, title: string): string => `Arc ${number}: ${title}`,
  /** The same arc at the harder difficulty, so it keeps the arc's number. */
  harderArc: (number: number, title: string): string =>
    `Arc ${number}, harder: ${title}`,
  bestsHead: "Best scores",
  best: (total: number, choices: number, outcomeScore: number): string =>
    `${total} score (${CHOICES_SCORE_LABEL} ${choices}, ${OUTCOME_SCORE_LABEL} ${outcomeScore})`,
  noBests: "No score yet. Finish the two weeks to set one.",
} as const;

/** The saved bests for one arc and variant, best first, as short lines. */
export function bestsText(
  arc: ArcId,
  variant: VariantId,
  entries?: readonly { id: string; entry: BestEntry }[],
  max = 3,
  difficulty: DifficultyId = "standard",
): string[] {
  const mine = (entries ?? listBest(variant, difficulty)).filter(
    ({ id }) => id.split("|")[1] === arc && idDifficulty(id) === difficulty,
  );
  if (mine.length === 0) return [];
  return mine
    .slice(0, max)
    .map(({ entry }) =>
      ARC_PICKER_COPY.best(entry.total, entry.choices, entry.outcomeScore),
    );
}

export function arcChoices(
  variant: VariantId,
  entries?: readonly { id: string; entry: BestEntry }[],
): MenuChoice[] {
  const bestLines = (a: ArcDef, difficulty: DifficultyId): string[] => {
    const bests = bestsText(a.id, variant, entries, 3, difficulty);
    return bests.length > 0
      ? [ARC_PICKER_COPY.bestsHead, ...bests]
      : [ARC_PICKER_COPY.noBests];
  };
  return ARCS.flatMap((a): MenuChoice[] => {
    const standard: MenuChoice = {
      label: ARC_PICKER_COPY.arc(a.number, a.title),
      sub: a.blurb,
      to: { mode: "arcPlay", arc: a.id, variant },
      lines: a.play.kind === "campaign" ? bestLines(a, "standard") : [],
    };
    return a.harder
      ? [
          standard,
          {
            label: ARC_PICKER_COPY.harderArc(a.number, a.harder.title),
            sub: a.harder.blurb,
            // No part or introSeen on purpose: the intro path supplies them.
            to: { mode: "arcPlay", arc: a.id, variant, difficulty: "harder" },
            lines: bestLines(a, "harder"),
          },
        ]
      : [standard];
  });
}

/** The held line's closing note for a harder summer. */
export const HARDER_LINE = "Harder summer";

/** Where a held summer is: the week, then the day or what is waiting. */
export const HELD_COPY = {
  week: (cycle: number, cycles: number): string => `Week ${cycle} of ${cycles}`,
  day: (week: string, day: number): string => `${week}, day ${day}`,
  endOfWeek: (week: string): string => `${week}, the end of the week`,
  fight: (week: string): string => `${week}, a fight is waiting`,
  skirmish: (week: string): string => `${week}, a skirmish is waiting`,
  afterFight: (week: string): string => `${week}, after the week's fight`,
} as const;

/** Where a held summer is, in plain words: the week and day, or what is waiting. */
export function heldLine(c: Campaign, variant: VariantId): string {
  const week = HELD_COPY.week(c.cycle, c.cycles);
  let where: string;
  if (c.mode === "life") {
    const day = Math.min(c.life.day + 1, PARAMS.life.days);
    where =
      c.life.day >= PARAMS.life.days
        ? HELD_COPY.endOfWeek(week)
        : HELD_COPY.day(week, day);
  } else if (c.mode === "battle") {
    where = HELD_COPY.fight(week);
  } else if (c.mode === "skin") {
    where = HELD_COPY.skirmish(week);
  } else {
    where = HELD_COPY.afterFight(week);
  }
  const harder = difficultyOf(c) === "harder" ? ` · ${HARDER_LINE}` : "";
  return `${where} · ${variantById(variant).label}${harder}`;
}

export const CONTINUE_LABEL = "Continue your summer";

/** The title's Continue item for a held summer; absent without one. */
export function continueChoice(
  held: { campaign: Campaign; variant: VariantId } | null,
): MenuChoice | null {
  if (!held) return null;
  return {
    label: CONTINUE_LABEL,
    sub: heldLine(held.campaign, held.variant),
    to: { mode: "continue" },
    lines: [],
  };
}

/**
 * What the arc picker lists: Continue first when a summer is held (the same item the title
 * offers), then the arcs.
 */
export function pickerChoices(
  variant: VariantId,
  held: { campaign: Campaign; variant: VariantId } | null,
  entries?: readonly { id: string; entry: BestEntry }[],
): MenuChoice[] {
  const cont = continueChoice(held);
  return [...(cont ? [cont] : []), ...arcChoices(variant, entries)];
}

export type ResumeTarget = "life" | "battle" | "skin" | "summary" | "nextWeek";

/** Which screen picks a held summer up: the campaign's own mode decides. */
export function resumeTarget(c: Campaign): ResumeTarget {
  if (c.mode === "life") return "life";
  if (c.mode === "skin") return "skin";
  if (c.mode === "battle") return "battle";
  if (c.mode === "done") return "summary";
  // A finished skirmish with no battle to show: Continue moves on, as Next on its card does.
  if (c.result?.kind === "skirmish" && !hasBattleToShow(c.result.outcome))
    return "nextWeek";
  return "battle";
}

/** The screen that follows a finished week (after `run.next()`): the summary after the last, else the next life. */
export function screenAfterWeek(run: Run): ScreenRequest {
  return run.campaign().mode === "done"
    ? { mode: "summary", run }
    : { mode: "life", run };
}

/** Starting a summer while one is held replaces it, so the picker asks first. */
export function needsReplaceConfirm(
  to: ScreenRequest | undefined,
  held: boolean,
): boolean {
  return (
    held && to?.mode === "arcPlay" && arcById(to.arc).play.kind === "campaign"
  );
}

export const REPLACE_CONFIRM = {
  title: "Start a new summer?",
  text: "Your current summer will be replaced.",
  keep: "Keep my summer",
  replace: "Start a new summer",
};

/**
 * The card before a new summer replaces the held one. It is a question, so focus lands on its first
 * button, keeping the summer. With `save` (a facilitator with a log to lose) it offers to export
 * the log first.
 */
export function replaceConfirmCard(on: {
  readonly keep: () => void;
  readonly replace: () => void;
  readonly save?: () => string;
}): MenuModel {
  return {
    title: REPLACE_CONFIRM.title,
    paragraphs: [REPLACE_CONFIRM.text, ...(on.save ? [EXPORT_FIRST.line] : [])],
    focusFirstButton: true,
    scene: { wordmark: false },
    buttons: [
      { label: REPLACE_CONFIRM.keep, primary: true, onClick: on.keep },
      ...(on.save ? [{ label: EXPORT_FIRST.button, onClick: on.save }] : []),
      { label: REPLACE_CONFIRM.replace, onClick: on.replace },
    ],
  };
}

export interface CompleteButton {
  readonly label: string;
  readonly primary?: boolean;
  readonly to: ScreenRequest;
}

/**
 * The arc-complete and summary buttons' labels. Choose another arc and Change disease say what the
 * in-game menu's items say.
 */
export const COMPLETE_LABELS = {
  goOn: (arc: number): string => `Go on to Arc ${arc}`,
  replay: "Replay",
  newGame: "New game",
  chooseArc: MENU_LABELS.chooseArc,
  changeDisease: MENU_LABELS.changeDisease,
} as const;

/**
 * How an arc ends: Replay (the same game, with `seed` when it has one),
 * New game (arcs that play a seeded campaign), Choose another arc, Change disease.
 * The summary shows only the ones that play on; its game menu has the rest.
 */
export const completeButtons = (
  arc: ArcId,
  variant: VariantId,
  seed?: number,
  randomSeed: () => number = () => Math.floor(Math.random() * 1_000_000),
  difficulty?: DifficultyId,
): CompleteButton[] => {
  // Only the campaign arc has a harder summer; the tutorial arc never carries one.
  const carry =
    difficulty === "harder" && arcById(arc).play.kind === "campaign"
      ? { difficulty }
      : {};
  // A tutorial arc leads straight into the next one, so that is its primary button.
  const next =
    arcById(arc).play.kind === "tutorial"
      ? ARCS.find((a) => a.number === arcById(arc).number + 1)
      : undefined;
  return [
    ...(next
      ? [
          {
            label: COMPLETE_LABELS.goOn(next.number),
            primary: true,
            to: { mode: "arcPlay", arc: next.id, variant },
          } as CompleteButton,
        ]
      : []),
    {
      label: COMPLETE_LABELS.replay,
      primary: !next,
      to:
        seed === undefined
          ? { mode: "arcPlay", arc, variant, ...carry }
          : { mode: "arcPlay", arc, variant, seed, ...carry },
    },
    ...(arcById(arc).play.kind === "campaign"
      ? [
          {
            label: COMPLETE_LABELS.newGame,
            to: { mode: "arcPlay", arc, variant, seed: randomSeed(), ...carry },
          } as CompleteButton,
        ]
      : []),
    { label: COMPLETE_LABELS.chooseArc, to: { mode: "arcs", variant } },
    { label: COMPLETE_LABELS.changeDisease, to: { mode: "title" } },
  ];
};

export const arcCompleteTitle = (a: ArcDef) =>
  `Arc ${a.number} complete: ${a.title}`;

export type StartChoice =
  | { readonly kind: "title" }
  | { readonly kind: "arcs"; readonly variant: VariantId }
  | {
      readonly kind: "arc";
      readonly arc: ArcId;
      readonly variant: VariantId;
      /** ?part=b (debug): start Arc 1 at part B. */
      readonly part?: TutorialPart;
      /** ?difficulty=harder (debug): a harder summer (campaign arcs only). */
      readonly difficulty?: DifficultyId;
    }
  | { readonly kind: "debug" };

/** The URL levers that make a start a debug start. */
export const DEBUG_KEYS: readonly string[] = [
  "mode",
  "seed",
  "reservoirs",
  "med",
  "goal",
  "scenario",
  "doctor",
  "residual",
  "week",
  "difficulty",
];

/** A developer start: the URL carries a debug lever (?mode, ?seed, ?med and the rest). */
export const isDebugStart = (params: URLSearchParams): boolean =>
  DEBUG_KEYS.some((k) => params.has(k));

const parseVariant = (raw: string | null): VariantId | null =>
  raw === "xl" || raw === "ar" ? raw : null;

/** ?event=: a known event id, "none" for no event (null), or undefined to leave the drawn event. */
export function parseEvent(raw: string | null): EventId | null | undefined {
  if (raw === "none") return null;
  return EVENT_IDS.find((id) => id === raw);
}

/** ?difficulty=: "harder" for a harder summer (debug); anything else is standard (undefined). */
export function parseDifficulty(raw: string | null): DifficultyId | undefined {
  return raw === "harder" ? "harder" : undefined;
}

/** Restart summer: a new run with the same seed, keeping a harder summer harder (campaign arc only). */
export function restartRequest(run: {
  readonly arc: ArcId;
  readonly variant: VariantId;
  readonly seed: number;
  readonly difficulty: DifficultyId;
}): ScreenRequest {
  return {
    mode: "arcPlay",
    arc: run.arc,
    variant: run.variant,
    seed: run.seed,
    introSeen: true,
    ...(run.difficulty === "harder" && arcById(run.arc).play.kind === "campaign"
      ? { difficulty: run.difficulty }
      : {}),
  };
}

/** The best-score id a finished run records under (harder runs get their own). */
export function runBestId(
  run: {
    readonly arc: string;
    readonly variant: string;
    readonly seed: number;
    readonly difficulty?: DifficultyId;
  },
  scoreVersion: number,
): string {
  return bestId({
    scoreVersion,
    arc: run.arc,
    variant: run.variant,
    seed: run.seed,
    difficulty: run.difficulty,
  });
}

/**
 * Where the page starts. The old debug URLs (?mode, ?seed, reservoirs, med, goal and the loadout
 * levers) go straight in as before; ?arc=1|2 starts that arc (Arc 2 harder with
 * ?difficulty=harder); ?variant alone opens the picker; a bare URL is the title.
 */
export function parseStart(params: URLSearchParams): StartChoice {
  const variant = parseVariant(params.get("variant"));
  const n = Number(params.get("arc"));
  const arc = ARCS.find((a) => a.number === n);
  if (arc) {
    const part =
      arc.play.kind === "tutorial" ? parseTutorialPart(params) : undefined;
    const difficulty =
      arc.play.kind === "campaign"
        ? parseDifficulty(params.get("difficulty"))
        : undefined;
    return {
      kind: "arc",
      arc: arc.id,
      variant: variant ?? "xl",
      ...(part ? { part } : {}),
      ...(difficulty ? { difficulty } : {}),
    };
  }
  if (isDebugStart(params)) return { kind: "debug" };
  if (variant) return { kind: "arcs", variant };
  return { kind: "title" };
}
