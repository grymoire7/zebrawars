import { distance, sameCoord, tileId } from "../board";
import { PARAMS } from "../params";
import { wallOf } from "../germs";
import type {
  Arrival,
  BattleState,
  Coord,
  BattleStatus,
  Order,
  Germ,
  SimEvent,
  ChargeOrder,
  SwarmId,
} from "../types";
import {
  applyInflammation,
  fightsIn,
  inflammationChanges,
  tissueDamageFor,
  type TickOptions,
  type TileHeat,
} from "./inflammation";
import { generateIntents, landingBlockers } from "./intents";
import {
  applyCarriedKills,
  applyEngulfs,
  applyMoves,
  applyWallOffs,
  type KillRolls,
  orderProblems,
  settleBusyTurns,
  validateOrders,
} from "./orders";
import { doorTiles } from "./germStarts";
import {
  ageLoads,
  bodyWallsOff,
  runBreakouts,
  spendBreakoutMarks,
} from "./carried";
import { aliveInside, battleStatus } from "./outcome";
import {
  applyChargeOrder,
  chargeOrderProblem,
  withoutClearedLoad,
} from "./chargeOrder";

export interface TurnResult {
  readonly state: BattleState;
  readonly events: SimEvent[];
  /** battleStatus of the new state: once over, grade it with gradeOutcome. */
  readonly status: BattleStatus;
}

type ResolveStep = (battle: BattleState) => {
  state: BattleState;
  events: SimEvent[];
};

/** How a turn is played out: resolveTurn reveals and rolls; previews and foreseen turns do not. */
interface PlayOptions extends TickOptions {
  /** Moves reveal the hidden germs they come next to. */
  readonly reveal?: boolean;
  /** How swallowed sealed germs, new or carried, meet their kill rolls (default "roll"). */
  readonly killRolls?: KillRolls;
}

/**
 * Moves (engulf `from` moves included, revealing hidden germs unless `reveal` is false), the
 * charge, engulfs, wall-offs, then carried-load kill rolls (see KillRolls for the ways a swallowed
 * sealed germ can meet them), then busy turns are settled. Invalid orders are skipped.
 */
export function applyOrders(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder | null = null,
  { reveal = true, killRolls = "roll" }: PlayOptions = {},
): { state: BattleState; events: SimEvent[] } {
  const moved = applyMoves(battle, orders, reveal);
  const charged = applyChargeOrder(battle, moved.state, orders, chargeOrder);
  const engulfed = applyEngulfs(battle, charged.state, orders, killRolls);
  const walled = applyWallOffs(battle, engulfed.state, orders);
  const carried = applyCarriedKills(
    withoutClearedLoad(battle, chargeOrder),
    walled.state,
    killRolls,
  );
  const aged = ageLoads(battle, carried.state);
  const body = bodyWallsOff(aged);
  const broke = runBreakouts(body.state);
  const events = [
    ...moved.events,
    ...charged.events,
    ...engulfed.events,
    ...walled.events,
    ...carried.events,
    ...body.events,
    ...broke.events,
  ];
  const state = spendBreakoutMarks(broke.state);
  return { state: settleBusyTurns(state, events), events };
}

/**
 * Surviving germs run their telegraphed intents in telegraph (germ id) order.
 * - An intent whose germ is gone (engulfed or charged) is cancelled; both also drop it.
 * - A stall does nothing and emits nothing.
 * - A spread or spore onto a swarm emits Blocked; the parent pays no cost.
 * - A target holding a germ or granuloma does nothing and emits nothing. The first intent
 *   in order wins a shared tile; generateIntents never produces one, so this is a safety net.
 */
const runIntents: ResolveStep = (battle) => {
  const { board } = battle;
  const events: SimEvent[] = [];
  const germs: Germ[] = [...battle.germs];
  const occupied = landingBlockers(battle);
  let nextId = battle.nextId;

  for (const intent of battle.intents) {
    const index = germs.findIndex((p) => p.id === intent.germId);
    if (index < 0) continue;
    const p = germs[index];

    if (intent.type === "stall") continue;
    if (intent.type === "grow") {
      const size = Math.min(PARAMS.maxGermSize, p.size + intent.amount);
      if (size === p.size) continue;
      germs[index] = { ...p, size };
      events.push({ type: "Grew", germId: p.id, size });
      continue;
    }

    const swarm = battle.swarms.find((s) => sameCoord(s.at, intent.to));
    if (swarm) {
      events.push({
        type: "Blocked",
        germId: p.id,
        intent: intent.type,
        at: intent.to,
        swarmId: swarm.id,
      });
      continue;
    }
    const target = tileId(board, intent.to);
    if (occupied.has(target)) continue;
    occupied.add(target);

    const newGermId = `p${nextId++}`;
    const parentSize = Math.max(1, p.size - intent.cost);
    const size = Math.min(PARAMS.maxGermSize, intent.size);
    germs[index] = { ...p, size: parentSize };
    germs.push({
      id: newGermId,
      kind: p.kind,
      size,
      at: intent.to,
      hidden: false,
    });
    events.push({
      type: intent.type === "spread" ? "Spread" : "Spored",
      germId: p.id,
      newGermId,
      from: p.at,
      to: intent.to,
      size,
      parentSize,
    });
  }
  const landed = runArrivals(battle, germs, nextId, events);
  return {
    state: {
      ...battle,
      germs: landed.germs,
      arrivals: landed.arrivals,
      intents: [],
      nextId: landed.nextId,
    },
    events,
  };
};

/**
 * The nearest of the battle's doors (doorTiles, ties in list order) with nobody on it and no
 * arrival already headed there on `turn`; `from` itself if every door is taken.
 */
function freeDoor(
  battle: BattleState,
  germs: readonly Germ[],
  pending: readonly Arrival[],
  from: Coord,
  turn: number,
): Coord {
  const taken = (c: Coord) =>
    battle.swarms.some((s) => sameCoord(s.at, c)) ||
    germs.some((p) => sameCoord(p.at, c)) ||
    battle.granulomas.some((g) => sameCoord(g.at, c)) ||
    pending.some((a) => a.turn === turn && sameCoord(a.door, c));
  const free = doorTiles(battle.settings).filter((d) => !taken(d));
  return (
    [...free].sort((a, b) => distance(from, a) - distance(from, b))[0] ?? from
  );
}

/**
 * Lands the arrivals due this turn, after the germs' intents (a spread never targets a due
 * door). A swarm on the door blocks the group: leaky dies, sealed (or any group whose door holds a
 * germ or granuloma) tries again next turn at the nearest free door.
 */
function runArrivals(
  battle: BattleState,
  germs: Germ[],
  nextId: number,
  events: SimEvent[],
): { germs: Germ[]; arrivals: Arrival[]; nextId: number } {
  const arrivals: Arrival[] = [];
  const due = battle.arrivals.filter((a) => a.turn <= battle.turn);
  const later = battle.arrivals.filter((a) => a.turn > battle.turn);
  const retries: Arrival[] = [];
  for (const a of due) {
    const swarm = battle.swarms.find((s) => sameCoord(s.at, a.door));
    const busy =
      germs.some((p) => sameCoord(p.at, a.door)) ||
      battle.granulomas.some((g) => sameCoord(g.at, a.door));
    if (!swarm && !busy) {
      const id = `p${nextId++}`;
      germs.push({
        id,
        kind: a.kind,
        size: a.size,
        at: a.door,
        hidden: false,
      });
      events.push({
        type: "Arrived",
        germId: id,
        kind: a.kind,
        size: a.size,
        ...(a.bonus ? { bonus: a.bonus } : {}),
        at: a.door,
      });
      continue;
    }
    const dies = swarm !== undefined && wallOf(a) === "leaky";
    events.push({
      type: "ArrivalBlocked",
      kind: a.kind,
      size: a.size,
      at: a.door,
      swarmId: swarm?.id ?? null,
      fate: dies ? "died" : "delayed",
    });
    if (!dies) {
      const turn = battle.turn + 1;
      retries.push({
        ...a,
        turn,
        door: freeDoor(battle, germs, [...later, ...retries], a.door, turn),
      });
    }
  }
  arrivals.push(...later, ...retries);
  arrivals.sort((x, y) => x.turn - y.turn);
  return { germs, arrivals, nextId };
}

/** Player orders, germ intents, then the inflammation and damage tick. */
function runSteps(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder | null,
  options: PlayOptions = {},
): { state: BattleState; events: SimEvent[] } {
  const events: SimEvent[] = [];
  let state = battle;
  const steps: ResolveStep[] = [
    (s) => applyOrders(s, orders, chargeOrder, options),
    runIntents,
    (s) => applyInflammation(s, battle, fightsIn(events), options),
  ];
  for (const step of steps) {
    const r = step(state);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

/** Why turn 1 cannot start while the battle is in its placement stage. */
export const PLACE_FIRST = "place the swarms first";

/**
 * Every reason resolveTurn would reject these orders and charge order for; empty means accepted.
 * A battle still in its placement stage takes no turn (PLACE_FIRST).
 */
export function turnProblems(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder | null = null,
): string[] {
  if (battle.placing) return [PLACE_FIRST];
  const problems = orderProblems(battle, orders);
  const s = chargeOrder && chargeOrderProblem(battle, orders, chargeOrder);
  return s ? [...problems, s] : problems;
}

/** Throws, listing every reason, unless the battle is still on and the turn is legal. */
function assertPlayable(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder | null,
): void {
  if (battleStatus(battle).over) throw new Error("the battle is over");
  const problems = turnProblems(battle, orders, chargeOrder);
  if (problems.length > 0) {
    throw new Error(`invalid orders: ${problems.join("; ")}`);
  }
}

/**
 * One turn, in the plan's order: player orders (moves, the charge, engulfs, wall-offs,
 * carried-load kill rolls; holds do nothing), germ intents, inflammation and damage, then
 * turn + 1 and the next telegraph (none once the battle is over). Throws, before changing
 * anything, if the battle is already over or any order or the charge order is invalid; the error
 * lists every reason.
 */
export function resolveTurn(
  battle: BattleState,
  orders: readonly Order[] = [],
  chargeOrder: ChargeOrder | null = null,
): TurnResult {
  return playTurn(battle, orders, chargeOrder);
}

function playTurn(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder | null,
  options: PlayOptions = {},
): TurnResult {
  assertPlayable(battle, orders, chargeOrder);
  const r = runSteps(battle, orders, chargeOrder, options);
  const next = { ...r.state, turn: r.state.turn + 1 };
  const status = battleStatus(next);
  const state = status.over ? next : generateIntents(next);
  return { state, events: r.events, status };
}

/**
 * The state after one turn as the player can foresee it, for planners weighing orders: resolveTurn
 * without anything the player cannot know. Hidden germs are left out (so none is found, stops a
 * move or blocks an arrival), a swallowed sealed germ is always kept (no kill roll, new or
 * carried), and the next telegraph is not rolled (the state has no intents). Throws as resolveTurn
 * does.
 */
export function foreseeTurn(
  battle: BattleState,
  orders: readonly Order[] = [],
  chargeOrder: ChargeOrder | null = null,
): BattleState {
  assertPlayable(battle, orders, chargeOrder);
  const seen = { ...battle, germs: battle.germs.filter((p) => !p.hidden) };
  const r = runSteps(seen, orders, chargeOrder, { killRolls: "keep" });
  return { ...r.state, turn: r.state.turn + 1 };
}

export interface InflammationPreview {
  /** Tiles that will heat up this turn, row-major. */
  readonly rising: readonly TileHeat[];
  /** Tiles that will cool down, row-major. */
  readonly falling: readonly TileHeat[];
  /** Tissue health the tick will cost. */
  readonly tissueDamage: number;
  /**
   * Swarms that will start next turn on a tile at the slow threshold (they lose
   * `inflammationMovePenalty` moves unless already at the minimum range).
   */
  readonly slowed: readonly SwarmId[];
  /** Tiles in `rising` that heat up only if a swallowed sealed germ survives its kill roll. */
  readonly maybeRising: readonly Coord[];
  /** Swarms in `slowed` that are slowed only if a swallowed sealed germ survives its kill roll. */
  readonly maybeSlowed: readonly SwarmId[];
  /** Tissue the tick will cost if every kill roll kills: at most `tissueDamage`. */
  readonly leastTissueDamage: number;
}

/** One preview pass: the inflammation tick after `orders`, its tissue cost and slowed swarms. */
function previewTick(
  battle: BattleState,
  orders: readonly Order[],
  chargeOrder: ChargeOrder | null,
  killRolls: KillRolls,
): { changes: TileHeat[]; tissueDamage: number; slowed: SwarmId[] } {
  const moved = applyOrders(battle, orders, chargeOrder, {
    reveal: false,
    killRolls,
  });
  const before = runIntents(moved.state).state;
  const changes = inflammationChanges(before, battle, fightsIn(moved.events));
  const tiles = [...before.board.tiles];
  for (const c of changes) {
    tiles[tileId(before.board, c.at)] = { inflammation: c.after };
  }
  const slowThreshold = PARAMS.inflammation.slowThreshold;
  return {
    changes,
    tissueDamage: Math.min(battle.tissueHealth, tissueDamageFor(tiles)),
    slowed: before.swarms
      .filter(
        (s) => tiles[tileId(before.board, s.at)].inflammation >= slowThreshold,
      )
      .map((s) => s.id),
  };
}

/**
 * Where inflammation will rise or fall if the turn ends with `orders` and `chargeOrder` (invalid ones
 * ignored), and what it costs. Uses the same steps as resolveTurn, except that nothing the player
 * cannot know shows: hidden germs are not revealed, and no kill roll is made (#82). The main fields
 * are the worst case, every swallowed sealed germ (new or carried) kept, so its swarm's tile gets
 * loadRise. The maybe fields set apart what a kill could take away, from a second pass where every
 * germ a roll could kill dies. Both are the same whatever the roll will be.
 */
export function inflammationPreview(
  battle: BattleState,
  orders: readonly Order[] = [],
  chargeOrder: ChargeOrder | null = null,
): InflammationPreview {
  const valid = validateOrders(battle, orders).flatMap((c) =>
    c.reason === null ? [c.order] : [],
  );
  const worst = previewTick(battle, valid, chargeOrder, "keep");
  const best = previewTick(battle, valid, chargeOrder, "kill");
  const rising = worst.changes.filter((c) => c.after > c.before);
  const surelyRising = best.changes.filter((c) => c.after > c.before);
  return {
    rising,
    falling: worst.changes.filter((c) => c.after < c.before),
    tissueDamage: worst.tissueDamage,
    slowed: worst.slowed,
    maybeRising: rising
      .filter((c) => !surelyRising.some((b) => sameCoord(b.at, c.at)))
      .map((c) => c.at),
    maybeSlowed: worst.slowed.filter((id) => !best.slowed.includes(id)),
    leastTissueDamage: best.tissueDamage,
  };
}

/**
 * A turn with nothing to decide (#101) can be skipped: the battle is on and past placement, no
 * visible germ is on the board, no arrival is due this turn (so no incoming mark shows), and the
 * fight is still waiting on something: an arrival due later or a swallowed germ inside a swarm.
 */
export function canSkipAhead(battle: BattleState): boolean {
  if (battle.placing || battleStatus(battle).over) return false;
  if (battle.germs.some((p) => !p.hidden)) return false;
  if (battle.arrivals.some((a) => a.turn <= battle.turn)) return false;
  return battle.arrivals.length > 0 || aliveInside(battle) > 0;
}

/**
 * The fight waits only on a swallowed germ (#103): canSkipAhead holds, no arrival is still due
 * and a swarm carries a load. The wait then plays out without asking.
 */
export function waitingOnSwallowedOnly(battle: BattleState): boolean {
  return (
    canSkipAhead(battle) &&
    battle.arrivals.length === 0 &&
    aliveInside(battle) > 0
  );
}

export interface SkipResult extends TurnResult {
  /** Turns played. */
  readonly turns: number;
  /** The last turn played, as resolveTurn returned it: its start state and its events alone. */
  readonly last: { readonly before: BattleState; readonly events: SimEvent[] };
}

/**
 * One skipped turn (#101): resolveTurn with no orders, except that swarms raise no heat
 * (TickOptions.swarmHeat). A session log's skippedAhead turns replay through this.
 */
export function resolveSkippedTurn(battle: BattleState): TurnResult {
  return playTurn(battle, [], null, { swarmHeat: false });
}

/**
 * Plays held turns (resolveSkippedTurn) while canSkipAhead holds (#101). Stops early after a turn that leaves a state
 * `stop` picks (a turn the caller must see, such as a probe turn). Throws if canSkipAhead does not
 * hold at the start.
 */
export function skipAhead(
  battle: BattleState,
  stop: (next: BattleState) => boolean = () => false,
): SkipResult {
  if (!canSkipAhead(battle)) throw new Error("nothing to skip");
  const events: SimEvent[] = [];
  let state = battle;
  let r: TurnResult;
  let before: BattleState;
  let turns = 0;
  do {
    before = state;
    r = resolveSkippedTurn(state);
    state = r.state;
    events.push(...r.events);
    turns++;
  } while (canSkipAhead(state) && !stop(state));
  return {
    state,
    events,
    status: r.status,
    turns,
    last: { before, events: r.events },
  };
}
