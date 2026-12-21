import { availableCharges } from "../sim/battle/chargeOrder";
import { wallOffPreview } from "../sim/battle/orders";
import { germList, germName } from "../sim/germNames";
import { wallOf } from "../sim/germs";
import type { BattleState, ChargeKind, SimEvent } from "../sim/types";
import { incomingKey } from "./arrivalModel";
import {
  CHARGE_BUTTON,
  orderChargeOrderTargets,
  orderTargets,
  type OrderUi,
} from "./controller";

// The coach (#105, #106): the pure side of its marks. One catalogue, keyed by mechanic, decides
// which one-line coach mark shows, if any, and what has been finished or retired. It reads only
// the battle, the order UI, the last playback's events and the pointer, never which arc or part is
// playing, so it runs the same in every fight. The app holds one coach state for the session.

/** A coach mark's mechanic: what it teaches, and its stable id. */
export type CoachMarkId =
  | "pickSwarm"
  | "giveOrder"
  | "playTurn"
  | "shell"
  | "hiddenGerm"
  | "telegraph"
  | "tryShell"
  | "wallOff"
  | "medication"
  | "charge"
  | "placeCharge"
  | "stall"
  | "incoming"
  | "shellMedicine"
  | "heat";

/** A control the coach outlines: Play Turn, Wall off, or a charge chip. */
export type CoachTarget = "endTurn" | "wallOff" | ChargeKind;

/** The coach mark to show: its mechanic, its line and the control it names. */
export interface CoachMark {
  readonly id: CoachMarkId;
  readonly text: string;
  readonly target?: CoachTarget;
}

/** The word for pressing a control: "Tap" on a coarse pointer, "Click" otherwise. */
export type CoachVerb = "Tap" | "Click";

/** Every coach mark's copy. Tests import these; nothing else spells the lines out. */
export const COACH_COPY = {
  pickSwarm: (verb: CoachVerb) =>
    `Hi, I'm Zoreo! These swarms are your cells. ${verb} one to pick it.`,
  brightTiles: (verb: CoachVerb) =>
    `See the bright tiles? That's where it can go. ${verb} one to move closer.`,
  swallow: (verb: CoachVerb, germ: string) =>
    `Ooh, a ${germ}! ${verb} it to swallow it.`,
  playTurn:
    "Order the others too, or press Play Turn. I love it when everything moves at once!",
  shell:
    "Hmm, swallowed but not finished. Its shell keeps it alive inside your cells.",
  telegraph: (killed: boolean) =>
    `${killed ? "Nice, you finished it! " : ""}I watch the arrows: they show what each germ does next.`,
  tryShell: (germs: string) =>
    `The ${germs} has a shell. I wonder what happens if you swallow it?`,
  medication:
    "You take medicine every day now. See the green glow? It slows germs down.",
  charge: (verb: CoachVerb, button: string) =>
    `Your medicine gives you charges too! ${verb} ${button} and I'll show you.`,
  placeCharge: (verb: CoachVerb, germs: string) =>
    `Now ${verb.toLowerCase()} the green diamond on the ${germs}.`,
  stall:
    "See the green pause sign? Your medicine is holding that germ back this turn.",
  incoming:
    "A ring at the edge means more germs are coming. Park a swarm on it to meet them!",
  shellMedicine:
    "Swallowed! Your medicine gives your cells a better chance to finish it each turn.",
  hiddenGerm:
    "Surprise! A germ was hiding there. Some lie low until a swarm comes close.",
  wallOff: (verb: CoachVerb) =>
    `Carrying a germ it can't finish? ${verb} Wall off to seal it in a granuloma. One turn's rest, and the swarm travels light again!`,
  heat: "Dots and stripes mean a tile is hot. Heat wears down the tissue every turn, and slows swarms that start there.",
} as const;

/** The button that puts a coach mark away for good. */
export const COACH_GOT_IT = "Got it";

/** What the coach remembers for the session: across fights, arcs and starting a fight over. */
export interface CoachState {
  /** Seen: finished, dismissed with "Got it" or retired. These never come back. */
  readonly seen: readonly CoachMarkId[];
  /** The turn each mark first showed on, for the retire rule. */
  readonly shownOn: Readonly<Partial<Record<CoachMarkId, number>>>;
  /** A shelled germ has been swallowed this session. */
  readonly swallowed: boolean;
  /** The player's switch, from the in-game menu: while it is off, no mark shows. */
  readonly on: boolean;
}

/** Nothing seen, and the coach on: a new player, or one whose storage is blocked. */
export const START_COACH: CoachState = {
  seen: [],
  shownOn: {},
  swallowed: false,
  on: true,
};

/** A mark that is ignored retires after this many turns on screen. */
export const RETIRE_AFTER_TURNS = 2;

/**
 * Marks only show while the player is planning a turn; they are hidden while swarms are placed,
 * during playback and when the fight is over.
 */
export type CoachMode = "placing" | "planning" | "playback" | "over";

export interface CoachInput {
  readonly battle: BattleState;
  /** Pending orders, the selection and the picked or queued charge. */
  readonly ui: OrderUi;
  readonly mode: CoachMode;
  /** The events of the turn played back (#109); before the first turn, what Place revealed. */
  readonly events: readonly SimEvent[];
  /** "Tap" on a coarse pointer, "Click" otherwise. */
  readonly pointer: "tap" | "click";
  /** The battle bar offers Wall off (Arc 1's does not). */
  readonly wallOffOffered: boolean;
}

/** The coach's mode: planning only when swarms are not being placed, a turn is not playing and the fight is not over. */
export const coachMode = (
  playing: boolean,
  over: boolean,
  placing: boolean,
): CoachMode =>
  playing ? "playback" : over ? "over" : placing ? "placing" : "planning";

const swallowedShelled = (events: readonly SimEvent[]) =>
  events.some((e) => e.type === "Engulfed" && e.wall === "sealed");

const revealed = (events: readonly SimEvent[]) =>
  events.some((e) => e.type === "Revealed");

const killed = (events: readonly SimEvent[]) =>
  events.some((e) => e.type === "Killed");

const hasOrder = (i: CoachInput) =>
  i.ui.orders.length > 0 || i.ui.chargeOrder !== null;

const chargeChosen = (i: CoachInput) =>
  i.ui.charge !== null || i.ui.chargeOrder !== null;

const verb = (i: CoachInput): CoachVerb =>
  i.pointer === "tap" ? "Tap" : "Click";

const medicated = (i: CoachInput) => i.battle.meds.glow > 0;

/** A shelled germ has been swallowed: seen in an earlier playback, this one, or a swarm's load now. */
const seenSwallowed = (state: CoachState, i: CoachInput) =>
  state.swallowed ||
  swallowedShelled(i.events) ||
  i.battle.swarms.some((s) => s.load.length > 0);

/** A mark's line and target when its mechanic is in front of the player, or null. */
type Trigger = (
  i: CoachInput,
  state: CoachState,
) => Omit<CoachMark, "id"> | null;

/** True when what a mark asks for has happened. `since` is the turn the mark first showed on. */
type Finished = (i: CoachInput, state: CoachState, since: number) => boolean;

export interface CoachCatalogueEntry {
  readonly id: CoachMarkId;
  readonly trigger: Trigger;
  readonly finished: Finished;
}

const byOrder: Finished = (i) => hasOrder(i);
const byNextTurn: Finished = (i, _s, since) => i.battle.turn > since;

/**
 * Every coach mark, in priority order: when several qualify, the first one not yet seen shows. The
 * order follows how a new player meets things (picking and ordering, Play Turn, shells, a hidden
 * germ and the telegraph, walling off, then medication, charges, stall marks, incoming rings and
 * heat). Placing a picked charge comes first: it answers what the player just did.
 */
export const COACH_CATALOGUE: readonly CoachCatalogueEntry[] = [
  {
    // The antifungal charge is picked: where to put it.
    id: "placeCharge",
    trigger: (i) => {
      if (i.ui.charge !== "antifungal") return null;
      const kinds = orderChargeOrderTargets(i.battle, i.ui).flatMap(
        ({ order }) => {
          if (order.target === "germ")
            return i.battle.germs
              .filter((p) => p.id === order.germId)
              .map((p) => p.kind);
          return (
            i.battle.swarms
              .find((sw) => sw.id === order.swarmId)
              ?.load.map((c) => c.kind) ?? []
          );
        },
      );
      if (kinds.length === 0) return null;
      return {
        text: COACH_COPY.placeCharge(verb(i), germList([...new Set(kinds)])),
      };
    },
    finished: (i) => i.ui.chargeOrder !== null,
  },
  {
    // The first planning turn: pick a swarm.
    id: "pickSwarm",
    trigger: (i) => ({ text: COACH_COPY.pickSwarm(verb(i)) }),
    finished: (i) => i.ui.selected !== null || hasOrder(i),
  },
  {
    // A picked swarm with no order yet: swallow a germ in reach, or move toward one.
    id: "giveOrder",
    trigger: (i) => {
      const sel = i.ui.selected;
      if (!sel || i.ui.orders.some((o) => o.swarmId === sel)) return null;
      const targets = orderTargets(i.battle, i.ui);
      if (targets.length === 0)
        return { text: COACH_COPY.brightTiles(verb(i)) };
      // An easy kill first: name a germ without a shell if there is one in reach.
      const inReach = i.battle.germs.filter((p) =>
        targets.some((t) => t.germId === p.id),
      );
      const germ = inReach.find((p) => wallOf(p) === "leaky") ?? inReach[0]!;
      return { text: COACH_COPY.swallow(verb(i), germName(germ.kind)) };
    },
    finished: byOrder,
  },
  {
    // An order is queued and the turn has not ended: everything moves at once.
    id: "playTurn",
    trigger: (i) =>
      hasOrder(i) ? { text: COACH_COPY.playTurn, target: "endTurn" } : null,
    finished: byNextTurn,
  },
  {
    // Right after a playback in which a shelled germ was swallowed.
    id: "shell",
    trigger: (i) =>
      swallowedShelled(i.events) ? { text: COACH_COPY.shell } : null,
    finished: byOrder,
  },
  {
    // Right after a playback in which a hidden germ came into view.
    id: "hiddenGerm",
    trigger: (i) =>
      revealed(i.events) ? { text: COACH_COPY.hiddenGerm } : null,
    finished: byOrder,
  },
  {
    // Turn 2 planning: the telegraph arrows.
    id: "telegraph",
    trigger: (i) =>
      i.battle.turn === 2
        ? { text: COACH_COPY.telegraph(killed(i.events)) }
        : null,
    finished: byOrder,
  },
  {
    // Turn 3 and on, if nothing shelled has been swallowed yet.
    id: "tryShell",
    trigger: (i, s) => {
      if (i.battle.turn < 3 || seenSwallowed(s, i)) return null;
      const shelled = [
        ...new Set(
          i.battle.germs
            .filter((p) => wallOf(p) === "sealed")
            .map((p) => p.kind),
        ),
      ];
      return shelled.length === 0
        ? null
        : { text: COACH_COPY.tryShell(germList(shelled)) };
    },
    finished: (i, s) => seenSwallowed(s, i),
  },
  {
    // A picked swarm, free and loaded, with no order yet, where the battle bar offers Wall off.
    id: "wallOff",
    trigger: (i) => {
      const sel = i.ui.selected;
      if (!i.wallOffOffered || !sel) return null;
      if (i.ui.orders.some((o) => o.swarmId === sel)) return null;
      return wallOffPreview(i.battle, sel)?.reason === null
        ? { text: COACH_COPY.wallOff(verb(i)), target: "wallOff" }
        : null;
    },
    finished: byOrder,
  },
  {
    // A fight with the medication glow.
    id: "medication",
    trigger: (i) => (medicated(i) ? { text: COACH_COPY.medication } : null),
    finished: (i) => i.ui.selected !== null,
  },
  {
    // A charge is available and none is picked yet.
    id: "charge",
    trigger: (i) => {
      if (chargeChosen(i)) return null;
      const have = availableCharges(i.battle);
      if (have.length === 0) return null;
      const charge = have.includes("antifungal") ? "antifungal" : have[0]!;
      return {
        text: COACH_COPY.charge(verb(i), CHARGE_BUTTON[charge]),
        target: charge,
      };
    },
    finished: chargeChosen,
  },
  {
    // A stall mark on the board.
    id: "stall",
    trigger: (i) =>
      i.battle.intents.some((x) => x.type === "stall")
        ? { text: COACH_COPY.stall }
        : null,
    finished: byNextTurn,
  },
  {
    // An incoming ring on the board.
    id: "incoming",
    trigger: (i) =>
      incomingKey(i.battle).incoming ? { text: COACH_COPY.incoming } : null,
    finished: byNextTurn,
  },
  {
    // Right after a playback in which a shelled germ was swallowed, with medication.
    id: "shellMedicine",
    trigger: (i) =>
      medicated(i) && swallowedShelled(i.events)
        ? { text: COACH_COPY.shellMedicine }
        : null,
    finished: byOrder,
  },
  {
    // A hot tile on the board.
    id: "heat",
    trigger: (i) =>
      i.battle.board.tiles.some((t) => t.inflammation > 0)
        ? { text: COACH_COPY.heat }
        : null,
    finished: byNextTurn,
  },
];

const ENTRY = new Map(COACH_CATALOGUE.map((m) => [m.id, m]));

/** The first catalogue mark whose trigger holds and that has not been seen. */
export function coachMark(state: CoachState, i: CoachInput): CoachMark | null {
  if (!state.on || i.mode !== "planning") return null;
  for (const entry of COACH_CATALOGUE) {
    if (state.seen.includes(entry.id)) continue;
    const shown = entry.trigger(i, state);
    if (shown) return { id: entry.id, ...shown };
  }
  return null;
}

/**
 * The state after the input changed (call it after every order, selection or charge change, and
 * when a turn starts). Finished marks and marks that have been on screen for two turns are seen
 * for good; the mark now showing, if new, records the turn it showed on. Ending a turn satisfies
 * playTurn too, so it never shows after turn 1.
 */
export function advanceCoach(state: CoachState, i: CoachInput): CoachState {
  let next: CoachState = {
    ...state,
    swallowed: seenSwallowed(state, i),
  };
  // Switched off, nothing shows, so nothing is finished or retired: a hidden mark is not seen.
  if (!state.on) return next;
  const seen = new Set(next.seen);
  if (i.mode === "planning" && i.battle.turn > 1) seen.add("playTurn");
  for (const [key, since] of Object.entries(next.shownOn)) {
    const id = key as CoachMarkId;
    if (seen.has(id)) continue;
    if (
      ENTRY.get(id)!.finished(i, next, since) ||
      i.battle.turn - since >= RETIRE_AFTER_TURNS
    )
      seen.add(id);
  }
  next = { ...next, seen: [...seen] };
  const mark = coachMark(next, i);
  if (!mark) return next;
  const first = next.shownOn[mark.id];
  // A restarted or new fight begins at turn 1 again: count its turns afresh.
  if (first !== undefined && first <= i.battle.turn) return next;
  return {
    ...next,
    shownOn: { ...next.shownOn, [mark.id]: i.battle.turn },
  };
}

/**
 * A fight begins (mounted or started over): marks left showing in an earlier fight count their
 * turns afresh, so one is never retired in a fight it has not shown in. Seen marks stay seen.
 */
export const startFight = (state: CoachState): CoachState => ({
  ...state,
  shownOn: {},
});

/** "Got it": the mark is seen for good. */
export function dismissCoach(state: CoachState, id: CoachMarkId): CoachState {
  return state.seen.includes(id)
    ? state
    : { ...state, seen: [...state.seen, id] };
}

/**
 * The menu's switch: off hides every mark until it is back on; seen marks stay seen. A mark that
 * was showing counts its turns afresh once the coach is back on, so it is not retired at once.
 */
export const setCoachOn = (state: CoachState, on: boolean): CoachState =>
  state.on === on ? state : { ...state, on, shownOn: {} };

/** "Start the coach over": every mark can show again, and the coach is on. */
export const restartCoach = (): CoachState => START_COACH;
