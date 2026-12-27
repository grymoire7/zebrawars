import type { TelegraphMark } from "../sim/battle/intents";
import type { InflammationPreview } from "../sim/battle/resolve";
import {
  carriedKillChance,
  isBigGerm,
  swarmMoveRange,
  type WallOffPreview,
} from "../sim/battle/orders";
import { PARAMS } from "../sim/params";
import { bodyWallsOffNow } from "../sim/battle/carried";
import { germName, germSub } from "../sim/germNames";
import { joinNames, swarmName } from "../sim/names";
import { germKind } from "../sim/germs";
import { sameCoord } from "../sim/board";
import { arrivalCard, arrivalId, isDue } from "./arrivalModel";
import type {
  BattleState,
  BusyReason,
  Coord,
  Order,
  Swarm,
  SwarmId,
} from "../sim/types";

export interface InfoRef {
  /** "arrival" ids are the incoming mark ids ("arrive:<index>"). */
  readonly kind: "germ" | "swarm" | "arrival";
  readonly id: string;
}

/** A short card for the side panel. */
export interface InfoCard {
  readonly title: string;
  readonly sub: string;
  readonly lines: readonly string[];
}

/** A swarm's order this turn: none (it holds), the order queued, or busy. */
export type OrderStatus =
  "none" | "move" | "hold" | "engulf" | "wallOff" | "busy";

/** While the swarms are placed (#89): whether a swarm is on a vessel yet. */
export type PlacementStatus = "unplaced" | "placed";

export interface SwarmStatus {
  readonly swarmId: SwarmId;
  readonly status: OrderStatus | PlacementStatus;
  /** Plain-language chip text. */
  readonly label: string;
  readonly selected: boolean;
}

export const STATUS_LABEL: Record<OrderStatus | PlacementStatus, string> = {
  none: "no order",
  move: "move",
  hold: "hold",
  engulf: "engulf",
  wallOff: "wall off",
  busy: "busy",
  unplaced: "not placed",
  placed: "placed",
};

/** The chip text of a swarm not on a vessel yet; the battle bar mutes it like "no order". */
export const UNPLACED_LABEL = STATUS_LABEL.unplaced;

/** On a busy swarm's card: how many turns it still cannot act. */
export const busyLine = (turns: number): string =>
  `Busy for ${turns} more turn`;
/** On a digesting swarm's card, beside how long it stays busy: why it is busy. */
export const DIGESTING_LINE = "Digesting: swallowing a germ takes time.";

/** The load label's tag the turn before the body walls the load off (#112). */
export const WALLS_OFF_TAG = "walls off";

/** The swarm card's line the turn before the body walls its load off (#112). */
export const WALLS_OFF_LINE =
  "Walls off this turn: unless medicine or a charge finishes its germ, your body seals the load in a granuloma.";

/** The pill above a loaded swarm: its load, tagged when the body walls it off this turn. */
export const loadLabelText = (load: number, wallsOff: boolean): string =>
  `load ${load}/${PARAMS.loadCap}${wallsOff ? `, ${WALLS_OFF_TAG}` : ""}`;
/** On a swarm's card once it has an engulf order in a fight with the digest turn. */
export const DIGEST_AHEAD_LINE = "Busy next turn, digesting what it engulfs.";
/**
 * How a big germ (#92) is taken: the engulf preview words a lone engulf on one with it, and the
 * germ card names it. `bigGermSize` is the battle settings' size from which a germ is big.
 */
export const NEEDS_PAIR = (bigGermSize: number) =>
  `needs a pair, or bite it down to size ${bigGermSize - 1}`;
/** On a big germ's card. */
export const BIG_GERM_LINE = (bigGermSize: number) =>
  `Big germ: ${NEEDS_PAIR(bigGermSize)}.`;
/**
 * The Key's line for big germs, with big germs on: the size badge that marks one, what a pair and
 * a bite do (#92), and the fight heat a pair adds (`fightHeat`, left out at 0). The board has no
 * other big-germ mark: the badge's number is the cue.
 */
export const bigGermKeyText = (bigGermSize: number, fightHeat: number) =>
  `Big germ: size ${bigGermSize} or more on its badge. It ${NEEDS_PAIR(bigGermSize)}. ` +
  `Two swarms that engulf it on the same turn take it whole, as one swarm takes a smaller germ` +
  (fightHeat > 0
    ? `, but each swarm beyond the first heats its tile ${fightHeat} more (fight heat). `
    : ". ") +
  `One swarm alone bites it 1 size smaller, which can stop it spreading or sporing.`;
/** The engulf preview's text for a lone engulf on a big germ: it bites it to `sizeAfter`. */
export const biteOddsText = (sizeAfter: number, bigGermSize: number) =>
  `Bites it to size ${sizeAfter}. Big germ: ${NEEDS_PAIR(bigGermSize)}.`;
/** The engulf preview's opening when the engulf joins a pair fight (#93) with `others`. */
export const pairOddsLine = (others: readonly SwarmId[]) =>
  `Pair fight with ${joinNames(others.map(swarmName))}.`;
/** The engulf preview's fight heat (#93): what the pair adds to the germ's tile. */
export const fightHeatLine = (heat: number) =>
  `Fight heat: its tile heats up ${heat} more.`;
/**
 * The engulf preview for a queued lone engulf on a big germ (#93): a pair still waiting for a
 * second swarm, or a bite to `sizeAfter`.
 */
export const waitingForPairText = (sizeAfter: number) =>
  `Waiting for a pair: order a second swarm to engulf it too, or this swarm bites it to size ${sizeAfter}.`;
/** On a germ's card: its telegraphed spread or spore will not happen, a bite leaves it too small. */
export const biteCancelsLine = (swarmId: SwarmId, act: "spread" | "spore") =>
  `nothing, ${swarmName(swarmId)} bites it too small to ${act}`;
/** On a swarm's card: how far it can move this turn. */
export const movesUpToLine = (tiles: number) => `Moves up to ${tiles} tiles`;

const xy = (c: Coord) => `${c.x},${c.y}`;

/** The swarm, germ or incoming mark on a tile (in that order), or null. */
export function entityAt(battle: BattleState, at: Coord): InfoRef | null {
  const s = battle.swarms.find((w) => sameCoord(w.at, at));
  if (s) return { kind: "swarm", id: s.id };
  const p = battle.germs.find((q) => !q.hidden && sameCoord(q.at, at));
  if (p) return { kind: "germ", id: p.id };
  const i = battle.arrivals.findIndex(
    (a) => isDue(a, battle) && sameCoord(a.door, at),
  );
  return i >= 0 ? { kind: "arrival", id: arrivalId(i) } : null;
}

export function sameRef(a: InfoRef | null, b: InfoRef | null): boolean {
  return a === b || (!!a && !!b && a.kind === b.kind && a.id === b.id);
}

/** One status per swarm: what order it has, or "no order" (it will hold). */
export function swarmStatuses(
  battle: BattleState,
  orders: readonly Order[],
  selected: SwarmId | null,
): SwarmStatus[] {
  return battle.swarms.map((s) => {
    const o = orders.find((q) => q.swarmId === s.id);
    const status: OrderStatus = o ? o.type : s.busyTurns > 0 ? "busy" : "none";
    return {
      swarmId: s.id,
      status,
      label: STATUS_LABEL[status],
      selected: s.id === selected,
    };
  });
}

/** One status per swarm while they are placed (#89): on a vessel or not yet. */
export function placementStatuses(
  ids: readonly SwarmId[],
  placed: (id: SwarmId) => boolean,
  selected: SwarmId | null,
): SwarmStatus[] {
  return ids.map((id) => {
    const status: PlacementStatus = placed(id) ? "placed" : "unplaced";
    return {
      swarmId: id,
      status,
      label: STATUS_LABEL[status],
      selected: id === selected,
    };
  });
}

/** How many swarms have an order, and how many are ordered out of the total. */
export function orderCount(statuses: readonly SwarmStatus[]): {
  ordered: number;
  total: number;
  holding: number;
} {
  const ordered = statuses.filter(
    (s) => s.status !== "none" && s.status !== "busy",
  ).length;
  const holding = statuses.filter((s) => s.status === "none").length;
  return { ordered, total: statuses.length, holding };
}

/** The quiet hint beside Play Turn, or "" when every swarm has an order. */
export function endTurnHint(holding: number): string {
  if (holding <= 0) return "";
  return `(${holding} ${holding === 1 ? "swarm" : "swarms"} will hold)`;
}

const BUSY_DOING: Record<BusyReason, string> = {
  digesting: "digesting",
  walledOff: "walling off",
};

/** Beside Play Turn when a busy swarm is selected (#102): why it takes no order. */
export const BUSY_HINT = (id: SwarmId, reason: BusyReason, turns: number) =>
  `(${swarmName(id)} is ${BUSY_DOING[reason]}: wait ${turns === 1 ? "a turn" : `${turns} turns`})`;

/** Why a swarm cannot take orders this turn, or null if it is free. */
export const busyReasonOf = (s: Swarm): BusyReason | null =>
  s.busyTurns > 0 ? (s.busyReason ?? null) : null;

/** BUSY_HINT for the selected swarm if it is busy; "" otherwise. */
export function busyHint(
  battle: BattleState,
  selected: SwarmId | null,
): string {
  const s = battle.swarms.find((w) => w.id === selected);
  const reason = s && busyReasonOf(s);
  return s && reason ? BUSY_HINT(s.id, reason, s.busyTurns) : "";
}

/**
 * What a fight with no free germ on the board is still waiting on, as the hint beside Play Turn:
 * a germ swallowed inside a swarm (its carried roll goes on each turn) or an arrival still due.
 * "" when a germ is on the board (the holding hint applies) or the fight is about to end.
 */
export function waitingHint(battle: BattleState): string {
  if (battle.germs.some((p) => !p.hidden)) return "";
  if (battle.swarms.some((w) => w.load.length > 0))
    return "(waiting on a swallowed germ)";
  if (battle.arrivals.length > 0) return "(a germ is still due to arrive)";
  return "";
}

const nextTurn = (m: TelegraphMark | undefined): string => {
  if (!m) return "nothing planned";
  if (m.cancelledBy)
    return `nothing, ${swarmName(m.cancelledBy)} engulfs it first`;
  if (m.cancelledByBite)
    return biteCancelsLine(
      m.cancelledByBite,
      m.type === "spore" ? "spore" : "spread",
    );
  if (m.cancelledByCharge) {
    return `nothing, the ${m.cancelledByCharge} charge kills it first (its arrow disappears)`;
  }
  if (m.type === "stall") return "nothing, held back by medication";
  if (m.type === "grow" || !m.to)
    return `grow from ${m.sizeBefore} to ${m.sizeAfter}`;
  const dest = xy(m.to);
  if (m.blockedBy) {
    const verb = m.type === "spore" ? "send a spore" : "spread";
    return `${verb} to ${dest}, but ${swarmName(m.blockedBy)} blocks it`;
  }
  return m.type === "spore"
    ? `send a spore to ${dest} (new size ${m.childSize})`
    : `spread to ${dest} (new size ${m.childSize})`;
};

/** The info card for a germ or swarm; null if it is gone. */
export function infoFor(
  battle: BattleState,
  marks: readonly TelegraphMark[],
  ref: InfoRef,
  orders: readonly Order[] = [],
): InfoCard | null {
  if (ref.kind === "arrival") {
    const mark = marks.find((m) => m.germId === ref.id);
    return mark ? arrivalCard(battle, mark) : null;
  }
  if (ref.kind === "germ") {
    const p = battle.germs.find((q) => q.id === ref.id);
    if (!p || p.hidden) return null;
    const kind = germKind(p.kind);
    const mark = marks.find((m) => m.germId === p.id);
    const bigSize = battle.settings.bigGermSize;
    return {
      title: germName(p.kind),
      sub: germSub(p.kind),
      lines: [
        `Size ${p.size}`,
        ...(bigSize !== null && isBigGerm(battle, p)
          ? [BIG_GERM_LINE(bigSize)]
          : []),
        mark?.type === "stall" && !mark.cancelledBy && !mark.cancelledByCharge
          ? "Held back by medication: it skips its action this turn."
          : `Next turn: ${nextTurn(mark)}.`,
        kind.wall === "leaky"
          ? "Engulfing it kills it."
          : "Sealed shell: engulfing it loads a swarm, but does not kill it.",
      ],
    };
  }
  const s = battle.swarms.find((w) => w.id === ref.id);
  if (!s) return null;
  const order = orders.find((o) => o.swarmId === s.id);
  const carried = s.load.map((c) => germName(c.kind));
  const lines = [
    s.load.length > 0
      ? `Load ${s.load.length}/${PARAMS.loadCap}: ${carried.join(", ")}`
      : `Load 0/${PARAMS.loadCap}`,
    ...(s.load.length > 0
      ? [
          `Carrying ${carried.join(", ")}: ${Math.round(carriedKillChance(battle) * 100)}% this turn`,
        ]
      : []),
    movesUpToLine(swarmMoveRange(battle, s)),
    order ? `Order: ${STATUS_LABEL[order.type]}` : "No order: it will hold",
  ];
  if (order?.type === "engulf" && battle.settings.digestTurns > 0)
    lines.push(DIGEST_AHEAD_LINE);
  if (s.busyTurns > 0) lines.push(busyLine(s.busyTurns));
  if (s.busyTurns > 0 && s.busyReason === "digesting")
    lines.push(DIGESTING_LINE);
  if (bodyWallsOffNow(battle, s)) lines.push(WALLS_OFF_LINE);
  return { title: swarmName(s.id), sub: "Neutrophils", lines };
}

/** What the wall-off card says walling off `id`'s load does. */
export function wallOffLines(
  id: SwarmId,
  w: Pick<
    WallOffPreview,
    "contents" | "inflammation" | "tissuePerTurn" | "busyTurns"
  >,
): string[] {
  const what = w.contents.map((c) => germName(c.kind)).join(", ");
  return [
    w.contents.length > 0
      ? `Seals what ${swarmName(id)} carries (${what}) into a granuloma on this tile.`
      : `${swarmName(id)} carries nothing to seal.`,
    `The tile is blocked for good and heats up to at least ${w.inflammation}` +
      (w.tissuePerTurn > 0 ? ` (-${w.tissuePerTurn} tissue a turn).` : "."),
    `${swarmName(id)} is busy for ${w.busyTurns} more turn after this one.`,
  ];
}

export interface HeatKey {
  /** Heat levels (1..3) present on the board right now. */
  readonly levels: readonly number[];
  /** Whether any tile is sure to heat up (the corner flame). */
  readonly forecast: boolean;
  /** Whether any tile heats up only if a swallowed germ survives (the faint flame, #82). */
  readonly forecastMaybe: boolean;
}

/**
 * Only the heat key items that matter on the current board: `rising` tiles sure to heat up and
 * `maybe` tiles that heat up only if a swallowed germ survives its kill roll.
 */
export function heatKey(
  battle: BattleState,
  rising: number,
  maybe = 0,
): HeatKey {
  const present = new Set(battle.board.tiles.map((t) => t.inflammation));
  return {
    levels: [1, 2, 3].filter((l) => present.has(l)),
    forecast: rising > 0,
    forecastMaybe: maybe > 0,
  };
}

/** The Key's row for the corner flame. */
export const FLAME_KEY_TEXT = "Corner flame: heats up next turn";
/** The Key's row for the faint corner flame (#82). */
export const MAYBE_FLAME_KEY_TEXT =
  "Faint corner flame: heats up only if a swallowed germ survives";

const tilesText = (n: number) => `${n} ${n === 1 ? "tile" : "tiles"}`;

/** `sure` plainly, `maybe` as a maybe: the shape both forecast parts share. */
const hedged = (
  label: string,
  sure: string | null,
  maybe: string | null,
): string =>
  maybe === null
    ? `${label}: ${sure}`
    : sure === null
      ? `Maybe ${label.toLowerCase()}: ${maybe}`
      : `${label}: ${sure}, maybe ${maybe}`;

/** The forecast's heat part: `sure` tiles heat up, `maybe` more only if a swallowed germ survives. */
export const heatingText = (sure: number, maybe: number): string =>
  hedged(
    "Heating up",
    sure > 0 ? tilesText(sure) : null,
    maybe === 0 ? null : sure > 0 ? `${maybe} more` : tilesText(maybe),
  );

/** The forecast's slowed part: `sure` swarms are slowed, `maybe` only if a swallowed germ survives. */
export const slowedText = (
  sure: readonly SwarmId[],
  maybe: readonly SwarmId[],
): string =>
  hedged(
    "Slowed",
    sure.length > 0 ? sure.map(swarmName).join(", ") : null,
    maybe.length > 0 ? maybe.map(swarmName).join(", ") : null,
  );

/** How many forecast tiles are sure to heat up, and how many only if a swallowed germ survives. */
export const risingCounts = (
  pv: InflammationPreview | null,
): { sure: number; maybe: number } => {
  const maybe = pv?.maybeRising.length ?? 0;
  return { sure: (pv?.rising.length ?? 0) - maybe, maybe };
};

/**
 * The battle bar's forecast line for an inflammation preview, or null with nothing to say. What
 * hangs on a kill roll is worded as a maybe; the player already knows a roll is coming, so this
 * tells them nothing about how it lands (#82).
 */
export function forecastLine(pv: InflammationPreview): string | null {
  const { sure, maybe } = risingCounts(pv);
  const sureSlowed = pv.slowed.filter((id) => !pv.maybeSlowed.includes(id));
  const parts = [
    pv.rising.length > 0 ? heatingText(sure, maybe) : "",
    pv.slowed.length > 0 ? slowedText(sureSlowed, pv.maybeSlowed) : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(". ") : null;
}

/** How the announcement opens when a swallowed-germ wait plays out without asking (#103). */
export const playedOutLine = (from: number, to: number) =>
  from === to
    ? `Nothing left to fight: the swallowed germ's rolls played out on turn ${from}.`
    : `Nothing left to fight: the swallowed germ's rolls played out over turns ${from} to ${to}.`;
