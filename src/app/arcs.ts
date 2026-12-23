import { PARAMS } from "../sim/params";
import type { ScenarioName } from "../sim/scenarios";

/** The button that starts an arc from its intro card. */
export const BEGIN_LABEL = "Begin";

/** Which disease variant (form of CGD) the player has. It picks per-disease parameters, not mechanics. */
export type VariantId = "xl" | "ar";

export interface VariantDef {
  readonly id: VariantId;
  readonly label: string;
  readonly blurb: string;
}

export const VARIANTS: readonly VariantDef[] = [
  {
    id: "xl",
    label: "CGD, X-linked",
    blurb: "Passed down on the X chromosome.",
  },
  {
    id: "ar",
    label: "CGD, autosomal recessive",
    blurb: "Passed down when both parents carry the gene.",
  },
];

export type ArcId = "tutorial" | "summer";

/** What an arc plays: one battle from a scenario, or the two-week campaign. */
export type ArcPlay =
  | { readonly kind: "battle"; readonly scenario: ScenarioName }
  /** Arc 1: an intro card, part A, a story card, part B. Both parts use the tutorial seed. */
  | {
      readonly kind: "tutorial";
      readonly partA: ScenarioName;
      readonly partB: ScenarioName;
      /** The intro card: its title, the paragraphs after the arc `intro`, and its two buttons. */
      readonly introTitle: string;
      readonly introMore: readonly string[];
      readonly begin: string;
      readonly skip: string;
      /** Part B's outcome card text when it ends All clear, and when it ends Contained. */
      readonly endClear: string;
      readonly endHeld: string;
    }
  /** Arc 2: an intro card (the title is the arc's), then the two-week campaign and its summary. */
  | {
      readonly kind: "campaign";
      /** The paragraphs after the arc `intro`, and the Begin button. Arc 2's card has no skip. */
      readonly introMore: readonly string[];
      readonly begin: string;
      /** The summary's closing line when the summer met none of its goals, some, or all of them. */
      readonly endNone: string;
      readonly endSome: string;
      readonly endAll: string;
      /** Added when the best score could be saved. */
      readonly endSaved: string;
    };

/** An arc is data: the screens around it come from here, the play is one of two existing flows. */
export interface ArcDef {
  readonly id: ArcId;
  /** 1-based position, as ?arc=N names it. */
  readonly number: number;
  readonly title: string;
  /** One line for the picker. */
  readonly blurb: string;
  /** Shown before play. */
  readonly intro: string;
  /** Shown on the arc-complete screen. */
  readonly completion: string;
  readonly play: ArcPlay;
  /** A harder form of the arc, offered as its own picker item. Its intro card swaps in `title` and `intro`. */
  readonly harder?: {
    readonly title: string;
    readonly blurb: string;
    readonly intro: string;
  };
}

/** Arc 1's intro card, a paragraph each: what the arc is, then the story's opening. */
export const ARC_1_INTRO = {
  shape:
    "This is one story in two short fights, before and after a diagnosis. You start planning your own weeks in Arc 2.",
  before:
    "Some people remember a time before they knew they had CGD. Some were too little to remember. Either way, it often goes something like this.",
  infection:
    "Some germs attacked and you got a lung infection, and your cells rushed in to deal with it. Then...",
} as const;

/** In play order. */
export const ARCS: readonly ArcDef[] = [
  {
    id: "tutorial",
    number: 1,
    title: "First infection",
    blurb: "Two short fights, before and after a diagnosis.",
    intro: ARC_1_INTRO.shape,
    completion:
      "That is how it started. From here on, medicine is part of your routine, and the fights are yours to plan.",
    play: {
      kind: "tutorial",
      partA: "tutorial-a",
      partB: "tutorial-b",
      introTitle: "Before you knew it",
      introMore: [ARC_1_INTRO.before, ARC_1_INTRO.infection],
      begin: BEGIN_LABEL,
      skip: "Skip to after the diagnosis",
      endClear:
        "Same germs, different ending. CGD takes one tool away, not your whole defence, and your medicine helps fill the gap.",
      endHeld:
        "Not quite all clear, and that is fine. Your medicine gave your cells a real chance, and the doctor can help with the rest.",
    },
  },
  {
    id: "summer",
    number: 2,
    title: "A first summer",
    blurb: "Two weeks of living, and the fights that come with them.",
    intro:
      "Two weeks of summer, living with CGD. Each week you plan three days, with a daytime slot and an evening slot in each.",
    completion: "That was your first summer.",
    harder: {
      title: "A harder summer",
      blurb:
        "The same two weeks, with a little less energy and shorter fights.",
      intro: "Two weeks of a harder summer.",
    },
    play: {
      kind: "campaign",
      introMore: [
        `Plan your week. Have fun! Reach ${PARAMS.life.goalTarget} living points in a week and that week's goal is met.`,
        "Some plans give you a better chance of germs coming home with you. The Exposure meter shows the odds. Your choices matter, but luck matters too.",
        "If anything does come home, your body defends itself in a battle afterwards. Your medicine and your routine help.",
      ],
      begin: BEGIN_LABEL,
      endNone:
        "A quieter summer, and that is a fine way to spend one. You came through it, and there is another to try whenever you like.",
      endSome:
        "A summer with a lot in it. Try a different mix of plans next time and see what changes.",
      endAll: "Both weeks went the way you hoped. That is a summer well lived.",
      endSaved: "Your best score is saved.",
    },
  },
];

export const arcById = (id: ArcId): ArcDef =>
  ARCS.find((a) => a.id === id) ?? ARCS[0]!;

export const variantById = (id: VariantId): VariantDef =>
  VARIANTS.find((v) => v.id === id) ?? VARIANTS[0]!;
