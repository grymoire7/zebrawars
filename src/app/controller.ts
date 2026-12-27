import { sameCoord } from "../sim/board";
import { telegraph, type TelegraphMark } from "../sim/battle/intents";
import {
  availableCharges,
  chargeOrderPreview,
  chargeOrderTargets,
  type ChargePreview,
} from "../sim/battle/chargeOrder";
import {
  engulfPreview,
  engulfTargets,
  moveOptions,
  swarmMoveRange,
  wallOffPreview,
  withOrder,
  type EngulfTarget,
  type WallOffPreview,
} from "../sim/battle/orders";
import { battleStatus, gradeOutcome } from "../sim/battle/outcome";
import { PARAMS } from "../sim/params";
import {
  canSkipAhead,
  inflammationPreview,
  resolveTurn,
  skipAhead,
  turnProblems,
  waitingOnSwallowedOnly,
  type InflammationPreview,
} from "../sim/battle/resolve";
import { swarmName } from "../sim/names";
import { shapeNoun, germName, germSub } from "../sim/germNames";
import {
  DIGEST_AHEAD_LINE,
  entityAt,
  infoFor,
  biteOddsText,
  fightHeatLine,
  pairOddsLine,
  waitingForPairText,
  sameRef,
  swarmStatuses,
  type InfoCard,
  type InfoRef,
  type SwarmStatus,
} from "./info";
import { createPlayback, type Playback, type Speed } from "../render/playback";
import { readingOrder } from "./boardCursor";
import type { StageControls } from "./stageControls";
import { playedOutAnnouncement, turnAnnouncement } from "./turnAnnouncement";
import type {
  Germ,
  BattleOutcome,
  BattleState,
  ChargeKind,
  Coord,
  Order,
  SimEvent,
  ChargeOrder,
  SwarmId,
} from "../sim/types";

/** In an order's odds: the swarm's move range now, and after the order. */
export const moveRangeLine = (now: number, after: number | null) =>
  `Move range ${now} -> ${after}.`;

export interface OrderUi {
  readonly orders: readonly Order[];
  readonly selected: SwarmId | null;
  /** The charge picked in the side panel, waiting for a target tap. */
  readonly charge: ChargeKind | null;
  /** The queued charge order (at most one per turn). */
  readonly chargeOrder: ChargeOrder | null;
}

const NONE: OrderUi = {
  orders: [],
  selected: null,
  charge: null,
  chargeOrder: null,
};

export const CHARGE_LABEL: Record<ChargeKind, string> = {
  antibacterial: "Antibacterial",
  antifungal: "Antifungal",
  strong: "Strong",
};

/** What the battle-bar button says: the action and its target, not the medicine's name. */
export const CHARGE_BUTTON: Record<ChargeKind, string> = {
  antibacterial: `Kill ${shapeNoun("bacterium", true)}`,
  antifungal: `Kill ${shapeNoun("mold")}`,
  strong: "Kill any",
};

/** Legal targets of the picked charge, given the pending swarm orders. */
export function orderChargeOrderTargets(battle: BattleState, ui: OrderUi) {
  return ui.charge ? chargeOrderTargets(battle, ui.orders, ui.charge) : [];
}

/** Where a charge order lands (its germ or swarm), or null if that is gone or hidden. */
export function chargeOrderAt(
  battle: BattleState,
  chargeOrder: ChargeOrder,
): Coord | null {
  if (chargeOrder.target === "germ") {
    const p = battle.germs.find((q) => q.id === chargeOrder.germId);
    return p && !p.hidden ? p.at : null;
  }
  return battle.swarms.find((s) => s.id === chargeOrder.swarmId)?.at ?? null;
}

/** A germ by name and tile, which tells two of a kind apart: "Streptococcus at 3,4". */
const germAt = (g: Germ): string => `${germName(g.kind)} at ${xy(g.at)}`;

/** What a charge order hits: "Streptococcus at 3,4", or "Swarm 1's load"; "" if it is gone. */
export function chargeOrderTarget(battle: BattleState, o: ChargeOrder): string {
  if (o.target === "load") return `${swarmName(o.swarmId)}'s load`;
  const g = battle.germs.find((q) => q.id === o.germId);
  return g ? germAt(g) : "";
}

/** A charge order preview, ready for the HUD. */
export interface ChargeOrderCard {
  readonly title: string;
  readonly text: string;
  /** A queued order (otherwise a hover preview). */
  readonly pending: boolean;
  readonly valid: boolean;
}

const INTENT_WORD = {
  grow: "growth",
  spread: "spread",
  spore: "spore",
  stall: "stall",
} as const;

/** What `chargeOrder` does, in plain words; null if its target does not exist. */
export function chargeOrderCardFor(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder,
  pending: boolean,
): ChargeOrderCard | null {
  const pv: ChargePreview | null = chargeOrderPreview(
    battle,
    orders,
    chargeOrder,
  );
  if (!pv) return null;
  const left = `${pv.chargesLeft} ${pv.charge} left after this.`;
  let text: string;
  if (pv.reason !== null) text = `Cannot use: ${pv.reason}.`;
  else if (chargeOrder.target === "germ") {
    const cancel =
      pv.cancels && pv.cancels.type !== "stall"
        ? ` Its planned ${INTENT_WORD[pv.cancels.type]} does not happen.`
        : "";
    text = `Kills it, no dice.${cancel} ${left}`;
  } else {
    const after = pv.loadAfter?.length ?? 0;
    text =
      `Clears ${germName(pv.kills.kind)} from ${swarmName(chargeOrder.swarmId)}'s load, no dice. Load ${after}/${PARAMS.loadCap}. ` +
      `${moveRangeLine(
        swarmMoveRange(
          battle,
          battle.swarms.find((s) => s.id === chargeOrder.swarmId)!,
        ),
        pv.moveRangeAfter,
      )} ${left}`;
  }
  return {
    title: `${CHARGE_LABEL[pv.charge]} charge on ${chargeOrderTarget(battle, chargeOrder)}`,
    text,
    pending,
    valid: pv.reason === null,
  };
}

/** Tiles the selected swarm may be ordered to: legal moves that are not another swarm's tile. */
export function orderOptions(
  battle: BattleState,
  ui: OrderUi,
): readonly Coord[] {
  if (!ui.selected) return [];
  return moveOptions(battle, ui.selected, ui.orders)
    .map((r) => r.at)
    .filter((c) => !battle.swarms.some((s) => sameCoord(s.at, c)));
}

/** Engulf targets for the selected swarm, given the other swarms' pending orders. */
export function orderTargets(
  battle: BattleState,
  ui: OrderUi,
): readonly EngulfTarget[] {
  if (!ui.selected) return [];
  return engulfTargets(battle, ui.selected, ui.orders);
}

const chargeOrderTargetAt = (battle: BattleState, ui: OrderUi, at: Coord) =>
  orderChargeOrderTargets(battle, ui).find((t) => sameCoord(t.at, at));

const targetAt = (
  battle: BattleState,
  ui: OrderUi,
  at: Coord,
): EngulfTarget | undefined => {
  const p = battle.germs.find((q) => sameCoord(q.at, at));
  return p && orderTargets(battle, ui).find((t) => t.germId === p.id);
};

const swarmAt = (battle: BattleState, at: Coord) =>
  battle.swarms.find((s) => sameCoord(s.at, at));

const wallable = (battle: BattleState, id: SwarmId) =>
  wallOffPreview(battle, id)?.reason === null;

/**
 * Queues wall off for `id`, or clears it if already queued. Does nothing if it cannot wall off, or
 * if `walls` is false (Arc 1 does not teach it).
 */
export function toggleWallOff(
  battle: BattleState,
  ui: OrderUi,
  id: SwarmId,
  walls = true,
): OrderUi {
  if (ui.orders.find((o) => o.swarmId === id)?.type === "wallOff") {
    return { ...ui, orders: clearOrder(ui.orders, id) };
  }
  if (!walls || !wallable(battle, id)) return ui;
  return {
    ...ui,
    orders: withOrder(ui.orders, { type: "wallOff", swarmId: id }),
  };
}

/**
 * What a tap on a tile (null = off the board) does:
 * - with a charge picked: a legal target queues the charge order (or clears it if already
 *   queued); any other tap puts the charge back and acts as below;
 * - own tile of the selected swarm: clear its order, or deselect it if it has none (a swarm with no
 *   order holds, so there is no hold order to queue; wall off has its own button);
 * - an option tile: queue the move, or clear it if that move is already queued;
 * - an engulf target's tile: queue the engulf, or clear it if already queued;
 * - another swarm: select it; anything else: deselect.
 */
export function tapTile(
  battle: BattleState,
  ui: OrderUi,
  at: Coord | null,
  walls = true,
): OrderUi {
  if (!at) return { ...ui, selected: null, charge: null };
  if (ui.charge) {
    const t = chargeOrderTargetAt(battle, ui, at);
    if (t) {
      const same = JSON.stringify(ui.chargeOrder) === JSON.stringify(t.order);
      return { ...ui, charge: null, chargeOrder: same ? null : t.order };
    }
    return tapTile(battle, { ...ui, charge: null }, at, walls);
  }
  const here = swarmAt(battle, at);
  const sel = battle.swarms.find((s) => s.id === ui.selected);
  if (here && here.id === sel?.id) {
    if (ui.orders.some((o) => o.swarmId === here.id))
      return { ...ui, orders: clearOrder(ui.orders, here.id) };
    return { ...ui, selected: null };
  }
  if (here) return { ...ui, selected: here.id };
  const target = sel && targetAt(battle, ui, at);
  if (sel && target) {
    const cur = ui.orders.find((o) => o.swarmId === sel.id);
    if (cur?.type === "engulf" && cur.germId === target.germId) {
      return { ...ui, orders: clearOrder(ui.orders, sel.id) };
    }
    return {
      ...ui,
      orders: withOrder(ui.orders, {
        type: "engulf",
        swarmId: sel.id,
        germId: target.germId,
        from: target.from,
      }),
    };
  }
  if (sel && orderOptions(battle, ui).some((c) => sameCoord(c, at))) {
    const cur = ui.orders.find((o) => o.swarmId === sel.id);
    if (cur?.type === "move" && sameCoord(cur.to, at)) {
      return { ...ui, orders: clearOrder(ui.orders, sel.id) };
    }
    return {
      ...ui,
      orders: withOrder(ui.orders, { type: "move", swarmId: sel.id, to: at }),
    };
  }
  return { ...ui, selected: null };
}

/**
 * The tiles worth a tap (#136), each group in reading order: the picked charge's targets; else the
 * germs the selected swarm can engulf, then the tiles it can move to; else the swarms without an
 * order, or all of them if each has one.
 */
export function usefulTiles(battle: BattleState, ui: OrderUi): Coord[] {
  if (ui.charge)
    return readingOrder(orderChargeOrderTargets(battle, ui).map((t) => t.at));
  if (ui.selected) {
    const ids = new Set(orderTargets(battle, ui).map((t) => t.germId));
    const germs = battle.germs.filter((g) => ids.has(g.id));
    return [
      ...readingOrder(germs.map((g) => g.at)),
      ...readingOrder(orderOptions(battle, ui)),
    ];
  }
  const waiting = battle.swarms.filter(
    (s) => !ui.orders.some((o) => o.swarmId === s.id),
  );
  return readingOrder(
    (waiting.length > 0 ? waiting : battle.swarms).map((s) => s.at),
  );
}

export function clearOrder(
  orders: readonly Order[],
  swarmId: SwarmId,
): Order[] {
  return orders.filter((o) => o.swarmId !== swarmId);
}

/** The swarm a number key picks: 1 is s1, 2 is s2 and so on; null when there is no such swarm. */
export function swarmByNumber(
  swarmIds: readonly SwarmId[],
  n: number,
): SwarmId | null {
  const id = `s${n}`;
  return swarmIds.includes(id) ? id : null;
}

/** One engulf's odds, ready for the HUD. */
export interface OddsEntry {
  readonly swarmId: SwarmId;
  /** The germ and its tile: "Streptococcus at 3,4". */
  readonly title: string;
  /** Germ name, for the secondary line and tooltip. */
  readonly germ: string;
  readonly text: string;
  /** 0..1 chance the germ dies. */
  readonly killChance: number;
  /** A queued order (otherwise a hover/target preview). */
  readonly pending: boolean;
  readonly valid: boolean;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Odds for engulfing `target` with `swarmId` given `orders`; null if the pair does not exist. */
export function oddsFor(
  battle: BattleState,
  orders: readonly Order[],
  swarmId: SwarmId,
  germId: string,
  from: Coord | null,
  pending: boolean,
): OddsEntry | null {
  const swarm = battle.swarms.find((s) => s.id === swarmId);
  const p = battle.germs.find((q) => q.id === germId);
  if (!swarm || !p) return null;
  const pv = engulfPreview(battle, orders, {
    type: "engulf",
    swarmId,
    germId,
    from,
  });
  if (!pv) return null;
  const range = moveRangeLine(
    swarmMoveRange(battle, swarm),
    pv.moveRangeIfLoaded,
  );
  let text: string;
  const bigSize = battle.settings.bigGermSize;
  // In a pair fight (#93) its lead swarm loads a sealed germ; the move range is the lead's.
  const lead = pv.pair[0] ?? swarmId;
  const loadRange = lead === swarmId ? ` ${range}` : "";
  if (pv.reason !== null) text = `Cannot engulf: ${pv.reason}.`;
  else if (pv.fight === "waitingForPair" && pv.sizeAfter !== null)
    text = waitingForPairText(pv.sizeAfter);
  else if (pv.outcome === "bites" && pv.sizeAfter !== null && bigSize !== null)
    text = biteOddsText(pv.sizeAfter, bigSize);
  else if (pv.outcome === "kills") text = "Kills it.";
  else if (pv.outcome === "loads") {
    text = `Loads ${swarmName(lead)} (can't kill it). Residual kill chance ${pct(pv.killChance)}.${loadRange}`;
  } else {
    text = `Loads ${swarmName(lead)} unless the residual kill succeeds. Residual kill chance ${pct(pv.killChance)}.${loadRange}`;
  }
  if (pv.reason === null && pv.fight === "pair") {
    const others = pv.pair.filter((id) => id !== swarmId);
    text = `${pairOddsLine(others)} ${text}`;
    if (pv.fightHeat > 0) text += ` ${fightHeatLine(pv.fightHeat)}`;
  }
  if (pv.reason === null && pv.busyTurns > 0) text += ` ${DIGEST_AHEAD_LINE}`;
  return {
    swarmId,
    title: germAt(p),
    germ: germSub(p.kind),
    text,
    killChance: pv.killChance,
    pending,
    valid: pv.reason === null,
  };
}

/** The wall-off card for the selected swarm. */
export interface WallCard extends WallOffPreview {
  readonly swarmId: SwarmId;
  readonly queued: boolean;
}

/** "plan": orders; "playback": a turn plays. */
export type ControllerMode = "plan" | "playback";

export interface ChargeChip {
  readonly charge: ChargeKind;
  readonly label: string;
  readonly count: number;
  readonly selected: boolean;
}

/**
 * The fight, once its swarms are on the board (a placed battle starts here after Place; see
 * battleStages): orders, turns and their playback.
 */
export interface Controller extends StageControls {
  /** The sim state (already the post-turn state during playback). */
  state(): BattleState;
  /** What the board should show: the pre-turn state while a turn plays, else state(). */
  displayState(): BattleState;
  mode(): ControllerMode;
  /** The latest turn's playback (finished ones included); null before the first turn. */
  playback(): Playback | null;
  /** Advances playback by real seconds; back to plan mode when it ends. */
  tick(dtSeconds: number): void;
  skip(): void;
  /** Plays the last turn again from its saved pre-turn state and events. */
  replay(): void;
  canReplay(): boolean;
  speed(): Speed;
  setSpeed(speed: Speed): void;
  /** Skip playback by default (prefers-reduced-motion), with a summary pulse instead. */
  reducedMotion(): boolean;
  setReducedMotion(on: boolean): void;
  /**
   * The events the player saw played back, for the coach (#109), as far as playback has revealed
   * them; before the first turn, what the fight opened with. After Skip ahead or a played-out wait
   * only the last turn's, since only it was played back.
   */
  playedEvents(): readonly SimEvent[];
  canEndTurn(): boolean;
  /** The battle has ended (status over); ordering is off. Playback may still be running. */
  over(): boolean;
  /** The grade, once over. */
  outcome(): BattleOutcome | null;
  /** Wall off preview for the selected swarm when it is loaded or has the order queued. */
  wallCard(): WallCard | null;
  /** Queues or clears wall off for the selected swarm. */
  wallOff(): void;
  /** What the pending orders do to inflammation; null with no orders or during playback. */
  forecast(): InflammationPreview | null;
  orders(): readonly Order[];
  selected(): SwarmId | null;
  /** Legal destinations for the selected swarm. */
  options(): readonly Coord[];
  /** Germs the selected swarm can engulf, with the tile to engulf from. */
  targets(): readonly EngulfTarget[];
  /** Odds for the hovered target, else the selected swarm's engulf order, else all engulf orders. */
  odds(): OddsEntry[];
  /** One status per swarm, for the order list. */
  statuses(): SwarmStatus[];
  /** Info card for the hovered, else tapped, else selected germ or swarm. */
  info(): InfoCard | null;
  /** Pointer tile (null = off the board); only changes the odds and info panels. */
  hover(at: Coord | null): void;
  /** Charges with uses left, as chips; the picked one is marked. */
  charges(): ChargeChip[];
  /** Picks a charge to target (again to put it back). */
  pickCharge(charge: ChargeKind | null): void;
  /** The picked charge has no legal target right now. */
  noTargets(): boolean;
  chargeOrder(): ChargeOrder | null;
  clearChargeOrder(): void;
  /** Hover preview of a charge target, else the queued charge order's preview. */
  chargeOrderCard(): ChargeOrderCard | null;
  /** Board marks for the picked charge's targets and the queued dose. */
  dose(): { targets: Coord[]; queued: Coord | null };
  /** Telegraph marks as they will resolve with the pending orders. */
  marks(): TelegraphMark[];
  /** Why the last Play Turn was refused; cleared by any order change. */
  problems(): readonly string[];
  select(id: SwarmId | null): void;
  /** A number key: select that swarm (1 is s1); a number with no swarm changes nothing. */
  pickNumber(n: number): void;
  tap(at: Coord | null): void;
  clearOrder(id: SwarmId): void;
  /** Resolves with the pending orders, swaps in the new state and plays the turn. */
  endTurn(): void;
  /** No turn ahead has anything to decide (#101; sim canSkipAhead), and no turn is playing. */
  canSkipAhead(): boolean;
  /**
   * Plays the waiting turns at once (sim skipAhead), every swarm holding; queued orders are
   * dropped. Stops early after a turn whose state `stop` picks. The announcement covers every
   * skipped turn; playback and Replay show the last one.
   */
  skipAhead(stop?: (next: BattleState) => boolean): void;
  /** The fight waits only on a swallowed germ (#103; sim waitingOnSwallowedOnly), no turn playing. */
  canPlayOut(): boolean;
  /**
   * Plays out a swallowed-germ wait without asking (#103): skipAhead, and the
   * announcement opens with playedOutLine for the turns played.
   */
  playOut(stop?: (next: BattleState) => boolean): void;
  /**
   * Starts over from `load` (a placed fight: from just after Place, without its reveal events).
   * The screen restarts a fight through battleStages instead, which goes back to placement.
   */
  reset(): void;
}

/** What a played turn needs to be replayed. */
interface PlayedTurn {
  readonly before: BattleState;
  readonly orders: readonly Order[];
  readonly chargeOrder: ChargeOrder | null;
  readonly events: readonly SimEvent[];
  readonly after: BattleState;
}

export function createController(
  load: () => BattleState,
  onChange: (c: Controller) => void,
  options: {
    reducedMotion?: boolean;
    walls?: boolean;
    speed?: Speed;
    /** Events the fight opens with (what Place revealed), for the coach until the first turn. */
    events?: readonly SimEvent[];
    /** What the fight opens with announced (what Place did), until the first turn. */
    announcement?: string;
  } = {},
): Controller {
  let state = load();
  let events: readonly SimEvent[] = options.events ?? [];
  let ui: OrderUi = NONE;
  let problems: readonly string[] = [];
  let hovered: Coord | null = null;
  let inspected: InfoRef | null = null;
  let last: PlayedTurn | null = null;
  let pb: Playback | null = null;
  let speed: Speed = options.speed ?? 1;
  let reduced = options.reducedMotion ?? false;
  let said = options.announcement ?? "";
  // The last turns were a play-out (#103), so `said` has had its time to be heard.
  let playedOut = false;
  const playing = () => pb !== null && !pb.done;
  const hoverTarget = () =>
    hovered ? targetAt(state, ui, hovered) : undefined;
  const hoverChargeOrder = () =>
    hovered ? chargeOrderTargetAt(state, ui, hovered) : undefined;
  const hoverRef = () => (hovered ? entityAt(state, hovered) : null);
  const over = () => battleStatus(state).over;
  const set = (next: OrderUi) => {
    if (playing() || over()) return;
    ui = next;
    problems = [];
    onChange(c);
  };
  const play = (turn: PlayedTurn, instant: boolean) => {
    pb = createPlayback(turn.before, turn.events, turn.after, speed);
    if (instant) pb.skip();
    onChange(c);
  };
  /**
   * Swaps in a played turn's state, clears the plan and plays it; `announcement` is what the turn
   * (or every skipped one) did.
   */
  const commit = (turn: PlayedTurn, announcement: string) => {
    last = turn;
    state = turn.after;
    said = announcement;
    ui = NONE;
    problems = [];
    hovered = null;
    inspected = null;
    play(turn, reduced);
  };
  /** Skip ahead (sim skipAhead); with `playingOut` the announcement says why (#103). */
  const skip = (
    stop: ((next: BattleState) => boolean) | undefined,
    playingOut: boolean,
  ) => {
    const before = state;
    const r = skipAhead(before, stop);
    const to = r.state.turn - 1;
    // The screen starts a play-out the moment the turn before it ends: say that turn's too.
    const unheard = playedOut || !said ? "" : `${said} `;
    const announcement = playingOut
      ? unheard + playedOutAnnouncement(before, r.events, to)
      : turnAnnouncement(before, r.events, to);
    playedOut = playingOut;
    commit(
      {
        before: r.last.before,
        orders: [],
        chargeOrder: null,
        events: r.last.events,
        after: r.state,
      },
      announcement,
    );
  };
  const c: Controller = {
    state: () => state,
    displayState: () => (pb && !pb.done ? pb.displayState() : state),
    mode: () => (playing() ? "playback" : "plan"),
    playback: () => pb,
    tick(dt) {
      if (pb && !pb.done && pb.advance(dt)) onChange(c);
    },
    skip() {
      if (!playing()) return;
      pb!.skip();
      onChange(c);
    },
    replay() {
      if (playing() || !last) return;
      play(last, false);
    },
    canReplay: () => !playing() && last !== null,
    speed: () => speed,
    setSpeed(next) {
      speed = next;
      if (pb) pb.speed = next;
      onChange(c);
    },
    reducedMotion: () => reduced,
    setReducedMotion(on) {
      reduced = on;
      onChange(c);
    },
    playedEvents: () =>
      pb && !pb.done ? pb.revealed() : (last?.events ?? events),
    canEndTurn: () => !playing() && !over(),
    over,
    outcome: () => (over() ? gradeOutcome(state) : null),
    wallCard() {
      const id = ui.selected;
      const pv = id ? wallOffPreview(state, id) : null;
      // No order to offer where only the body walls off (#112).
      if (!id || !pv || over() || !state.settings.wallOffOrder) return null;
      const queued = ui.orders.some(
        (o) => o.swarmId === id && o.type === "wallOff",
      );
      return pv.contents.length > 0 || queued
        ? { ...pv, swarmId: id, queued }
        : null;
    },
    wallOff() {
      if (ui.selected)
        set(toggleWallOff(state, ui, ui.selected, options.walls));
    },
    forecast: () =>
      playing() || over() || (ui.orders.length === 0 && !ui.chargeOrder)
        ? null
        : inflammationPreview(state, ui.orders, ui.chargeOrder),
    orders: () => ui.orders,
    selected: () => ui.selected,
    options: () => orderOptions(state, ui),
    targets: () => orderTargets(state, ui),
    odds() {
      const sel = ui.selected;
      const ht = hoverTarget();
      if (sel && ht) {
        const e = oddsFor(state, ui.orders, sel, ht.germId, ht.from, false);
        return e ? [e] : [];
      }
      const engulfs = ui.orders.flatMap((o) =>
        o.type === "engulf" ? [o] : [],
      );
      const shown = engulfs.some((o) => o.swarmId === sel)
        ? engulfs.filter((o) => o.swarmId === sel)
        : engulfs;
      return shown.flatMap((o) => {
        const e = oddsFor(state, ui.orders, o.swarmId, o.germId, o.from, true);
        return e ? [e] : [];
      });
    },
    charges: () =>
      availableCharges(state).map((charge) => ({
        charge,
        label: CHARGE_BUTTON[charge],
        count: state.meds.charges[charge],
        selected: ui.charge === charge,
      })),
    pickCharge(charge) {
      const ok = charge === null || availableCharges(state).includes(charge);
      if (ok) set({ ...ui, charge: ui.charge === charge ? null : charge });
    },
    noTargets: () =>
      ui.charge !== null && orderChargeOrderTargets(state, ui).length === 0,
    chargeOrder: () => ui.chargeOrder,
    clearChargeOrder: () => set({ ...ui, chargeOrder: null, charge: null }),
    chargeOrderCard() {
      if (playing() || over()) return null;
      const ht = hoverChargeOrder();
      if (ht) return chargeOrderCardFor(state, ui.orders, ht.order, false);
      return ui.chargeOrder
        ? chargeOrderCardFor(state, ui.orders, ui.chargeOrder, true)
        : null;
    },
    dose() {
      if (playing() || over()) return { targets: [], queued: null };
      return {
        targets: orderChargeOrderTargets(state, ui).map((t) => t.at),
        queued: ui.chargeOrder ? chargeOrderAt(state, ui.chargeOrder) : null,
      };
    },
    statuses: () => swarmStatuses(state, ui.orders, ui.selected),
    info() {
      if (playing()) return null;
      const ref =
        hoverRef() ??
        inspected ??
        (ui.selected ? { kind: "swarm" as const, id: ui.selected } : null);
      return ref ? infoFor(state, c.marks(), ref, ui.orders) : null;
    },
    hovered: () => hovered,
    hover(at) {
      if (playing()) return;
      const before = hoverTarget()?.germId;
      const beforeRef = hoverRef();
      const beforeChargeOrder = hoverChargeOrder()?.at;
      hovered = at;
      const nowChargeOrder = hoverChargeOrder()?.at;
      if (
        nowChargeOrder?.x !== beforeChargeOrder?.x ||
        nowChargeOrder?.y !== beforeChargeOrder?.y ||
        hoverTarget()?.germId !== before ||
        !sameRef(hoverRef(), beforeRef)
      ) {
        onChange(c);
      }
    },
    marks: () =>
      playing() && last
        ? telegraph(last.before, last.orders, last.chargeOrder)
        : telegraph(state, ui.orders, ui.chargeOrder),
    problems: () => problems,
    select: (id) => set({ ...ui, selected: id, charge: null }),
    pickNumber(n) {
      const id = swarmByNumber(
        state.swarms.map((s) => s.id),
        n,
      );
      if (id) set({ ...ui, selected: id, charge: null });
    },
    tap(at) {
      if (!playing()) inspected = at ? entityAt(state, at) : null;
      set(tapTile(state, ui, at, options.walls));
    },
    usefulTiles: () => (playing() || over() ? [] : usefulTiles(state, ui)),
    clearOrder: (id) => set({ ...ui, orders: clearOrder(ui.orders, id) }),
    endTurn() {
      if (!c.canEndTurn()) return;
      const found = turnProblems(state, ui.orders, ui.chargeOrder);
      if (found.length > 0) {
        problems = found;
        onChange(c);
        return;
      }
      const r = resolveTurn(state, ui.orders, ui.chargeOrder);
      playedOut = false;
      commit(
        {
          before: state,
          orders: ui.orders,
          chargeOrder: ui.chargeOrder,
          events: r.events,
          after: r.state,
        },
        turnAnnouncement(state, r.events),
      );
    },
    canSkipAhead: () => !playing() && canSkipAhead(state),
    skipAhead(stop) {
      if (c.canSkipAhead()) skip(stop, false);
    },
    canPlayOut: () => !playing() && waitingOnSwallowedOnly(state),
    playOut(stop) {
      if (c.canPlayOut()) skip(stop, true);
    },
    announcement: () => (playing() ? "" : said),
    reset() {
      said = "";
      playedOut = false;
      state = load();
      events = [];
      ui = NONE;
      problems = [];
      inspected = null;
      last = null;
      pb = null;
      onChange(c);
    },
  };
  return c;
}

const xy = (c: Coord) => `${c.x},${c.y}`;
