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
  engulfsByGerm,
  engulfTargets,
  isBigGerm,
  moveOptions,
  swarmMoveRange,
  wallOffPreview,
  withOrder,
  type EngulfTarget,
  type WallOffPreview,
} from "../sim/battle/orders";
import { battleStatus, gradeOutcome } from "../sim/battle/outcome";
import {
  placedSwarms,
  placementProblems,
  placeSwarms,
} from "../sim/battle/placement";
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
import { shapeNoun, germName, germSub } from "../sim/germNames";
import {
  DIGEST_AHEAD_LINE,
  entityAt,
  infoFor,
  biteOddsText,
  bitLine,
  fightHeatLine,
  pairedLine,
  playedOutLine,
  pairOddsLine,
  waitingForPairText,
  placementStatuses,
  sameRef,
  swarmStatuses,
  type InfoCard,
  type InfoRef,
  type SwarmStatus,
} from "./info";
import { createPlayback, type Playback, type Speed } from "../render/playback";
import { emptyPlacement, placementIds, tapPlacement } from "./placementModel";
import type {
  BattleOutcome,
  BattleState,
  ChargeKind,
  Coord,
  GermId,
  Order,
  Placement,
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

export function describeChargeOrder(o: ChargeOrder): string {
  return o.target === "germ"
    ? `${o.charge} -> ${o.germId}`
    : `${o.charge} -> ${o.swarmId} load`;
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
      `Clears ${germName(pv.kills.kind)} from ${chargeOrder.swarmId}'s load, no dice. Load ${after}/${PARAMS.loadCap}. ` +
      `${moveRangeLine(
        swarmMoveRange(
          battle,
          battle.swarms.find((s) => s.id === chargeOrder.swarmId)!,
        ),
        pv.moveRangeAfter,
      )} ${left}`;
  }
  return {
    title:
      chargeOrder.target === "germ"
        ? `${CHARGE_LABEL[pv.charge]} charge on ${germName(pv.kills.kind)} ${chargeOrder.germId}`
        : `${CHARGE_LABEL[pv.charge]} charge on ${chargeOrder.swarmId}'s load`,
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

/**
 * How many swarms the valid `orders` send onto each big germ (#93), for its tag on the board
 * (pairMarkText). Big germs nobody is ordered onto, and small germs, are left out.
 */
export function pairProgress(
  battle: BattleState,
  orders: readonly Order[],
): Map<GermId, number> {
  return new Map(
    engulfsByGerm(battle, orders).flatMap(({ germ, swarmIds }) =>
      isBigGerm(battle, germ) ? [[germ.id, swarmIds.length] as const] : [],
    ),
  );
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
 *   order holds, so there is no hold order to queue; wall off has its own button and the W key);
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

export function clearOrder(
  orders: readonly Order[],
  swarmId: SwarmId,
): Order[] {
  return orders.filter((o) => o.swarmId !== swarmId);
}

/** Next swarm in id order (previous for dir -1); wraps, and starts from the ends when none. */
export function cycleSelection(
  swarmIds: readonly SwarmId[],
  selected: SwarmId | null,
  dir: 1 | -1 = 1,
): SwarmId | null {
  const ids = [...swarmIds].sort();
  if (ids.length === 0) return null;
  const i = selected ? ids.indexOf(selected) : -1;
  if (i < 0) return dir === 1 ? ids[0]! : ids[ids.length - 1]!;
  return ids[(i + dir + ids.length) % ids.length]!;
}

export function describeOrder(o: Order): string {
  switch (o.type) {
    case "move":
      return `${o.swarmId} -> ${xy(o.to)}`;
    case "hold":
      return `${o.swarmId} hold`;
    case "wallOff":
      return `${o.swarmId} wall off`;
    case "engulf":
      return o.from
        ? `${o.swarmId} -> ${xy(o.from)}, engulf ${o.germId}`
        : `${o.swarmId} engulf ${o.germId}`;
  }
}

export interface PendingEntry {
  readonly swarmId: SwarmId;
  readonly text: string;
  readonly hasOrder: boolean;
  readonly selected: boolean;
}

/** One engulf's odds, ready for the HUD. */
export interface OddsEntry {
  readonly swarmId: SwarmId;
  /** Generic label, e.g. "bacteria p2". */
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
    text = `Loads ${lead} (can't kill it). Residual kill chance ${pct(pv.killChance)}.${loadRange}`;
  } else {
    text = `Loads ${lead} unless the residual kill succeeds. Residual kill chance ${pct(pv.killChance)}.${loadRange}`;
  }
  if (pv.reason === null && pv.fight === "pair") {
    const others = pv.pair.filter((id) => id !== swarmId);
    text = `${pairOddsLine(others)} ${text}`;
    if (pv.fightHeat > 0) text += ` ${fightHeatLine(pv.fightHeat)}`;
  }
  if (pv.reason === null && pv.busyTurns > 0) text += ` ${DIGEST_AHEAD_LINE}`;
  return {
    swarmId,
    title: `${germName(p.kind)} ${p.id}`,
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

/** "place": the swarms go on vessels before turn 1 (#89); "plan": orders; "playback": a turn plays. */
export type ControllerMode = "place" | "plan" | "playback";

export interface ChargeChip {
  readonly charge: ChargeKind;
  readonly label: string;
  readonly count: number;
  readonly selected: boolean;
}

export interface Controller {
  /** The sim state (already the post-turn state during playback). */
  state(): BattleState;
  /**
   * What the board should show: the pre-turn state while a turn plays, the placement so far while
   * the swarms are placed (nothing revealed until Play), else state().
   */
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
  /** Events from the most recent resolve, as far as playback has revealed them; empty after a reset. */
  lastEvents(): readonly SimEvent[];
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
  /** Swarms the pending orders send onto each big germ (pairProgress). */
  pairs(): ReadonlyMap<GermId, number>;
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
  /** Order list plus the selected swarm if it has no order yet. */
  pending(): PendingEntry[];
  /** Why the last Play Turn was refused; cleared by any order change. */
  problems(): readonly string[];
  select(id: SwarmId | null): void;
  /** Tab: select the next (or previous) swarm. */
  cycle(dir?: 1 | -1): void;
  tap(at: Coord | null): void;
  clearOrder(id: SwarmId): void;
  /** Resolves with the pending orders, swaps in the new state and plays the turn. */
  endTurn(): void;
  /** No turn ahead has anything to decide (#101; sim canSkipAhead), and no turn is playing. */
  canSkipAhead(): boolean;
  /**
   * Plays the waiting turns at once (sim skipAhead), every swarm holding; queued orders are
   * dropped. Stops early after a turn whose state `stop` picks. The log shows every skipped
   * turn's events; playback and Replay show the last turn.
   */
  skipAhead(stop?: (next: BattleState) => boolean): void;
  /** The fight waits only on a swallowed germ (#103; sim waitingOnSwallowedOnly), no turn playing. */
  canPlayOut(): boolean;
  /**
   * Plays out a swallowed-germ wait without asking (#103): skipAhead, and the log opens with
   * playedOutLine for the turns played.
   */
  playOut(stop?: (next: BattleState) => boolean): void;
  /** "What happened": the played-out line (after playOut), then lastEvents as log lines. */
  log(): string[];
  /** Reloads the scenario with the same seed. */
  reset(): void;
  /** The vessels to highlight while the swarms are placed; empty otherwise. */
  vessels(): readonly Coord[];
  /** Where each swarm is placed so far, in swarm order (null = not yet). */
  placement(): Placement;
  /** The last placement change, for screen readers ("s1 placed on ..."); "" before any. */
  announcement(): string;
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
  options: { reducedMotion?: boolean; walls?: boolean } = {},
): Controller {
  let state = load();
  let events: readonly SimEvent[] = [];
  let ui: OrderUi = NONE;
  let problems: readonly string[] = [];
  let hovered: Coord | null = null;
  let inspected: InfoRef | null = null;
  let last: PlayedTurn | null = null;
  let pb: Playback | null = null;
  let speed: Speed = 1;
  let reduced = options.reducedMotion ?? false;
  let placement: Placement = emptyPlacement();
  let said = "";
  // The turns the last playOut played (#103), for the log's opening line; null otherwise.
  let playedOut: { from: number; to: number } | null = null;
  // The board during placement: the battle with the swarms placed so far, rebuilt on each change.
  let preview: BattleState | null = null;
  const placing = () => state.placing === true;
  const shown = (): BattleState => {
    if (!placing()) return state;
    preview ??= { ...state, swarms: placedSwarms(placement) };
    return preview;
  };
  const playing = () => pb !== null && !pb.done;
  const hoverTarget = () =>
    hovered ? targetAt(state, ui, hovered) : undefined;
  const hoverChargeOrder = () =>
    hovered ? chargeOrderTargetAt(state, ui, hovered) : undefined;
  const hoverRef = () => (hovered ? entityAt(shown(), hovered) : null);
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
   * Swaps in a played turn's state, clears the plan and plays it; `all` is what the log shows,
   * opening with playedOutLine for `out` (#103).
   */
  const commit = (
    turn: PlayedTurn,
    all: readonly SimEvent[],
    out: { from: number; to: number } | null = null,
  ) => {
    last = turn;
    state = turn.after;
    events = all;
    playedOut = out;
    ui = NONE;
    problems = [];
    hovered = null;
    inspected = null;
    play(turn, reduced);
  };
  /** Skip ahead (sim skipAhead); with `playingOut` the log opens with playedOutLine (#103). */
  const skip = (
    stop: ((next: BattleState) => boolean) | undefined,
    playingOut: boolean,
  ) => {
    const from = state.turn;
    const r = skipAhead(state, stop);
    commit(
      {
        before: r.last.before,
        orders: [],
        chargeOrder: null,
        events: r.last.events,
        after: r.state,
      },
      r.events,
      playingOut ? { from, to: r.state.turn - 1 } : null,
    );
  };
  const c: Controller = {
    state: () => state,
    displayState: () => (pb && !pb.done ? pb.displayState() : shown()),
    mode: () => (playing() ? "playback" : placing() ? "place" : "plan"),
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
    lastEvents: () => (pb && !pb.done ? pb.revealed() : events),
    canEndTurn: () =>
      !playing() &&
      !over() &&
      (!placing() || placementProblems(state, placement).length === 0),
    over,
    outcome: () => (over() ? gradeOutcome(state) : null),
    wallCard() {
      const id = ui.selected;
      const pv = id ? wallOffPreview(state, id) : null;
      if (!id || !pv || over()) return null;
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
    pairs: () => pairProgress(state, ui.orders),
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
      (placing() ? [] : availableCharges(state)).map((charge) => ({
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
    statuses: () =>
      placing()
        ? placementStatuses(
            placementIds(),
            (id) => shown().swarms.some((s) => s.id === id),
            ui.selected,
          )
        : swarmStatuses(state, ui.orders, ui.selected),
    info() {
      if (playing()) return null;
      const ref =
        hoverRef() ??
        inspected ??
        (ui.selected ? { kind: "swarm" as const, id: ui.selected } : null);
      return ref ? infoFor(shown(), c.marks(), ref, ui.orders) : null;
    },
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
        : telegraph(shown(), ui.orders, ui.chargeOrder),
    pending() {
      const list = ui.orders.map((o) => ({
        swarmId: o.swarmId,
        text: describeOrder(o),
        hasOrder: true,
        selected: o.swarmId === ui.selected,
      }));
      if (ui.selected && !ui.orders.some((o) => o.swarmId === ui.selected)) {
        list.push({
          swarmId: ui.selected,
          text: `${ui.selected} (no order)`,
          hasOrder: false,
          selected: true,
        });
      }
      return list;
    },
    problems: () => problems,
    select: (id) => set({ ...ui, selected: id, charge: null }),
    cycle: (dir = 1) =>
      set({
        ...ui,
        selected: cycleSelection(
          placing() ? placementIds() : state.swarms.map((s) => s.id),
          ui.selected,
          dir,
        ),
        charge: null,
      }),
    tap(at) {
      if (placing()) {
        if (over()) return;
        const r = tapPlacement(state, { placement, selected: ui.selected }, at);
        placement = r.ui.placement;
        preview = null;
        if (r.said) said = r.said;
        inspected = at ? entityAt(shown(), at) : null;
        set({ ...ui, selected: r.ui.selected });
        return;
      }
      if (!playing()) inspected = at ? entityAt(state, at) : null;
      set(tapTile(state, ui, at, options.walls));
    },
    clearOrder: (id) => set({ ...ui, orders: clearOrder(ui.orders, id) }),
    endTurn() {
      if (placing()) {
        if (playing() || over()) return;
        const found = placementProblems(state, placement);
        if (found.length > 0) {
          problems = found;
          onChange(c);
          return;
        }
        const r = placeSwarms(state, placement);
        state = r.state;
        events = r.events;
        // A germ found beside a vessel is the one thing Play changes on the board: say so.
        if (r.events.length > 0) said = r.events.map(describeEvent).join(". ");
        placement = emptyPlacement();
        preview = null;
        ui = NONE;
        problems = [];
        inspected = null;
        onChange(c);
        return;
      }
      if (!c.canEndTurn()) return;
      const found = turnProblems(state, ui.orders, ui.chargeOrder);
      if (found.length > 0) {
        problems = found;
        onChange(c);
        return;
      }
      const r = resolveTurn(state, ui.orders, ui.chargeOrder);
      commit(
        {
          before: state,
          orders: ui.orders,
          chargeOrder: ui.chargeOrder,
          events: r.events,
          after: r.state,
        },
        r.events,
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
    log: () => [
      ...(playedOut ? [playedOutLine(playedOut.from, playedOut.to)] : []),
      ...logLines(c.lastEvents()),
    ],
    reset() {
      playedOut = null;
      state = load();
      placement = emptyPlacement();
      preview = null;
      said = "";
      events = [];
      ui = NONE;
      problems = [];
      inspected = null;
      last = null;
      pb = null;
      onChange(c);
    },
    vessels: () => (placing() ? (state.settings.vessels ?? []) : []),
    placement: () => placement,
    announcement: () => said,
  };
  return c;
}

const xy = (c: Coord) => `${c.x},${c.y}`;

/** Log lines for a turn's events; per-tile inflammation changes are shown on the board instead. */
export function logLines(events: readonly SimEvent[]): string[] {
  return events
    .filter((e) => e.type !== "InflammationChanged")
    .map(describeEvent);
}

export function describeEvent(e: SimEvent): string {
  switch (e.type) {
    case "Grew":
      return `${e.germId} grew to ${e.size}`;
    case "Spread":
      return `${e.germId} spread to ${xy(e.to)} (${e.newGermId})`;
    case "Spored":
      return `${e.germId} spored to ${xy(e.to)} (${e.newGermId})`;
    case "Blocked":
      return `${e.germId} ${e.intent} blocked at ${xy(e.at)} by ${e.swarmId}`;
    case "TissueDamaged":
      return `tissue -${e.amount} (${e.tissueHealth})`;
    case "SwarmMoved":
      return `${e.swarmId} moved to ${xy(e.path[e.path.length - 1]!)}`;
    case "Engulfed":
      return `${e.swarmId} engulfed ${e.germId} (${e.wall})`;
    case "Bitten":
      return bitLine(e.swarmId, e.germId, e.size);
    case "Paired":
      return pairedLine(e.germId, e.swarmIds);
    case "Killed":
      return e.cause === "charge"
        ? `${e.germId} killed by a charge at ${xy(e.at)}`
        : `${e.germId} killed at ${xy(e.at)}`;
    case "ChargeUsed":
      return e.target === "germ"
        ? `${e.charge} charge used on ${e.germId}`
        : `${e.charge} charge used on ${e.swarmId}'s load`;
    case "Revealed":
      return `${e.swarmId} revealed a hidden ${germName(e.kind)} ${e.germId} (size ${e.size}) at ${xy(e.at)}`;
    case "ResidualKill":
      return `${e.swarmId} residual kill: ${e.success ? "succeeded" : "failed"} (${pct(e.chance)})`;
    case "Arrived":
      return `${germName(e.kind)} ${e.germId} (size ${e.size}) arrived at ${xy(e.at)}${e.bonus ? ` (+${e.bonus} from missed doses)` : ""}`;
    case "ArrivalBlocked":
      return `${germName(e.kind)} arrival at ${xy(e.at)} ${e.fate === "died" ? "died on" : "delayed by"} ${e.swarmId ?? "something in the way"}`;
    case "Walled":
      return `${e.swarmId} walled off a granuloma at ${xy(e.at)}`;
    case "Loaded":
      return `${e.swarmId} loaded (${e.load.length}/${PARAMS.loadCap})`;
    default:
      return "Something happened";
  }
}
