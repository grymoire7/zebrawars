import { GERM_KINDS, type GermShape, type GermKindId } from "./germs";

/**
 * The one place that names germs to the player. Every player-facing string that says what a
 * germ is (key, info cards, arrival marks, life-screen lines, outcome, turn announcement) goes through
 * here; src/app/germNames.test.ts fails if a germ-kind word turns up in a string literal elsewhere.
 *
 * It lives under src/sim only because sim text (card blurbs, charge order errors) needs it too: it is
 * pure data and string helpers, with no DOM and no three.js.
 */

interface GermText {
  /** Proper name, shown wherever there is room. */
  readonly name: string;
  /** Full scientific name, for the sub line of an info card. */
  readonly scientific: string;
  /** Short form for tight spots (the stats row, the board pill). */
  readonly short: string;
  /** Plain description, after the name: "Streptococcus, a round bacterium with no shell". */
  readonly description: string;
}

const GERM_TEXT: Record<GermKindId, GermText> = {
  strep: {
    name: "Streptococcus",
    scientific: "Streptococcus",
    short: "Strep",
    description: "a round bacterium with no shell",
  },
  staph: {
    name: "Staphylococcus",
    scientific: "Staphylococcus aureus",
    short: "Staph",
    description: "a round bacterium in a shell",
  },
  // Species is deliberately not named (clinician item 32).
  burkholderia: {
    name: "Burkholderia",
    scientific: "Burkholderia",
    short: "Burkholderia",
    description:
      "a rod-shaped bacterium in a shell, found in soil and muddy water",
  },
  aspergillus: {
    name: "Aspergillus",
    scientific: "Aspergillus",
    short: "Aspergillus",
    description: "a mold in a shell, found in soil and compost",
  },
};

export const germName = (kind: GermKindId) => GERM_TEXT[kind].name;

export const germScientific = (kind: GermKindId) => GERM_TEXT[kind].scientific;

export const germShort = (kind: GermKindId) => GERM_TEXT[kind].short;

export const germDescription = (kind: GermKindId) =>
  GERM_TEXT[kind].description;

/** "1 Staphylococcus", "2 Streptococcus": germ names do not take a plural s. */
export const germCount = (kind: GermKindId, n: number) =>
  `${n} ${GERM_TEXT[kind].name}`;

/** Short form with a count, for tight spots: "2 Staph". */
export const germCountShort = (kind: GermKindId, n: number) =>
  `${n} ${GERM_TEXT[kind].short}`;

/** The sub line of an info card: "Staphylococcus aureus, a round bacterium in a shell". */
export const germSub = (kind: GermKindId) =>
  `${GERM_TEXT[kind].scientific}, ${GERM_TEXT[kind].description}`;

/** The key's tail, terse: "Staphylococcus aureus, a bacterium". */
export const germKeyText = (kind: GermKindId) =>
  `${GERM_TEXT[kind].scientific}, a ${shapeNoun(GERM_KINDS[kind].shape)}`;

/** For screen readers: "Staphylococcus, a round bacterium in a shell". */
export const germAria = (kind: GermKindId) =>
  `${GERM_TEXT[kind].name}, ${GERM_TEXT[kind].description}`;

/** A list of names: "Streptococcus", "Streptococcus and Staphylococcus", "A, B and C". */
export function germList(kinds: readonly GermKindId[]): string {
  return joined(kinds.map(germName));
}

/** Counted names: "2 Streptococcus and 1 Staphylococcus". */
export const germCountList = (counts: ReadonlyMap<GermKindId, number>) =>
  joined([...counts].map(([kind, n]) => germCount(kind, n)));

const joined = (names: readonly string[]): string =>
  names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

// Grouping words, for places that talk about a whole family rather than one germ.

/** "bacterium" or "mold" (plural "bacteria", "molds"). */
export function shapeNoun(shape: GermShape, plural = false): string {
  if (shape === "mold") return plural ? "molds" : "mold";
  return plural ? "bacteria" : "bacterium";
}

/** What an antibacterial or antifungal charge treats, as a plural: "bacteria" or "molds". */
export const chargeTargets = {
  antibacterial: shapeNoun("bacterium", true),
  antifungal: shapeNoun("mold", true),
} as const;

// The acne bacterium is not a germ kind (the lung battle's kind lists stay untouched); the
// skin skirmish names it through these three.
const ACNES: Omit<GermText, "scientific"> = {
  name: "Cutibacterium acnes",
  short: "C. acnes",
  description: "a round bacterium that lives on skin",
};

export const acnesName = () => ACNES.name;
export const acnesShort = () => ACNES.short;
export const acnesDescription = () => ACNES.description;

/**
 * The germ names the UI sets in italics, as scientific names are: every genus and species name.
 * The colloquial short forms Strep and Staph are not scientific names and stay roman.
 */
export const italicNames = (): readonly string[] => [
  ...new Set([
    ...Object.values(GERM_TEXT).flatMap((t) => [t.name, t.scientific]),
    ACNES.name,
    ACNES.short,
  ]),
];
