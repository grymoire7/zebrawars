import { arcById, variantById, type ArcId, type VariantId } from "./arcs";
import { PART_LABEL, type TutorialPart } from "./tutorialModel";

/** What the in-game menu says about where the player is. `week` is absent in a single-fight arc. */
export interface WhereInput {
  readonly arc: ArcId;
  readonly variant: VariantId;
  readonly week?: { readonly cycle: number; readonly cycles: number };
  /** Arc 1: which of its two fights this is. */
  readonly part?: TutorialPart;
}

/** The two lines under the menu title; the first also describes the dialog to a screen reader. */
export function whereLines(w: WhereInput): { line: string; sub: string } {
  const title = arcById(w.arc).title;
  return {
    line: w.week
      ? `${title} · week ${w.week.cycle} of ${w.week.cycles}`
      : w.part
        ? `${title}, ${PART_LABEL[w.part]}`
        : title,
    sub: variantById(w.variant).label,
  };
}

/** The line under the leave items once a summer is over; otherwise the menu has no note. */
export const FINISHED_NOTE =
  "This summer is finished, and your score is saved.";

/** The in-game menu's name: its corner button and its title. */
export const MENU_LABEL = "Menu";

/** The items of the in-game menu below Keep playing, in order. */
export type MenuItem =
  | "help"
  | "about"
  | "restartFight"
  | "restartSummer"
  | "coachOff"
  | "coachOn"
  | "coachStartOver"
  | "chooseArc"
  | "changeDisease";

export const MENU_LABELS: Record<MenuItem, string> = {
  help: "How to play",
  about: "About",
  restartFight: "Start this fight over",
  restartSummer: "Start this summer over",
  coachOff: "Turn off Zoreo's coaching",
  coachOn: "Turn on Zoreo's coaching",
  coachStartOver: "Start Zoreo's coaching over",
  chooseArc: "Choose another arc",
  changeDisease: "Change disease",
};

/**
 * Which of the screen's own items the menu offers. A fight can be started over only on a battle
 * screen and only while it is on; a summer can be started over only in Arc 2. Choosing another
 * arc and changing disease are always offered: neither asks anything, since a summer is held.
 * The coach items are added to these by `withCoachItems`.
 */
export function menuItems(c: {
  readonly arc: ArcId;
  /** `interlude`: the summary and the epilogue, which have their own buttons. */
  readonly screen: "life" | "battle" | "interlude";
  /** The fight has ended (its outcome card is up). */
  readonly fightOver: boolean;
}): MenuItem[] {
  const summer =
    c.screen !== "interlude" && arcById(c.arc).play.kind === "campaign";
  return [
    "help",
    "about",
    ...(c.screen === "battle" && !c.fightOver ? ["restartFight" as const] : []),
    ...(summer ? ["restartSummer" as const] : []),
    "chooseArc",
    "changeDisease",
  ];
}

/** The items that leave the screen; they always end the menu. */
const LEAVE_ITEMS: readonly MenuItem[] = ["chooseArc", "changeDisease"];

/**
 * A screen's items with the coach's two added just before the leave items: the switch (whichever
 * way turns it the other way) and starting it over. Every screen with the menu offers them.
 */
export function withCoachItems(
  items: readonly MenuItem[],
  coachOn: boolean,
): MenuItem[] {
  const coach: MenuItem[] = [
    coachOn ? "coachOff" : "coachOn",
    "coachStartOver",
  ];
  const at = items.findIndex((i) => LEAVE_ITEMS.includes(i));
  return at < 0
    ? [...items, ...coach]
    : [...items.slice(0, at), ...coach, ...items.slice(at)];
}

export interface StartOverConfirm {
  readonly question: string;
  readonly detail: string;
  readonly keep: string;
  readonly go: string;
}

/** The menu's first button, which closes it; the start-over confirms keep the same words. */
export const KEEP_PLAYING = "Keep playing";

/** The start-over confirms' words; the fight's detail mentions the week only in Arc 2. */
export const START_OVER_CONFIRM = {
  summer: {
    question: "Start this summer over from week 1?",
    detail:
      "What you have played so far will be lost. It will be the same summer, with a fresh start.",
  },
  fight: {
    question: "Start this fight over from turn 1?",
    detailWeek:
      "The moves you made in it will be undone. Your week and its score so far are kept.",
    detail: "The moves you made in it will be undone.",
  },
  go: "Start over",
} as const;

/**
 * The in-menu confirm for the two start-over items. Keeping comes first. A fight started over keeps
 * the week and its score so far (the fight's result is only taken when it ends); a summer started
 * over loses the run, though best scores stay.
 */
export function startOverConfirm(
  item: "restartFight" | "restartSummer",
  arc: ArcId,
): StartOverConfirm {
  const c = START_OVER_CONFIRM;
  if (item === "restartSummer")
    return {
      question: c.summer.question,
      detail: c.summer.detail,
      keep: KEEP_PLAYING,
      go: c.go,
    };
  return {
    question: c.fight.question,
    detail:
      arcById(arc).play.kind === "campaign"
        ? c.fight.detailWeek
        : c.fight.detail,
    keep: KEEP_PLAYING,
    go: c.go,
  };
}

/** What Escape does on a play screen. `pick`: a selection or pending choice that Escape cancels first. */
export type EscapeAction = "closeMenu" | "cancelPick" | "openMenu" | "none";

export function escapeAction(s: {
  /** Whether the screen has the game menu; without one, Escape only cancels a pick. */
  readonly hasMenu: boolean;
  readonly menuOpen: boolean;
  /** Help, a probe or an outcome card is open: they own Escape. */
  readonly otherOpen: boolean;
  readonly pick: boolean;
}): EscapeAction {
  if (s.menuOpen) return "closeMenu";
  if (s.otherOpen) return "none";
  if (s.pick) return "cancelPick";
  return s.hasMenu ? "openMenu" : "none";
}

/** Where Tab goes inside a dialog of `count` controls: wraps at both ends. */
export function trapIndex(
  current: number,
  count: number,
  backwards: boolean,
): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? count - 1 : 1)) % count;
}
