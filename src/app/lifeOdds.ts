import { exposurePreview } from "../sim/life/preview";
import { findPlaced } from "../sim/life/calendar";
import { activityDef } from "../sim/life/activities";
import type { ActivityId, LifeState } from "../sim/life/types";
import type { BattleGrade, BattleKind, MedCharges } from "../sim/types";
import { PARAMS } from "../sim/params";
import { PALETTE } from "../theme/palette";
import { germList } from "../sim/germNames";
import type { GermKindId } from "../sim/germs";

// The odds and medication wording: the exposure odds for a week, the luck lines, and the plain
// words for medication levels. Nothing here touches the DOM or three.js.

const L = PARAMS.life;

/** The Exposure cell's words: the odds sentence, the shift a pick shows, and the state word. */
export const EXPOSURE_COPY = {
  odds: (pct: number, germs: string): string =>
    `${pct}% chance of exposure to ${germs}`,
  /** The value for a chance above 0 that rounds to 0. */
  under5: "under 5%",
  stays: (value: string): string => `Exposure stays at ${value}.`,
  shift: (before: string, after: string): string =>
    `Exposure ${before} to ${after}.`,
} as const;

/** The Exposure cell's state word: the band before the week is played, then what happened. */
export const EXPOSURE_STATE: Record<ExposureWord, string> & {
  readonly exposed: string;
  readonly stayedAway: string;
  readonly soFarClear: string;
} = {
  none: "none",
  low: "low",
  some: "some",
  likely: "likely",
  exposed: "exposed",
  stayedAway: "stayed away",
  soFarClear: "so far clear",
};

export const unique = (kinds: readonly GermKindId[]) => [...new Set(kinds)];

/** Honest odds in words, e.g. "45% chance of exposure to Aspergillus". */
export function oddsText(chance: number, kinds: readonly GermKindId[]): string {
  return EXPOSURE_COPY.odds(Math.round(chance * 100), germList(unique(kinds)));
}

export type ExposureWord = "none" | "low" | "some" | "likely";

export interface WeekOdds {
  /** 1 - product(1 - chance) over every played roll and pending activity, 0..1, unrounded. */
  readonly chance: number;
  /** The chance rounded to 5 ("35%"), or "under 5%" when non-zero but below 5. */
  readonly value: string;
  /** none, low, some or likely before the week is played; what happened once a day is played. */
  readonly state: string;
  /** The band from the rounded value, whatever happened since: none, low, some or likely. */
  readonly band: ExposureWord;
  /** A carried reservoir exists. Never part of the percentage. */
  readonly leftover: boolean;
}

/**
 * The Exposure cell: the chance something from this week's plan exposes you. Played activities
 * count with the odds they rolled at, pending ones with the odds on their activities. The doctor visit
 * brings nothing in and a leftover is only a tag, so neither moves the number. The state word comes
 * from the rounded value, so the word never disagrees with the number beside it.
 */
export function weekOdds(life: LifeState): WeekOdds {
  return oddsFrom(life, pendingChances(life));
}

/** The odds of the activities still to play, in play order. */
const pendingChances = (life: LifeState): number[] =>
  exposurePreview(life).pending.map((p) => p.preview.chance);

/** The rounded text and band the Exposure cell shows for a chance (0..1). */
export function oddsLabel(chance: number): Pick<WeekOdds, "value" | "band"> {
  const rounded = Math.round(chance * 20) * 5;
  const value =
    chance > 0 && rounded === 0
      ? EXPOSURE_COPY.under5
      : `${Math.min(100, rounded)}%`;
  const band: ExposureWord =
    chance <= 0
      ? "none"
      : rounded < 20
        ? "low"
        : rounded < 50
          ? "some"
          : "likely";
  return { value, band };
}

/** The Exposure cell for the played rolls plus these pending chances. */
function oddsFrom(life: LifeState, pending: readonly number[]): WeekOdds {
  let none = 1;
  for (const r of life.rolls) none *= 1 - r.chance;
  for (const c of pending) none *= 1 - c;
  const chance = 1 - none;
  const { value, band: word } = oddsLabel(chance);
  const came = life.exposures.length > 0;
  const state =
    life.day === 0
      ? EXPOSURE_STATE[word]
      : came
        ? EXPOSURE_STATE.exposed
        : life.day >= L.days
          ? EXPOSURE_STATE.stayedAway
          : EXPOSURE_STATE.soFarClear;
  return {
    chance,
    value,
    state,
    band: word,
    leftover: life.reservoirs.length > 0,
  };
}

/**
 * The Exposure cell as it would read with `activity` in the plan (the before/after preview, design
 * 3.4). An activity already planned is swapped for this version, never counted twice; one already
 * played, or the doctor, changes nothing. Leftovers and the doctor never move it.
 */
export function weekOddsWith(
  life: LifeState,
  activity: ActivityId | null,
): WeekOdds {
  if (!activity || activityDef(activity).doctor) return weekOdds(life);
  const at = findPlaced(life, activity);
  if (at && at.day < life.day) return weekOdds(life);
  const week = exposurePreview(life).pending;
  const others = week
    .filter((p) => !(at && p.day === at.day && p.slot === at.slot))
    .map((p) => p.preview.chance);
  return oddsFrom(life, [...others, activityDef(activity).exposure.chance]);
}

export interface ExposureShift {
  readonly before: WeekOdds;
  readonly after: WeekOdds;
  /** "Exposure 35% to 65%." or "Exposure stays at 35%." by the rounded values shown. */
  readonly text: string;
}

/** The pair a picked activity shows: the plan's odds now and with the activity added (or swapped in). */
export function exposureShift(
  life: LifeState,
  activity: ActivityId,
): ExposureShift {
  const before = weekOdds(life);
  const after = weekOddsWith(life, activity);
  const text =
    before.value === after.value
      ? EXPOSURE_COPY.stays(before.value)
      : EXPOSURE_COPY.shift(before.value, after.value);
  return { before, after, text };
}

/** Why a battle began beyond a new exposure, for the luck line's extra sentences. */
export interface LuckCauses {
  /** A leftover turned active. */
  readonly active: boolean;
  /** The doctor found a leftover. */
  readonly doctorFound: boolean;
}

/** The luck line's sentences: one for the odds beside what happened, then any extra causes. */
export const LUCK_COPY = {
  /** "at 35%"; `luckLine` uses "under 5%" bare, without it. */
  at: (value: string): string => `at ${value}`,
  noneExposed: "You were exposed.",
  noneClear: "A quiet week at home. You were not exposed.",
  likelyExposed: (value: string): string =>
    `A big week: ${value} odds, and you were exposed.`,
  likelyClear: (value: string): string =>
    `A big week: ${value} odds, and you were not exposed. Lucky one.`,
  keptExposed: (at: string): string =>
    `Your plan kept the odds ${at}. You were exposed anyway. That happens.`,
  keptClear: (at: string): string =>
    `Your plan kept the odds ${at}, and you were not exposed.`,
  /** When a leftover turned active and nothing new exposed you. */
  leftoverActive:
    "You were not exposed to anything new, but something left over turned active.",
  doctorFound:
    "The doctor found something left over, so you fought it on your terms.",
} as const;

/**
 * The luck line (outcomes design 2.3): the week's odds beside what happened, said once, with no
 * advice. `exposed` is whether you were exposed to something new; an active leftover is only worth a sentence
 * when nothing new came.
 */
export function luckLine(
  odds: Pick<WeekOdds, "value" | "band">,
  exposed: boolean,
  causes: LuckCauses,
): string {
  const lines: string[] = [];
  const c = LUCK_COPY;
  const at =
    odds.value === EXPOSURE_COPY.under5 ? odds.value : c.at(odds.value);
  if (odds.band === "none") {
    lines.push(exposed ? c.noneExposed : c.noneClear);
  } else if (odds.band === "likely") {
    lines.push(
      exposed ? c.likelyExposed(odds.value) : c.likelyClear(odds.value),
    );
  } else {
    lines.push(exposed ? c.keptExposed(at) : c.keptClear(at));
  }
  if (causes.active && !exposed) lines.push(c.leftoverActive);
  if (causes.doctorFound) lines.push(c.doctorFound);
  return lines.join(" ");
}

export const STILL_HARD_LINE =
  "Your plan and your routine were strong. Some fights are just hard.";

/**
 * The "still hard" line (2.3): a full battle that ended Contained or Backup arrived after a careful
 * week (odds under 50% and the routine kept, 3 of 3). Nothing for a careless week.
 */
export function stillHardLine(
  grade: BattleGrade,
  kind: BattleKind,
  odds: Pick<WeekOdds, "band">,
  medDosesKept: number,
): string | null {
  const careful =
    odds.band !== "likely" && medDosesKept >= PARAMS.life.meds.window;
  return kind === "full" && grade !== "cleared" && careful
    ? STILL_HARD_LINE
    : null;
}

/** The medication charges, by kind, as the life and battle strips list them. */
export const CHARGES_COPY = {
  antifungal: (n: number): string => `${n} antifungal`,
  antibacterial: (n: number): string => `${n} antibacterial`,
  strong: (n: number): string => `${n} strong`,
  none: "no charges",
} as const;

/** "2 antifungal, 1 antibacterial", or "no charges". Shared by the life and battle strips. */
export function chargesText(c: MedCharges): string {
  const t = CHARGES_COPY;
  const parts = [
    c.antifungal > 0 ? t.antifungal(c.antifungal) : "",
    c.antibacterial > 0 ? t.antibacterial(c.antibacterial) : "",
    c.strong > 0 ? t.strong(c.strong) : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : t.none;
}

/** Mixes two `#rrggbb` colours: `t` 0 is `a`, 1 is `b`. */
const lerpHex = (a: string, b: string, t: number): string => {
  const ch = (h: string, i: number) =>
    parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const mix = (i: number) =>
    Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${mix(0)}${mix(1)}${mix(2)}`;
};

/**
 * The Medication bar's colour for the chance that every dose in the window is taken: green when it
 * is sure, fading to yellow at 75%, orange at 50% and red at 30% and below.
 */
export function medTone(chance: number): string {
  const stops: readonly (readonly [number, string])[] = [
    [1, PALETTE.med],
    [0.75, PALETTE.spread],
    [0.5, PALETTE.heat],
    [0.3, PALETTE["warn-line"]],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [hi, from] = stops[i];
    const [lo, to] = stops[i + 1];
    if (chance >= lo)
      return lerpHex(from, to, (hi - Math.min(chance, hi)) / (hi - lo));
  }
  return stops[stops.length - 1][1].toLowerCase();
}

/** The Medication cell's label on the life and battle strips, and its short form. */
export const MED_LABEL = { label: "Medication", short: "Meds" } as const;

/** The Medication cell's state words. */
export const MED_STATE = {
  full: "full",
  reduced: "reduced",
  low: "low",
  none: "none",
} as const;

/** The state word for a medication level made of `doses` of `window` doses. */
export function medStateWord(doses: number, window: number): string {
  if (doses >= window) return MED_STATE.full;
  if (doses <= 0) return MED_STATE.none;
  return doses * 2 >= window ? MED_STATE.reduced : MED_STATE.low;
}

export const medDoses = (level: number) =>
  Math.round(level * PARAMS.life.meds.window);

const MAX_PARTICLES = 40;
const PARTICLES_PER_GERM = 30;

/** Preview dots for an activity: proportional to the germs it brings on average, never 0 if risky. */
export function particleCount(expectedGerms: number): number {
  if (expectedGerms <= 0) return 0;
  return Math.min(
    MAX_PARTICLES,
    Math.max(1, Math.round(expectedGerms * PARTICLES_PER_GERM)),
  );
}
