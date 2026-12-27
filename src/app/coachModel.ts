import { availableCharges } from "../sim/battle/chargeOrder";
import { telegraph, type TelegraphMark } from "../sim/battle/intents";
import { inflammationPreview } from "../sim/battle/resolve";
import { engulfsByGerm, isBigGerm, wallOffPreview } from "../sim/battle/orders";
import { germDescription, germList, germName } from "../sim/germNames";
import { PARAMS } from "../sim/params";
import { wallOf, type GermKindId } from "../sim/germs";
import { anyWallsOffNow } from "../sim/battle/carried";
import type {
  BattleState,
  BusyReason,
  ChargeKind,
  GermId,
  SimEvent,
} from "../sim/types";
import { incomingKey } from "./arrivalModel";
import { BATTLE_STATUS_COPY } from "./battleModel";
import { busyReasonOf } from "./info";
import { PLACE_LABEL } from "./placementModel";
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
  | "vessels"
  | "placeSwarm"
  | "pickUp"
  | "placeButton"
  | "pickSwarm"
  | "giveOrder"
  | "playTurn"
  | "bite"
  | "pair"
  | "bigGerm"
  | "grow"
  | "spread"
  | "spore"
  | "busySwarm"
  | "shell"
  | "hiddenGerm"
  | "telegraph"
  | "tryShell"
  | "wallOff"
  | "wallsOffSoon"
  | "medication"
  | "charge"
  | "placeCharge"
  | "stall"
  | "incoming"
  | "shellMedicine"
  | "heat"
  | "heatForecast";

/** A control the coach outlines: the main button (Place, then Play Turn), Wall off, or a charge chip. */
export type CoachTarget = "endTurn" | "wallOff" | ChargeKind;

/** The coach mark to show: its mechanic, its line and the control it names. */
export interface CoachMark {
  readonly id: CoachMarkId;
  readonly text: string;
  readonly target?: CoachTarget;
}

/** The word for pressing a control: "Choose" after a key, else "Tap" on a coarse pointer and "Click" on a fine one. */
export type CoachVerb = "Tap" | "Click" | "Choose";

/**
 * Every coach mark's copy. Tests import these; nothing else spells the lines out. "swarm[swarm]"
 * puts a small picture right after a word (src/ui/icons.ts); the line has to read as whole
 * sentences without it.
 */
export const COACH_COPY = {
  vessels: (verb: CoachVerb) =>
    `Hi, I'm Zoreo! Red rings[vessel] are blood vessels, where your cells come in. ${verb} one!`,
  placeSwarm:
    "That's a swarm[swarm]: a team of your germ-fighting cells. Start near germs, one per vessel!",
  pickUp: (verb: CoachVerb) =>
    `Changed your mind? ${verb} a placed swarm to pick it back up.`,
  placeButton: (verb: CoachVerb) =>
    `All in! ${verb} ${PLACE_LABEL} and your swarms join the fight.`,
  /**
   * `hello`: Zoreo has not said hi yet (he does on the vessels mark when a fight opens with
   * placement). `explain`: he has not said what a swarm is yet (he does on the placeSwarm mark).
   */
  pickSwarm: (verb: CoachVerb, say: { hello: boolean; explain: boolean }) =>
    (say.hello ? "Hi, I'm Zoreo! " : "") +
    (say.explain
      ? `These swarms[swarm] are teams of your germ-fighting cells. ${verb} one!`
      : `These swarms are your cells. ${verb} one to pick it.`),
  brightTiles: (verb: CoachVerb) =>
    `See the bright tiles? That's where it can go. ${verb} one to move closer.`,
  /** Says what the germ is, with its picture. No "a" before the name: "a Aspergillus" is wrong. */
  swallow: (verb: CoachVerb, kind: GermKindId) =>
    `Ooh, ${germName(kind)}[${kind}]! That's ${germDescription(kind)}. ${verb} it to swallow it.`,
  playTurn:
    "Order the others too, or press Play Turn. I love it when everything moves at once!",
  bite: "One swarm alone only bites a big germ. Add a second swarm to swallow it whole!",
  pair: (heat: boolean) =>
    `A pair! Together they swallow it whole${heat ? ", but a fight that big heats the tile" : ""}.`,
  bigGerm: "Whoa, a big germ! It takes a pair of swarms to swallow one whole.",
  grow: "Uh-oh, a germ grew! Catch germs early, while they're small.",
  spread:
    "A germ spread to the next tile! A swarm standing in its way would have blocked it.",
  spore: (germ: string) =>
    `The ${germ} threw a spore a few tiles away. Spores start new germs far from home!`,
  busySwarm: (reason: BusyReason) =>
    reason === "digesting"
      ? "A fork means that swarm is digesting. Swallowing takes time, so it waits."
      : "An hourglass means that swarm is resting after walling off, so it waits.",
  shell:
    "Hmm, swallowed but not finished. Its shell keeps it alive inside your cells.",
  telegraph: (killed: boolean) =>
    `${killed ? "Nice, you finished it! " : ""}I watch the signs by each germ: they show what it does next.`,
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
    `Can't finish a germ? ${verb} Wall off to seal it in a granuloma, then rest a turn.`,
  wallsOffSoon:
    "Carried too long! If nothing finishes it this turn, your body walls it off in a granuloma: the G in CGD.",
  heat: `Dots and stripes: a hot tile. Heat wears down your ${BATTLE_STATUS_COPY.tissue.label} meter and slows swarms that start there.`,
  heatForecast:
    "See the flame in a tile's corner? That tile heats up when you play this turn.",
} as const;

/** The bubble's button, which covers it: tapping the bubble closes the mark (#121). */
export const COACH_CLOSE_LABEL = "Close tip";
/** Zoreo's button, while he has a mark to repeat. */
export const COACH_REPEAT_LABEL = "Show Zoreo's last tip again";

/** What the coach remembers for the session: across fights, arcs and starting a fight over. */
export interface CoachState {
  /** Seen: finished, closed by the player or retired. These never come back. */
  readonly seen: readonly CoachMarkId[];
  /** The turn each mark first showed on, for the retire rule. */
  readonly shownOn: Readonly<Partial<Record<CoachMarkId, number>>>;
  /** A shelled germ has been swallowed this session. */
  readonly swallowed: boolean;
  /** The player's switch, from the in-game menu: while it is off, no mark shows. */
  readonly on: boolean;
  /** The last mark shown in this fight, for Zoreo to repeat (#121). */
  readonly last: Omit<CoachMark, "target"> | null;
  /** The turn the player asked for `last` again, while it is open. It closes when a turn plays. */
  readonly repeatedOn: number | null;
}

/** Nothing seen, and the coach on: a new player, or one whose storage is blocked. */
export const START_COACH: CoachState = {
  seen: [],
  shownOn: {},
  swallowed: false,
  on: true,
  last: null,
  repeatedOn: null,
};

/** A mark that is ignored retires after this many turns on screen. */
export const RETIRE_AFTER_TURNS = 2;

/**
 * Marks show while the swarms are placed (the placement marks) and while the player plans a turn
 * (the rest); they are hidden during playback and when the fight is over.
 */
export type CoachMode = "placing" | "planning" | "playback" | "over";

export interface CoachInput {
  readonly battle: BattleState;
  /** Pending orders, the selection and the picked or queued charge. */
  readonly ui: OrderUi;
  readonly mode: CoachMode;
  /** The events of the turn played back (#109); before the first turn, what Place revealed. */
  readonly events: readonly SimEvent[];
  /** What the player acts with: a key if that was the last input, else a coarse or fine pointer. */
  readonly pointer: "tap" | "click" | "key";
  /** The battle bar offers Wall off (Arc 1's does not). */
  readonly wallOffOffered: boolean;
  /** Swarms not on a vessel yet while placing; 0 once the fight is on. */
  readonly unplaced: number;
}

/** Swarms on a vessel: every swarm once the fight is on. */
const placed = (i: CoachInput) => PARAMS.swarmCount - i.unplaced;

/** Some swarms are on vessels and some are still to place. */
const partlyPlaced = (i: CoachInput) => placed(i) > 0 && i.unplaced > 0;

/** The coach's mode: planning only when swarms are not being placed, a turn is not playing and the fight is not over. */
export const coachMode = (
  playing: boolean,
  over: boolean,
  placing: boolean,
): CoachMode =>
  playing ? "playback" : over ? "over" : placing ? "placing" : "planning";

/** The playback had an event of this type. */
const happened = (events: readonly SimEvent[], type: SimEvent["type"]) =>
  events.some((e) => e.type === type);

const swallowedShelled = (events: readonly SimEvent[]) =>
  events.some((e) => e.type === "Engulfed" && e.wall === "sealed");

/** The kind of a germ on the board, or null once it is gone. */
const germKindOf = (b: BattleState, id: GermId) =>
  b.germs.find((p) => p.id === id)?.kind ?? null;

const hasOrder = (i: CoachInput) =>
  i.ui.orders.length > 0 || i.ui.chargeOrder !== null;

const chargeChosen = (i: CoachInput) =>
  i.ui.charge !== null || i.ui.chargeOrder !== null;

const VERB = {
  tap: "Tap",
  click: "Click",
  key: "Choose",
} as const satisfies Record<CoachInput["pointer"], CoachVerb>;
const verb = (i: CoachInput): CoachVerb => VERB[i.pointer];

const medicated = (i: CoachInput) => i.battle.meds.glow > 0;

/**
 * The telegraph marks the board draws now, with the pending orders and charge applied: a mark an
 * engulf, a bite or a charge cancels is not drawn (telegraphView), so no coach mark may point at it.
 */
const drawnMarks = (i: CoachInput): TelegraphMark[] =>
  telegraph(i.battle, i.ui.orders, i.ui.chargeOrder).filter(
    (m) => !m.cancelledBy && !m.cancelledByCharge && !m.cancelledByBite,
  );
const drawsMark = (i: CoachInput, types: readonly TelegraphMark["type"][]) =>
  drawnMarks(i).some((m) => types.includes(m.type));

/**
 * Whether the board paints a corner flame: the forecast (shown once an order or a charge is
 * pending) heats a tile. A flame on a door a group lands on is drawn over its incoming ring.
 */
export function visibleFlame(i: CoachInput): boolean {
  return (
    hasOrder(i) &&
    inflammationPreview(i.battle, i.ui.orders, i.ui.chargeOrder).rising.length >
      0
  );
}

/** The queued engulfs on big germs, each with how many swarms it takes: one bites, two or more pair. */
const bigEngulfs = (i: CoachInput) =>
  engulfsByGerm(i.battle, i.ui.orders)
    .filter((g) => isBigGerm(i.battle, g.germ))
    .map((g) => g.swarmIds.length);

const pairQueued = (i: CoachInput) => bigEngulfs(i).some((n) => n > 1);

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
  /** When it can show: while the swarms are placed, or (the default) while a turn is planned. */
  readonly when?: Extract<CoachMode, "placing" | "planning">;
  readonly trigger: Trigger;
  readonly finished: Finished;
}

const byOrder: Finished = (i) => hasOrder(i);
const byNextTurn: Finished = (i, _s, since) => i.battle.turn > since;

/**
 * Every coach mark, in priority order: when several qualify, the first one not yet seen shows. The
 * order follows how a new player meets things: the placement marks while the swarms are placed;
 * then picking and ordering, Play Turn, a bite or a pair just ordered, shells, a hidden germ, the
 * telegraph, hot tiles, big germs, germs growing, spreading and sporing, trying a shell, walling
 * off, a load the body is about to wall off (#112), busy swarms, then medication, charges, stall
 * marks, incoming rings and the heat forecast. Placing a picked charge comes first: it answers what
 * the player just did.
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
    // Placing, nothing placed yet: what a vessel is, and to pick one.
    id: "vessels",
    when: "placing",
    trigger: (i) =>
      placed(i) === 0 ? { text: COACH_COPY.vessels(verb(i)) } : null,
    finished: (i) => placed(i) > 0,
  },
  {
    // One placed and more to go: what a swarm is, and one per vessel.
    id: "placeSwarm",
    when: "placing",
    trigger: (i) => (partlyPlaced(i) ? { text: COACH_COPY.placeSwarm } : null),
    finished: (i) => placed(i) >= 2 || i.unplaced === 0,
  },
  {
    // Some placed and more to go: a placed swarm can be picked back up.
    id: "pickUp",
    when: "placing",
    trigger: (i) =>
      partlyPlaced(i) ? { text: COACH_COPY.pickUp(verb(i)) } : null,
    finished: (i) => i.ui.selected !== null || i.unplaced === 0,
  },
  {
    // Every swarm placed: the Place button.
    id: "placeButton",
    when: "placing",
    trigger: (i) =>
      i.unplaced === 0
        ? { text: COACH_COPY.placeButton(verb(i)), target: "endTurn" }
        : null,
    finished: (i) => i.mode !== "placing",
  },
  {
    // The first planning turn: pick a swarm.
    id: "pickSwarm",
    trigger: (i, s) => ({
      text: COACH_COPY.pickSwarm(verb(i), {
        hello: !s.seen.includes("vessels"),
        explain: !s.seen.includes("placeSwarm"),
      }),
    }),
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
      return { text: COACH_COPY.swallow(verb(i), germ.kind) };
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
    // One swarm alone ordered onto a big germ: it only bites.
    id: "bite",
    trigger: (i) =>
      bigEngulfs(i).includes(1) ? { text: COACH_COPY.bite } : null,
    finished: (i, s, since) => pairQueued(i) || byNextTurn(i, s, since),
  },
  {
    // Two or more swarms ordered onto one big germ: they swallow it whole, and the fight heats.
    id: "pair",
    trigger: (i) =>
      pairQueued(i)
        ? { text: COACH_COPY.pair(i.battle.settings.fightHeat > 0) }
        : null,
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
      happened(i.events, "Revealed") ? { text: COACH_COPY.hiddenGerm } : null,
    finished: byOrder,
  },
  {
    // From turn 2 (turn 1 has the basics), once a germ's next move is drawn: grow, spread or spore.
    // Not tied to turn 2 alone: a skip ahead can pass it, and it may have had nothing to show.
    id: "telegraph",
    trigger: (i) =>
      i.battle.turn >= 2 && drawsMark(i, ["grow", "spread", "spore"])
        ? { text: COACH_COPY.telegraph(happened(i.events, "Killed")) }
        : null,
    finished: byOrder,
  },
  {
    // A hot tile on the board. This early so that a three-turn fight reaches it (#120).
    id: "heat",
    trigger: (i) =>
      i.battle.board.tiles.some((t) => t.inflammation > 0)
        ? { text: COACH_COPY.heat }
        : null,
    finished: byNextTurn,
  },
  {
    // A big germ on the board, unless a bite or a pair mark already said what one takes.
    id: "bigGerm",
    trigger: (i, s) =>
      !s.seen.includes("bite") &&
      !s.seen.includes("pair") &&
      i.battle.germs.some((p) => !p.hidden && isBigGerm(i.battle, p))
        ? { text: COACH_COPY.bigGerm }
        : null,
    finished: byNextTurn,
  },
  {
    // Right after a playback in which a germ grew.
    id: "grow",
    trigger: (i) =>
      happened(i.events, "Grew") ? { text: COACH_COPY.grow } : null,
    finished: byNextTurn,
  },
  {
    // Right after a playback in which a germ spread to the next tile.
    id: "spread",
    trigger: (i) =>
      happened(i.events, "Spread") ? { text: COACH_COPY.spread } : null,
    finished: byNextTurn,
  },
  {
    // Right after a playback in which a germ threw a spore; it names the germ.
    id: "spore",
    trigger: (i) => {
      const spored = i.events.find((e) => e.type === "Spored");
      const kind =
        spored &&
        (germKindOf(i.battle, spored.newGermId) ??
          germKindOf(i.battle, spored.germId));
      return kind ? { text: COACH_COPY.spore(germName(kind)) } : null;
    },
    finished: byNextTurn,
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
    // A load label says "walls off": the body walls it off this turn unless it is finished (#112).
    // It names the disease here, not once the granuloma forms: that is often the fight's last
    // resolve, and the coach says nothing once a fight is over.
    id: "wallsOffSoon",
    trigger: (i) =>
      anyWallsOffNow(i.battle) ? { text: COACH_COPY.wallsOffSoon } : null,
    finished: byNextTurn,
  },
  {
    // A swarm that cannot take orders this turn: digesting, or resting after walling off.
    id: "busySwarm",
    trigger: (i) => {
      const reason = i.battle.swarms.map(busyReasonOf).find((r) => r !== null);
      return reason ? { text: COACH_COPY.busySwarm(reason) } : null;
    },
    finished: byNextTurn,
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
    // A pause sign drawn on the board (a charge set on the stalled germ hides it).
    id: "stall",
    trigger: (i) =>
      drawsMark(i, ["stall"]) ? { text: COACH_COPY.stall } : null,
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
    // A corner flame the player can see: that tile heats up when the turn plays.
    id: "heatForecast",
    trigger: (i) =>
      visibleFlame(i) ? { text: COACH_COPY.heatForecast } : null,
    finished: byNextTurn,
  },
];

const ENTRY = new Map(COACH_CATALOGUE.map((m) => [m.id, m]));

/** The last mark, while the player has it open again and no new one shows. */
const repeated = (state: CoachState, i: CoachInput): CoachMark | null =>
  state.on &&
  (i.mode === "placing" || i.mode === "planning") &&
  state.repeatedOn === i.battle.turn
    ? state.last
    : null;

/** What the bubble says: a mark that is due, or else the last one if the player asked for it again. */
export const shownMark = (state: CoachState, i: CoachInput): CoachMark | null =>
  coachMark(state, i) ?? repeated(state, i);

/** Zoreo has a mark to repeat: nothing shows, and one has shown in this fight. */
export const canRepeat = (state: CoachState, i: CoachInput): boolean =>
  state.on &&
  (i.mode === "placing" || i.mode === "planning") &&
  state.last !== null &&
  shownMark(state, i) === null;

/** Opens the last mark again. Display only: what is seen and when marks retire stay as they were. */
export const repeatMark = (state: CoachState, i: CoachInput): CoachState =>
  canRepeat(state, i) ? { ...state, repeatedOn: i.battle.turn } : state;

/** Closes what the bubble says: a mark that is due is seen for good, a repeated one just closes. */
export function closeMark(state: CoachState, i: CoachInput): CoachState {
  const due = coachMark(state, i);
  return due ? dismissCoach(state, due.id) : { ...state, repeatedOn: null };
}

/** The first catalogue mark whose trigger holds and that has not been seen. */
export function coachMark(state: CoachState, i: CoachInput): CoachMark | null {
  if (!state.on) return null;
  for (const entry of COACH_CATALOGUE) {
    if ((entry.when ?? "planning") !== i.mode) continue;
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
  // A new mark is the one to repeat from now on, and it replaces a repeated one.
  next = {
    ...next,
    last: { id: mark.id, text: mark.text },
    repeatedOn: null,
  };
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
 * turns afresh, so one is never retired in a fight it has not shown in. Seen marks stay seen. Zoreo
 * has nothing to repeat yet.
 */
export const startFight = (state: CoachState): CoachState => ({
  ...state,
  shownOn: {},
  last: null,
  repeatedOn: null,
});

/** The player closed the mark: it is seen for good. */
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
  state.on === on ? state : { ...state, on, shownOn: {}, repeatedOn: null };

/** "Start the coach over": every mark can show again, and the coach is on. */
export const restartCoach = (): CoachState => START_COACH;
