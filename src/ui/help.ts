import { shapeNoun, germDescription, germName } from "../sim/germNames";
import { MED_LABEL } from "../app/lifeOdds";
import { WALLS_OFF_TAG, bigGermKeyText } from "../app/info";
import { PLACE_LABEL } from "../app/placementModel";
import { PARAMS, placementOn } from "../sim/params";
import type { BattleSettings } from "../sim/types";
import { italicNodes, setItalicText } from "./italics";
import { holdModal, releaseModal, returnFocus } from "./modal";

export interface Help {
  open(): void;
  close(): void;
  isOpen(): boolean;
  /** Opens once per browser; remembers it in localStorage when that works. */
  showFirstTime(): void;
  /** Counts the guide as seen without opening it (a screen that teaches the same thing). */
  markSeen(): void;
  /** Removes the key listener and lets go of the board (the screen is being torn down). */
  dispose(): void;
}

/** One paragraph of a guide: its bold heading, then its text. */
export type HelpLine = readonly [string, string];
export type HelpLines = readonly HelpLine[];

export interface HelpOptions {
  /** The guide's lines, or a function read each time it opens (a battle's settings can change). */
  readonly lines?: HelpLines | (() => HelpLines);
  readonly seenKey?: string;
}

const SEEN_KEY = "zebrawars.help.seen";
/** The life screen and the interludes share this guide, so they share its seen flag. */
export const LIFE_SEEN_KEY = "zebrawars.help.life.seen";
/** Every first-time-help flag in localStorage (Reset for a new player clears them). */
export const HELP_SEEN_KEYS: readonly string[] = [SEEN_KEY, LIFE_SEEN_KEY];

/** The battle help's line for the digest turn, beside Engulfing and Wall off. */
export const DIGEST_HELP: HelpLine = [
  "Digest turn",
  "In a skirmish, a swarm that engulfs a germ is busy the next turn: swallowing takes time. A fork badge marks it while it digests.",
];

/**
 * The battle help's line for placement (#87), right after the aim when the battle opens with it.
 * `moveRange` is the battle settings' move range, which is why where the swarms enter matters.
 */
export const placementHelp = (moveRange: number): HelpLine => [
  "Placing your swarms",
  `Neutrophils travel in the blood and leave it through the walls of small vessels, so before turn 1 your swarms are not on the board yet. The germs you can see are, with what they will do on turn 1. The double red rings are vessel entry points: tap one to place your next swarm there, one swarm per vessel. Tap a placed swarm to pick it back up, then tap another vessel to move it there. Once all ${PARAMS.swarmCount} are placed, tap ${PLACE_LABEL}, then give orders for turn 1 as usual. Where you enter matters: a swarm moves up to ${moveRange} tiles a turn, so start near the germs you want to reach first.`,
];

/**
 * The battle help's line for big germs, pairs, bites and fight heat (#87), right after the digest
 * turn when big germs are on. It says what the Key's line for the pair tag says.
 */
export const bigGermHelp = (
  bigGermSize: number,
  fightHeat: number,
): HelpLine => ["Big germs", bigGermKeyText(bigGermSize, fightHeat)];

/** The battle help's last line: the keys (#135, #136). */
export const KEYBOARD_HELP: HelpLine = [
  "Keyboard",
  `Press Tab to reach the board. The arrow keys move a white frame, and Enter or Space acts on the tile it is on. T jumps to the next useful tile, such as a germ in reach, and Shift+T to the previous one. P plays the turn, or confirms ${PLACE_LABEL}; Enter does too when nothing is focused. While a turn plays, Enter or Space skips to its end. 1 to 9 pick a swarm. S skips ahead when the battle bar offers it. Escape cancels a pick or opens the menu.`,
];

/** The battle help's line for orders, where the player can order a wall-off. */
export const ORDERS_HELP: HelpLine = [
  "Orders",
  "Each swarm gets one order per turn: move, engulf or wall off. A swarm with no order holds still. You can play the turn with any number of orders.",
];

/** The orders line where only the body walls off (#112). */
export const ORDERS_HELP_NO_WALL: HelpLine = [
  "Orders",
  "Each swarm gets one order per turn: move or engulf. A swarm with no order holds still. You can play the turn with any number of orders.",
];

/** The battle help's line for the wall-off order, after Engulfing. */
export const WALL_OFF_HELP: HelpLine = [
  "Wall off",
  "A loaded swarm can wall off, which turns its load into a granuloma: a blocked tile that keeps the germ sealed in. The swarm is busy for a turn, with an hourglass badge.",
];

/**
 * The line for granulomas the body makes (#112), in Wall off's place where the player has no such
 * order. `turns` is the battle settings' autoWallAfter.
 */
export const granulomaHelp = (turns: number): HelpLine => [
  "Granulomas",
  `A shelled germ your swarm carries for ${turns} turns without finishing it gets walled off by your body: the load becomes a granuloma, a blocked tile that keeps the germ sealed in for good and keeps the spot inflamed. The turn before, the swarm's load label says "${WALLS_OFF_TAG}". Medicine, or a charge on the load, can finish it first. The swarm then rests a turn, with an hourglass badge.`,
];

export const BATTLE_LINES: HelpLines = [
  ["Your aim", "Clear the germs from the board before the tissue wears out."],
  ORDERS_HELP,
  [
    "How to order",
    "Tap a swarm to select it. Then tap a highlighted tile to move there, or tap a germ to engulf it. Tap the swarm again to cancel its order.",
  ],
  [
    "Arrows show what germs do next turn",
    "Yellow arrow: spread to the next tile. Blue dotted arc: a spore lands further away. A germ that slowly swells, with a faint larger outline: it grows (grow 3 to 4). Red cross: blocked by your swarm. If you engulf a germ first, or hit it with a charge, its arrow disappears. A green pause sign: medication is holding that germ back, so it does nothing this turn.",
  ],
  [
    "Germs arrive at doors",
    "More germs come in from the edge of the board. A thick ring with a germ shape and its size marks the door where one arrives at the end of this turn. Tap the ring to read about it. Stand a swarm on the door to meet it there. A dashed ring with a cross means your swarm is already on the door. The side panel shows the turn count and the next arrival.",
  ],
  [
    MED_LABEL.label,
    "The green glow around the board is your medication. The stronger it is, the more likely each germ is held back (stalled) on any given turn. It slows germs down but never stops them.",
  ],
  [
    "Charges",
    `Medication also gives you charges: antibacterial kills a ${shapeNoun("bacterium")} (shelled or not), antifungal kills a ${shapeNoun("mold")}, and a strong charge (from a doctor visit) kills either. A charge only works on small germs (size 2 or less, strong up to 4). Once a turn, pick a charge under the board, then tap a green diamond: a germ, or a loaded swarm (which clears one carried germ). No dice are rolled, and a hit germ does nothing that turn. Tap the diamond again, or press Take it back, to undo it.`,
  ],
  [
    "Hidden germs",
    "Some germs hide until a swarm steps next to them. The swarm stops there and the germ pops into view.",
  ],
  [
    "Sizes",
    "The number on each germ is its size. Bigger germs grow, spread and heat the tissue more.",
  ],
  [
    "Engulfing",
    `${germName("strep")}, ${germDescription("strep")}, is killed when engulfed. A germ with a pale ring (a shell) is not: engulfing it loads your swarm instead, whether it is ${germName("aspergillus")}, ${germName("staph")} or ${germName("burkholderia")}. Loaded swarms move slower.`,
  ],
  WALL_OFF_HELP,
  DIGEST_HELP,
  [
    "Heat",
    "Heated tiles (dots and stripes) cost tissue every turn. A swarm that starts its turn on an inflamed tile moves 1 less. A warm glow with a small flame in a tile corner means it will heat up next turn; a faint one, only if a swallowed germ survives.",
  ],
  KEYBOARD_HELP,
];

/**
 * The battle help for a battle with these settings: BATTLE_LINES, plus placement after the aim
 * when it is on, and big germs after the digest turn when they are on. Where the player has no
 * wall-off order (#112), the orders line leaves it out and granulomas take Wall off's place (or
 * nothing does, if the body never walls off either).
 */
export function battleHelpLines(settings: BattleSettings): HelpLines {
  const big = settings.bigGermSize;
  const walls = settings.wallOffOrder;
  const body = settings.carried.autoWallAfter;
  const swap = (line: HelpLine): HelpLine[] => {
    if (walls) return [line];
    if (line === ORDERS_HELP) return [ORDERS_HELP_NO_WALL];
    if (line === WALL_OFF_HELP)
      return body === null ? [] : [granulomaHelp(body)];
    return [line];
  };
  return BATTLE_LINES.flatMap((line, i): HelpLine[] => [
    ...swap(line),
    ...(i === 0 && placementOn(settings)
      ? [placementHelp(settings.moveRange)]
      : []),
    ...(line === DIGEST_HELP && big !== null
      ? [bigGermHelp(big, settings.fightHeat)]
      : []),
  ]);
}

/** The help card's close button. */
export const HELP_CLOSE_LABEL = "Got it";

export const ARC_HELP_TEXT =
  "Arc 1 is one story in two short fights. Arc 2 is a campaign of weeks. The basic pattern in a week is Plan, Battle, Reflect. You plan your week, battle in the body, then look back at how it went.";

export const LIFE_LINES: HelpLines = [
  ["An arc", ARC_HELP_TEXT],
  [
    "Your week",
    "Plan three days, with two time slots each: daytime and evening. Hit the goal by planning activities. A time slot with nothing in it is a rest.",
  ],
  [
    "Placing an activity",
    "Tap an activity, then tap a time slot. It works the other way round too. Tap an activity on your calendar to take it back off, or press Escape to cancel your pick. Each activity can be used only once. Time slots that cannot take it are dimmed and say why.",
  ],
  [
    "The odds matter",
    "Every activity shows its chance of an exposure. When a day is played, each activity rolls once. Look at the body view: more drifting dots means higher odds of infection.",
  ],
  [
    "Easier versions",
    "Some activities have an alternative that keeps the plan and the people, but brings fewer germs. Tap it under the activity to swap. It often scores a bit less.",
  ],
  [
    MED_LABEL.label,
    "Doses follow your routine. Your medication level is your doses over the last three days, and it shows as the green glow. A missed dose dims the glow for a few days. The Medication meter shades from green to red as a full set of doses gets less likely, and tapping it names the days at risk. A late-night game night has a 50% chance the evening meds slip.",
  ],
  [
    "Sleepovers",
    "After a sleepover the meds may be left in the other bag (about a 30% chance), and then the next morning's dose is missed. Tap the Medication meter to see which day is at risk.",
  ],
  [
    "Energy",
    "Energy is not a measure of your health. Activities spend it, rests give a little back. It can never be negative.",
  ],
  [
    "The doctor",
    "When a symptom shows up, play stops and a banner offers Book the doctor or Play on. Booking puts a doctor visit on the next free time slot.",
  ],
  [
    "Battle",
    "If you were exposed or something left over turned active, you go into a full battle with the germs you met and the medication you kept up. If you were not seriously exposed, your body is still on patrol: a small skirmish, a few turns long.",
  ],
];

function readSeen(seenKey: string): boolean {
  try {
    return window.localStorage.getItem(seenKey) === "1";
  } catch {
    return false;
  }
}

function writeSeen(seenKey: string): void {
  try {
    window.localStorage.setItem(seenKey, "1");
  } catch {
    // Storage may be blocked; the guide just shows again next time.
  }
}

/** The "How to play" dialog. Escape, the Close button or a click outside dismisses it. */
export function createHelp(root: HTMLElement, opts: HelpOptions = {}): Help {
  const linesOption = opts.lines ?? BATTLE_LINES;
  const lines =
    typeof linesOption === "function" ? linesOption : () => linesOption;
  const seenKey = opts.seenKey ?? SEEN_KEY;
  // Styles are classes in src/theme/styles.css ("How to play"); only display stays inline.
  const backdrop = document.createElement("div");
  backdrop.className = "zw-dialog zw-help";
  backdrop.style.display = "none";

  const card = document.createElement("div");
  card.className = "zw-dialog-card zw-help-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "help-title");
  card.tabIndex = -1;

  const title = document.createElement("h2");
  title.id = "help-title";
  setItalicText(title, "How to play");
  title.className = "zw-help-title";
  // Rebuilt on each open; display: contents keeps the card's gap between its paragraphs.
  const body = document.createElement("div");
  body.className = "zw-help-body";
  const render = () =>
    body.replaceChildren(
      ...lines().map(([head, text]) => {
        const p = document.createElement("p");
        p.className = "zw-help-p";
        const b = document.createElement("strong");
        setItalicText(b, `${head}. `);
        p.append(b, ...italicNodes(text));
        return p;
      }),
    );
  render();
  card.append(title, body);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "zw-btn zw-btn--go zw-btn--touch zw-help-close";
  setItalicText(close, HELP_CLOSE_LABEL);
  card.append(close);
  backdrop.append(card);
  root.append(backdrop);

  let isOpen = false;
  let returnTo: HTMLElement | null = null;
  const api: Help = {
    open() {
      if (isOpen) return;
      isOpen = true;
      render();
      returnTo = document.activeElement as HTMLElement | null;
      backdrop.style.display = "flex";
      holdModal(backdrop);
      close.focus({ preventScroll: true });
      card.scrollTop = 0;
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      backdrop.style.display = "none";
      releaseModal(backdrop);
      writeSeen(seenKey);
      returnFocus(returnTo);
    },
    isOpen: () => isOpen,
    dispose() {
      window.removeEventListener("keydown", onKey);
      releaseModal(backdrop);
    },
    showFirstTime() {
      if (!readSeen(seenKey)) api.open();
    },
    markSeen: () => writeSeen(seenKey),
  };

  close.addEventListener("click", api.close);
  backdrop.addEventListener("pointerdown", (e) => {
    if (e.target === backdrop) api.close();
  });
  // The dialog holds one control, so Tab just stays on it.
  const onKey = (e: KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      api.close();
    } else if (e.key === "Tab") {
      e.preventDefault();
      close.focus();
    }
  };
  window.addEventListener("keydown", onKey);
  return api;
}
