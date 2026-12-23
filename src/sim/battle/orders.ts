import { germName } from "../germNames";
import { swarmName } from "../names";
import {
  compareCoords,
  inBounds,
  isAdjacent,
  reachableTiles,
  sameCoord,
  shortestPath,
  swarmBlockers,
  tileId,
  type Reach,
} from "../board";
import { PARAMS } from "../params";
import { wallOf, type GermKindId, type Wall } from "../germs";
import { rngNext } from "../rng";
import { fightHeatFor, inflammationAt } from "./inflammation";
import { sealedContents } from "./carried";
import type {
  BattleState,
  BusyReason,
  Contained,
  Coord,
  Granuloma,
  Intent,
  Order,
  Germ,
  GermId,
  SimEvent,
  Swarm,
  SwarmId,
} from "../types";

type EngulfOrder = Extract<Order, { type: "engulf" }>;

export interface OrderCheck {
  readonly order: Order;
  /** null = valid. */
  readonly reason: string | null;
  /** For a valid move, or a valid engulf with a `from` move: start to destination. Otherwise null. */
  readonly path: readonly Coord[] | null;
}

/**
 * Steps a swarm may move this turn in `battle`: 0 while busy, otherwise its settings' moveRange
 * less `loadedMovePenalty` per contained germ, less `inflammationMovePenalty` if it stands on a
 * tile at the slow threshold, never below `minLoadedMoveRange`.
 */
export function moveRange(
  battle: Pick<BattleState, "settings">,
  swarm: Pick<Swarm, "busyTurns" | "load">,
  inflammation = 0,
): number {
  if (swarm.busyTurns > 0) return 0;
  const I = PARAMS.inflammation;
  const range =
    battle.settings.moveRange -
    swarm.load.length * PARAMS.loadedMovePenalty -
    (inflammation >= I.slowThreshold ? I.inflammationMovePenalty : 0);
  return Math.max(PARAMS.minLoadedMoveRange, range);
}

/** moveRange for a swarm where it stands now. */
export function swarmMoveRange(battle: BattleState, swarm: Swarm): number {
  return moveRange(battle, swarm, inflammationAt(battle, swarm.at));
}

const key = (c: Coord) => `${c.x},${c.y}`;

function moveProblem(
  battle: BattleState,
  swarm: Swarm,
  to: Coord,
  claimed: ReadonlyMap<string, SwarmId>,
): { reason: string | null; path: Coord[] | null } {
  const fail = (reason: string) => ({ reason, path: null });
  const { board } = battle;
  if (swarm.busyTurns > 0) return fail(`${swarmName(swarm.id)} is busy`);
  if (!inBounds(board, to)) return fail(`${key(to)} is off the board`);
  if (sameCoord(swarm.at, to))
    return fail(`${swarmName(swarm.id)} is already there`);
  const blockers = swarmBlockers(battle, swarm.id);
  const target = tileId(board, to);
  if (blockers.blocked.has(target)) return fail(`${key(to)} is blocked`);
  const other = battle.swarms.find((s) => sameCoord(s.at, to));
  if (other) return fail(`${swarmName(other.id)} stands on ${key(to)}`);
  const claimer = claimed.get(key(to));
  if (claimer)
    return fail(`${swarmName(claimer)} is already moving to ${key(to)}`);
  // Search only as far as the swarm can go (planners check many moves); a breadth-first search
  // finds the same path either way. The whole-board search only words a rejection.
  const range = swarmMoveRange(battle, swarm);
  const path = shortestPath(board, swarm.at, to, blockers, range);
  if (path) return { reason: null, path };
  const far = shortestPath(board, swarm.at, to, blockers);
  if (!far) return fail(`no path to ${key(to)}`);
  return fail(`${key(to)} is ${far.length - 1} steps away, max ${range}`);
}

/**
 * Whether a lone engulf on the germ may leave it in the swarm's load, so the swarm needs a free
 * load slot: a sealed germ may, but a leaky one dies and a big one is only bitten. A pair on a big
 * sealed germ needs one in its first swarm instead (#93).
 */
export function needsLoadSlot(
  battle: Pick<BattleState, "settings">,
  p: Germ,
): boolean {
  return wallOf(p) === "sealed" && !isBigGerm(battle, p);
}

/** Why the swarm has no free load slot for the germ, or null when it needs none or has one. */
function loadSlotProblem(
  battle: BattleState,
  swarm: Swarm,
  p: Germ,
): string | null {
  return needsLoadSlot(battle, p) && swarm.load.length >= PARAMS.loadCap
    ? `${swarmName(swarm.id)} is full (${swarm.load.length}/${PARAMS.loadCap})`
    : null;
}

/** A pair's lead swarm (#93): the first of `swarmIds` in swarm order. */
const leadOf = (swarmIds: readonly SwarmId[]): SwarmId =>
  [...swarmIds].sort()[0];

/**
 * Why a pair of `swarmIds` (all engulfing `p`) cannot take it: a sealed germ that survives its
 * kill roll loads into the pair's lead swarm, which needs a free load slot. Null when it has one,
 * or the germ is leaky.
 */
function pairLoadProblem(
  battle: BattleState,
  swarmIds: readonly SwarmId[],
  p: Germ,
): string | null {
  if (wallOf(p) !== "sealed") return null;
  const lead = battle.swarms.find((s) => s.id === leadOf(swarmIds));
  return lead && lead.load.length >= PARAMS.loadCap
    ? `${swarmName(lead.id)} is full (${lead.load.length}/${PARAMS.loadCap}), so a pair can't load ${germName(p.kind)}`
    : null;
}

/**
 * Why `swarm` may not engulf `p` alongside `others`, the swarms already engulfing it: alone, it
 * needs a free load slot for a germ it may load; a small germ takes one engulf; a big one makes a
 * pair, whose lead needs a free load slot for a sealed germ. Null when it may.
 */
function joinProblem(
  battle: BattleState,
  swarm: Swarm,
  p: Germ,
  others: readonly SwarmId[],
): string | null {
  if (others.length === 0) return loadSlotProblem(battle, swarm, p);
  if (!isBigGerm(battle, p))
    return `${swarmName(others[0])} is already engulfing ${germName(p.kind)}`;
  return pairLoadProblem(battle, [...others, swarm.id], p);
}

function engulfProblem(
  battle: BattleState,
  swarm: Swarm,
  order: EngulfOrder,
  claimed: ReadonlyMap<string, SwarmId>,
  targeted: ReadonlyMap<GermId, readonly SwarmId[]>,
): { reason: string | null; path: Coord[] | null } {
  const fail = (reason: string) => ({ reason, path: null });
  if (swarm.busyTurns > 0) return fail(`${swarmName(swarm.id)} is busy`);
  // Hidden and missing read the same, so a rejection never leaks a hidden germ.
  const p = battle.germs.find((q) => q.id === order.germId);
  if (!p || p.hidden) return fail(`no germ ${order.germId}`);
  const problem = joinProblem(battle, swarm, p, targeted.get(p.id) ?? []);
  if (problem) return fail(problem);
  let path: Coord[] | null = null;
  if (order.from && !sameCoord(order.from, swarm.at)) {
    const r = moveProblem(battle, swarm, order.from, claimed);
    if (r.reason !== null) return r;
    path = r.path;
  }
  const end = order.from ?? swarm.at;
  if (!isAdjacent(end, p.at)) {
    return fail(`${germName(p.kind)} is not next to ${key(end)}`);
  }
  return { reason: null, path };
}

/** Why a wall-off order is refused where the settings leave walling off to the body (#112). */
export const WALL_OFF_IS_THE_BODYS = "the body walls off on its own here";

function wallOffProblem(battle: BattleState, swarm: Swarm): string | null {
  if (!battle.settings.wallOffOrder) return WALL_OFF_IS_THE_BODYS;
  if (swarm.busyTurns > 0) return `${swarmName(swarm.id)} is busy`;
  if (swarm.load.length === 0)
    return `${swarmName(swarm.id)} has nothing to wall off`;
  if (battle.granulomas.some((g) => sameCoord(g.at, swarm.at))) {
    return `${swarmName(swarm.id)} already stands on a granuloma`;
  }
  return null;
}

/**
 * Checks each order in list order and returns one result per order.
 * - One order per swarm: a later order for the same swarm is rejected.
 * - A move needs a free swarm and a legal path within moveRange. Germs and granulomas block;
 *   other swarms can be passed through.
 * - A move may not end on any swarm's current tile, even one that is moving away this turn. So
 *   swaps and follow-the-leader chains are illegal, every move is legal on its own, and
 *   cancelling one order never invalidates another.
 * - Two moves may not share a destination: the earlier valid one in the list keeps it. An
 *   engulf's `from` tile counts as a destination.
 * - A wall-off needs a free swarm with a load, not already standing on a granuloma.
 * - An engulf needs a free swarm, a visible germ edge-adjacent to the tile it ends on (after
 *   its optional `from` move), no earlier engulf on the same germ, and a free load slot if the
 *   germ is sealed (needsLoadSlot).
 * - A big germ may take several engulfs, a pair (#93). A sealed one loads into the pair's first
 *   swarm in swarm order, so the order that makes the pair is rejected if that swarm is full.
 */
export function validateOrders(
  battle: BattleState,
  orders: readonly Order[],
): OrderCheck[] {
  const seen = new Set<SwarmId>();
  const claimed = new Map<string, SwarmId>();
  const targeted = new Map<GermId, SwarmId[]>();
  return orders.map((order): OrderCheck => {
    const fail = (reason: string): OrderCheck => ({
      order,
      reason,
      path: null,
    });
    const swarm = battle.swarms.find((s) => s.id === order.swarmId);
    if (!swarm) return fail(`no swarm ${order.swarmId}`);
    if (seen.has(swarm.id))
      return fail(`two orders for ${swarmName(swarm.id)}`);
    seen.add(swarm.id);
    if (order.type === "wallOff") {
      return { order, reason: wallOffProblem(battle, swarm), path: null };
    }
    if (order.type === "engulf") {
      const r = engulfProblem(battle, swarm, order, claimed, targeted);
      if (r.reason === null) {
        targeted.set(order.germId, [
          ...(targeted.get(order.germId) ?? []),
          swarm.id,
        ]);
        if (r.path) claimed.set(key(r.path[r.path.length - 1]), swarm.id);
      }
      return { order, ...r };
    }
    if (order.type !== "move") return { order, reason: null, path: null };
    const r = moveProblem(battle, swarm, order.to, claimed);
    if (r.reason === null) claimed.set(key(order.to), swarm.id);
    return { order, ...r };
  });
}

/** Reasons for every rejected order; an empty list means resolveTurn will accept them. */
export function orderProblems(
  battle: BattleState,
  orders: readonly Order[],
): string[] {
  return validateOrders(battle, orders).flatMap((c) =>
    c.reason === null ? [] : [c.reason],
  );
}

/** Replaces any existing order for the same swarm, keeping the list in swarm id order. */
export function withOrder(orders: readonly Order[], order: Order): Order[] {
  return [...orders.filter((o) => o.swarmId !== order.swarmId), order].sort(
    (a, b) => (a.swarmId < b.swarmId ? -1 : a.swarmId > b.swarmId ? 1 : 0),
  );
}

/**
 * Tiles the swarm may move to, row-major, given the other swarms' pending orders (their valid
 * destinations are excluded; this swarm's own pending order is ignored). Empty if busy or missing.
 */
export function moveOptions(
  battle: BattleState,
  swarmId: SwarmId,
  orders: readonly Order[] = [],
): Reach[] {
  const swarm = battle.swarms.find((s) => s.id === swarmId);
  if (!swarm) return [];
  const range = swarmMoveRange(battle, swarm);
  if (range === 0) return [];
  const claimed = new Set(
    validateOrders(
      battle,
      orders.filter((o) => o.swarmId !== swarmId),
    ).flatMap((c) =>
      c.reason === null && c.path ? [key(c.path[c.path.length - 1])] : [],
    ),
  );
  return reachableTiles(
    battle.board,
    swarm.at,
    range,
    swarmBlockers(battle, swarmId),
  ).filter((r) => !claimed.has(key(r.at)));
}

/** The path a move to `to` would take (start and end included), or null if it is not legal. */
export function movePath(
  battle: BattleState,
  swarmId: SwarmId,
  to: Coord,
): Coord[] | null {
  const swarm = battle.swarms.find((s) => s.id === swarmId);
  if (!swarm) return null;
  return moveProblem(battle, swarm, to, new Map()).path;
}

const touches = (a: Coord, b: Coord) => sameCoord(a, b) || isAdjacent(a, b);

/**
 * Applies the valid moves among `orders` (engulf `from` moves included) in swarm order and returns
 * the new state and a SwarmMoved event per move. Invalid orders are skipped: resolveTurn rejects
 * them beforehand, and the telegraph preview simply ignores them.
 *
 * Hidden tokens (with `reveal`, as in resolveTurn): validation and pathing ignore them, so an order
 * never leaks one. While a swarm walks its path, the first step that ends next to a token hidden
 * at the start of the turn reveals every such token it touches (Revealed, after its SwarmMoved)
 * and the swarm stops there. Because every tile next to a token is reached before the token's own
 * tile, a swarm never ends on or passes through a token. If that stop tile is another swarm's
 * start or destination, it backs up along its path (at worst to where it started). Previews pass
 * `reveal` false, so they never show a stop the player cannot see coming.
 */
export function applyMoves(
  battle: BattleState,
  orders: readonly Order[],
  reveal = true,
): { state: BattleState; events: SimEvent[] } {
  const paths = new Map<SwarmId, readonly Coord[]>();
  for (const c of validateOrders(battle, orders)) {
    if (c.path) paths.set(c.order.swarmId, c.path);
  }
  const hidden = reveal ? battle.germs.filter((p) => p.hidden) : [];
  const found = new Set<GermId>();
  const ends = new Map<SwarmId, Coord>();
  const events: SimEvent[] = [];
  const swarms = battle.swarms.map((s) => {
    const planned = paths.get(s.id);
    if (!planned) return s;
    let path = planned;
    const met: Germ[] = [];
    if (hidden.length > 0) {
      for (let k = 1; k < planned.length; k++) {
        const step = planned[k];
        const near = hidden.filter((h) => touches(step, h.at));
        if (near.length === 0) continue;
        met.push(...near.filter((h) => !found.has(h.id)));
        const onToken = near.some((h) => sameCoord(step, h.at));
        path = planned.slice(0, onToken ? k : k + 1);
        break;
      }
      const taken = (c: Coord) =>
        battle.swarms.some(
          (o) =>
            o.id !== s.id &&
            (sameCoord(o.at, c) ||
              sameCoord(ends.get(o.id) ?? paths.get(o.id)?.at(-1) ?? o.at, c)),
        );
      while (path.length > 1 && taken(path[path.length - 1])) {
        path = path.slice(0, -1);
      }
    }
    const end = path[path.length - 1];
    ends.set(s.id, end);
    if (path.length > 1)
      events.push({ type: "SwarmMoved", swarmId: s.id, path });
    for (const h of met) {
      found.add(h.id);
      events.push({
        type: "Revealed",
        germId: h.id,
        at: h.at,
        kind: h.kind,
        size: h.size,
        swarmId: s.id,
      });
    }
    return path.length > 1 ? { ...s, at: end } : s;
  });
  const germs =
    found.size === 0
      ? battle.germs
      : battle.germs.map((p) =>
          found.has(p.id) ? { ...p, hidden: false } : p,
        );
  return { state: { ...battle, swarms, germs }, events };
}

/**
 * A big germ (#92): one at or above the battle settings' bigGermSize. A lone swarm that engulfs it
 * bites it instead; two or more take it whole, a pair (#93). Never, with big germs off
 * (bigGermSize null).
 */
export function isBigGerm(
  battle: Pick<BattleState, "settings">,
  germ: Pick<Germ, "size">,
): boolean {
  const big = battle.settings.bigGermSize;
  return big !== null && germ.size >= big;
}

/**
 * Whether a germ of `kind` is big enough at `size` to spread or spore: at least the kind's
 * actMinSize, and still size 1 or more after paying actCost.
 */
export function canActAt(kind: GermKindId, size: number): boolean {
  const b = PARAMS.intents[kind];
  return size >= b.actMinSize && size - b.actCost >= 1;
}

/**
 * Whether a bite leaves `intent`'s germ too small for it: a spread or spore whose germ, at its
 * bitten size (`bitten`, by germ id), can no longer act (canActAt). Grow and stall go ahead.
 */
export function biteCancels(
  intent: Intent,
  battle: Pick<BattleState, "germs">,
  bitten: ReadonlyMap<GermId, number>,
): boolean {
  if (intent.type !== "spread" && intent.type !== "spore") return false;
  const size = bitten.get(intent.germId);
  const germ = battle.germs.find((p) => p.id === intent.germId);
  return size !== undefined && germ !== undefined && !canActAt(germ.kind, size);
}

/** Valid engulf orders among `orders`, in swarm (list) order, with each target germ. */
export function validEngulfs(
  battle: BattleState,
  orders: readonly Order[],
): { order: EngulfOrder; germ: Germ }[] {
  return validateOrders(battle, orders).flatMap((c) => {
    if (c.reason !== null || c.order.type !== "engulf") return [];
    const order = c.order;
    const germ = battle.germs.find((p) => p.id === order.germId);
    return germ ? [{ order, germ }] : [];
  });
}

/** One germ's engulfs this turn: the swarms with a valid engulf order on it, in swarm order. */
export interface GermEngulfs {
  readonly germ: Germ;
  readonly swarmIds: readonly SwarmId[];
}

/**
 * The valid engulfs among `orders`, gathered by target germ, ordered by each germ's first swarm.
 * A small germ has one swarm; a big germ may have several (a pair).
 */
export function engulfsByGerm(
  battle: BattleState,
  orders: readonly Order[],
): GermEngulfs[] {
  const byGerm = new Map<GermId, { germ: Germ; swarmIds: SwarmId[] }>();
  for (const { order, germ } of validEngulfs(battle, orders)) {
    const g = byGerm.get(germ.id) ?? { germ, swarmIds: [] };
    g.swarmIds.push(order.swarmId);
    byGerm.set(germ.id, g);
  }
  return [...byGerm.values()]
    .map((g) => ({ germ: g.germ, swarmIds: [...g.swarmIds].sort() }))
    .sort((a, b) =>
      a.swarmIds[0] < b.swarmIds[0]
        ? -1
        : a.swarmIds[0] > b.swarmIds[0]
          ? 1
          : 0,
    );
}

/**
 * How swallowed sealed germs, new or carried, meet their kill rolls: "roll" makes the rolls (a
 * real turn); "keep" makes none and keeps every germ (a foreseen turn, the worst case); "kill"
 * makes none and kills every germ a roll could kill, those with a chance above 0 (the best case).
 */
export type KillRolls = "roll" | "keep" | "kill";

/**
 * Applies the valid engulfs among `orders`, germ by germ (engulfsByGerm). Run on the state after
 * moves, with the pre-move state's checks (`before`), so validity is the same one the player saw.
 * A swarm whose move was cut short by a revealed token, out of reach of its germ, drops out; a
 * germ with nobody left beside it is left alone.
 * - A small germ, taken by its one swarm:
 *   - Leaky: Engulfed, Killed. The whole germ dies whatever its size.
 *   - Sealed: Engulfed, then one roll on `rng.resolution` against residualKillChance (always made,
 *     so the stream advances the same way whatever the chance): ResidualKill, then Killed on a
 *     success or Loaded on a failure. The germ leaves the board either way, so its intent is
 *     cancelled. With `killRolls` "keep" no roll is made and the germ is Loaded; with "kill" it is
 *     Killed if its chance is above 0 (see KillRolls).
 * - A big germ with one swarm left: Bitten (#92). It shrinks by one and stays; nothing is loaded.
 * - A big germ with two or more: a pair fight (#93). Paired, then the lead swarm takes it as one
 *   swarm takes a small germ, and the others load nothing. The lead is the first swarm in swarm
 *   order, or for a sealed germ the first with a free load slot. The order check makes sure the
 *   first one ordered has one, so this only differs if it never arrived; if none left has room,
 *   the fight is a bite.
 */
export function applyEngulfs(
  before: BattleState,
  after: BattleState,
  orders: readonly Order[],
  killRolls: KillRolls = "roll",
): { state: BattleState; events: SimEvent[] } {
  const targets = engulfsByGerm(before, orders);
  if (targets.length === 0) return { state: after, events: [] };
  const events: SimEvent[] = [];
  const gone = new Set<GermId>();
  const bitten = new Map<GermId, number>();
  const loads = new Map<SwarmId, readonly Contained[]>();
  let rng = after.rng.resolution;
  const swarmOf = (id: SwarmId) =>
    after.swarms.find((s) => s.id === id) as Swarm;
  for (const { germ: p, swarmIds } of targets) {
    const fighters = swarmIds.filter((id) => isAdjacent(swarmOf(id).at, p.at));
    if (fighters.length === 0) continue;
    let lead: SwarmId | undefined = fighters[0];
    if (isBigGerm(after, p)) {
      if (wallOf(p) === "sealed")
        lead = fighters.find((id) => swarmOf(id).load.length < PARAMS.loadCap);
      if (fighters.length === 1 || lead === undefined) {
        const size = p.size - 1;
        bitten.set(p.id, size);
        events.push({
          type: "Bitten",
          swarmId: fighters[0],
          germId: p.id,
          at: p.at,
          size,
        });
        continue;
      }
      events.push({
        type: "Paired",
        germId: p.id,
        at: p.at,
        swarmIds: [lead, ...fighters.filter((id) => id !== lead)],
      });
    }
    const wall = wallOf(p);
    events.push({ type: "Engulfed", swarmId: lead, germId: p.id, wall });
    gone.add(p.id);
    let killed = wall === "leaky";
    if (!killed && killRolls === "kill") {
      killed = after.residualKillChance > 0;
    } else if (!killed && killRolls === "roll") {
      const roll = rngNext(rng);
      rng = roll.rng;
      killed = roll.value < after.residualKillChance;
      events.push({
        type: "ResidualKill",
        swarmId: lead,
        chance: after.residualKillChance,
        success: killed,
      });
    }
    if (killed) {
      events.push({
        type: "Killed",
        germId: p.id,
        at: p.at,
        cause: "engulf",
      });
      continue;
    }
    const load = [...swarmOf(lead).load, { kind: p.kind, size: p.size }];
    loads.set(lead, load);
    events.push({ type: "Loaded", swarmId: lead, load });
  }
  return {
    state: {
      ...after,
      swarms: after.swarms.map((s) => {
        const load = loads.get(s.id);
        return load ? { ...s, load } : s;
      }),
      germs: after.germs.flatMap((p) => {
        if (gone.has(p.id)) return [];
        const size = bitten.get(p.id);
        return size === undefined ? [p] : [{ ...p, size }];
      }),
      intents: after.intents.filter(
        (i) => !gone.has(i.germId) && !biteCancels(i, after, bitten),
      ),
      rng: { ...after.rng, resolution: rng },
    },
    events,
  };
}

/**
 * Applies the valid wall-offs among `orders` in swarm order: each swarm's whole load becomes a
 * granuloma on its tile (Walled) and its load empties. settleBusyTurns makes it busy.
 */
export function applyWallOffs(
  before: BattleState,
  after: BattleState,
  orders: readonly Order[],
): { state: BattleState; events: SimEvent[] } {
  const walling = new Set(
    validateOrders(before, orders).flatMap((c) =>
      c.reason === null && c.order.type === "wallOff" ? [c.order.swarmId] : [],
    ),
  );
  const events: SimEvent[] = [];
  const granulomas: Granuloma[] = [...after.granulomas];
  let nextId = after.nextId;
  const swarms = after.swarms.map((s): Swarm => {
    if (!walling.has(s.id)) return s;
    const granulomaId = `g${nextId++}`;
    granulomas.push({
      id: granulomaId,
      at: s.at,
      contents: sealedContents(s.load),
    });
    events.push({ type: "Walled", swarmId: s.id, granulomaId, at: s.at });
    return { ...s, load: [] };
  });
  return { state: { ...after, swarms, granulomas, nextId }, events };
}

/**
 * The one place busy turns change, once the turn's orders are played (`events` are theirs): a swarm
 * that walled off is busy for `wallOffBusyTurns`, one that engulfed for `digestTurns` (Engulfed,
 * or any swarm in a pair fight, Paired; an engulf that fizzled or a bite costs nothing; the battle
 * settings' digest turn), and every other busy swarm counts down by one. A busy
 * swarm cannot wall off or engulf, so it only counts down. busyReason follows busyTurns.
 */
export function settleBusyTurns(
  after: BattleState,
  events: readonly SimEvent[],
): BattleState {
  const walled = new Set<SwarmId>();
  const engulfed = new Set<SwarmId>();
  for (const e of events) {
    if (e.type === "Walled") walled.add(e.swarmId);
    if (e.type === "Engulfed") engulfed.add(e.swarmId);
    if (e.type === "Paired") for (const id of e.swarmIds) engulfed.add(id);
  }
  // The reason is kept while the swarm stays busy and dropped once it is free.
  const busy = (s: Swarm, busyTurns: number, reason?: BusyReason): Swarm => {
    const { busyReason: was, ...rest } = s;
    const why = busyTurns > 0 ? (reason ?? was) : undefined;
    return why
      ? { ...rest, busyTurns, busyReason: why }
      : { ...rest, busyTurns };
  };
  const digest = after.settings.digestTurns;
  const swarms = after.swarms.map((s): Swarm => {
    if (walled.has(s.id)) return busy(s, PARAMS.wallOffBusyTurns, "walledOff");
    if (engulfed.has(s.id)) return busy(s, digest, "digesting");
    if (s.busyTurns === 0) return s;
    return busy(s, s.busyTurns - 1);
  });
  return { ...after, swarms };
}

/** The chance a carried sealed germ dies this turn: residual plus the medicine bonus, capped at 1. */
export function carriedKillChance(battle: BattleState): number {
  return Math.min(
    1,
    battle.residualKillChance * PARAMS.carriedKillScale +
      PARAMS.carried.medBonus * battle.meds.level,
  );
}

/**
 * Carried loads (held since an earlier turn and not walled off this turn) each get the residual
 * roll again at `carriedKillChance` (residual plus the medicine bonus), in swarm then load order. Each roll emits
 * ResidualKill; a swarm that lost any load then emits Loaded with what is left. Rolls are always
 * made, so the stream advances the same way whatever the chance. With `killRolls` "keep" none is
 * made and every load is kept; with "kill" none is made and every load dies if the chance is above
 * 0 (see KillRolls).
 */
export function applyCarriedKills(
  before: BattleState,
  after: BattleState,
  killRolls: KillRolls = "roll",
): { state: BattleState; events: SimEvent[] } {
  if (killRolls === "keep" || PARAMS.carriedKillScale <= 0)
    return { state: after, events: [] };
  const chance = carriedKillChance(after);
  const events: SimEvent[] = [];
  let rng = after.rng.resolution;
  const dies = (swarmId: SwarmId): boolean => {
    if (killRolls === "kill") return chance > 0;
    const roll = rngNext(rng);
    rng = roll.rng;
    const success = roll.value < chance;
    events.push({ type: "ResidualKill", swarmId, chance, success });
    return success;
  };
  const swarms = after.swarms.map((s): Swarm => {
    // A walled swarm's load is already empty; engulfs this turn only append.
    const carried = Math.min(
      s.load.length,
      before.swarms.find((b) => b.id === s.id)?.load.length ?? 0,
    );
    if (carried === 0) return s;
    const kept: Contained[] = [];
    for (const c of s.load.slice(0, carried)) if (!dies(s.id)) kept.push(c);
    const load = [...kept, ...s.load.slice(carried)];
    if (load.length === s.load.length) return s;
    events.push({ type: "Loaded", swarmId: s.id, load });
    return { ...s, load };
  });
  return {
    state: { ...after, swarms, rng: { ...after.rng, resolution: rng } },
    events,
  };
}

export interface WallOffPreview {
  /** null = valid. */
  readonly reason: string | null;
  readonly at: Coord;
  /** What the granuloma would hold. */
  readonly contents: readonly Contained[];
  /** Inflammation the granuloma tile will hold at least, every turn from now on. */
  readonly inflammation: number;
  /** Tissue health that tile alone drains per turn at that level. */
  readonly tissuePerTurn: number;
  /** Turns after this one the swarm cannot act. */
  readonly busyTurns: number;
}

/** What walling off would do for this swarm, or null if the swarm does not exist. */
export function wallOffPreview(
  battle: BattleState,
  swarmId: SwarmId,
): WallOffPreview | null {
  const swarm = battle.swarms.find((s) => s.id === swarmId);
  if (!swarm) return null;
  const I = PARAMS.inflammation;
  const inflammation = Math.max(
    I.granulomaInflammation,
    inflammationAt(battle, swarm.at),
  );
  return {
    reason: wallOffProblem(battle, swarm),
    at: swarm.at,
    contents: sealedContents(swarm.load),
    inflammation,
    tissuePerTurn:
      Math.max(0, inflammation - I.damageThreshold) * I.damagePerLevel,
    busyTurns: PARAMS.wallOffBusyTurns,
  };
}

/**
 * What an engulf will do: "kills" (leaky, or a sealed one at 100% residual), "loads" (sealed at
 * 0%), "residualRoll" (sealed, kills with `killChance`, otherwise loads), or "bites" (a lone
 * engulf on a big germ, #92: it shrinks by one and nothing is loaded). A pair fight (#93) on a big
 * germ ends as an engulf would: it kills, loads or rolls.
 */
export type EngulfOutcome = "kills" | "loads" | "residualRoll" | "bites";

/**
 * How an engulf order on a big germ stands, given the other orders (#93): "pair", another swarm
 * engulfs it too, so the two take it whole; "waitingForPair", this swarm's own order is the only
 * one on it, so it bites unless a second swarm joins; "bite", nobody has ordered it yet, so one
 * swarm alone bites it.
 */
export type BigGermFight = "pair" | "waitingForPair" | "bite";

export interface EngulfPreview {
  /** null = valid. When set, the other fields still describe the would-be result. */
  readonly reason: string | null;
  readonly germId: GermId;
  readonly wall: Wall;
  readonly outcome: EngulfOutcome;
  /** How the order stands on a big germ (see BigGermFight); null on a small one. */
  readonly fight: BigGermFight | null;
  /**
   * In a pair fight, the swarms in it, its lead swarm first (it loads a sealed germ that
   * survives); empty otherwise.
   */
  readonly pair: readonly SwarmId[];
  /** Heat the fight adds to the germ's tile (fight heat, #93): 0 unless it is a pair fight. */
  readonly fightHeat: number;
  /** Chance the germ dies: 1 for leaky, residualKillChance for sealed, 0 for a bite. */
  readonly killChance: number;
  /** The germ's size after a bite; null when the engulf is not a bite. */
  readonly sizeAfter: number | null;
  /** The `from` move's path, or null when engulfing in place. */
  readonly path: readonly Coord[] | null;
  /** Turns after this one the swarm cannot act: the digest turn, 0 where it does not apply. */
  readonly busyTurns: number;
  /**
   * The swarm's load and next-turn move range if the germ is loaded (unchanged if it dies, or if
   * another swarm in a pair loads it), counting the current inflammation of the tile it engulfs
   * from (0 while digesting).
   */
  readonly loadIfLoaded: readonly Contained[];
  readonly moveRangeIfLoaded: number;
  /** The same if it dies. */
  readonly moveRangeIfKilled: number;
}

/**
 * What engulfing `germ` will do in `battle` (see EngulfOutcome): a bite on a big germ unless the
 * order is in a pair fight (`fight`, from bigGermFightFor).
 */
function engulfOutcome(
  battle: Pick<BattleState, "residualKillChance">,
  germ: Germ,
  fight: BigGermFight | null,
): EngulfOutcome {
  if (fight !== null && fight !== "pair") return "bites";
  const chance = battle.residualKillChance;
  if (wallOf(germ) === "leaky" || chance >= 1) return "kills";
  return chance <= 0 ? "loads" : "residualRoll";
}

/**
 * The swarms whose valid engulfs among `orders` (this swarm's own left out) target `p`, and how
 * an engulf by `swarmId` on it stands (BigGermFight; null for a small germ). Its own order counts
 * when it is an engulf on `p`.
 */
function bigGermFightFor(
  battle: BattleState,
  p: Germ,
  swarmId: SwarmId,
  orders: readonly Order[],
): { others: SwarmId[]; fight: BigGermFight | null } {
  const others = validEngulfs(
    battle,
    orders.filter((o) => o.swarmId !== swarmId),
  ).flatMap((e) => (e.germ.id === p.id ? [e.order.swarmId] : []));
  if (!isBigGerm(battle, p)) return { others, fight: null };
  const own = orders.some(
    (o) => o.swarmId === swarmId && o.type === "engulf" && o.germId === p.id,
  );
  const fight = others.length > 0 ? "pair" : own ? "waitingForPair" : "bite";
  return { others, fight };
}

/**
 * Previews `order` as if added to the pending `orders` (replacing this swarm's own order, and
 * checked after the others, so a target or tile another swarm already holds is reported).
 * Returns null only if the swarm or germ does not exist or is hidden.
 */
export function engulfPreview(
  battle: BattleState,
  orders: readonly Order[],
  order: EngulfOrder,
): EngulfPreview | null {
  const swarm = battle.swarms.find((s) => s.id === order.swarmId);
  const p = battle.germs.find((q) => q.id === order.germId);
  if (!swarm || !p || p.hidden) return null;
  const checks = validateOrders(battle, [
    ...orders.filter((o) => o.swarmId !== order.swarmId),
    order,
  ]);
  const check = checks[checks.length - 1];
  const wall = wallOf(p);
  const { others, fight } = bigGermFightFor(battle, p, swarm.id, orders);
  const outcome = engulfOutcome(battle, p, fight);
  const bites = outcome === "bites";
  // In swarm order, so the lead swarm (leadOf) comes first.
  const pair = fight === "pair" ? [...others, swarm.id].sort() : [];
  const lead = pair[0] ?? swarm.id;
  // A pair loads a sealed germ into its lead swarm only.
  const loads = wall === "sealed" && !bites && lead === swarm.id;
  const loadIfLoaded = loads
    ? [...swarm.load, { kind: p.kind, size: p.size }]
    : swarm.load;
  // A bite swallows nothing, so it starts no digest turn.
  const busyTurns = bites ? 0 : battle.settings.digestTurns;
  const after = { busyTurns, load: swarm.load };
  const heat = inflammationAt(battle, order.from ?? swarm.at);
  return {
    reason: check.reason,
    germId: p.id,
    wall,
    outcome,
    fight,
    pair,
    fightHeat: fightHeatFor(battle.settings, pair.length),
    killChance: bites ? 0 : wall === "leaky" ? 1 : battle.residualKillChance,
    sizeAfter: bites ? p.size - 1 : null,
    path: check.path,
    busyTurns,
    loadIfLoaded,
    moveRangeIfLoaded: moveRange(
      battle,
      { ...after, load: loadIfLoaded },
      heat,
    ),
    moveRangeIfKilled: moveRange(battle, after, heat),
  };
}

export interface EngulfTarget {
  readonly germId: GermId;
  readonly wall: Wall;
  readonly outcome: EngulfOutcome;
  /** How an engulf on a big germ stands (see BigGermFight); null on a small one. */
  readonly fight: BigGermFight | null;
  /** The tile to use as `from`: null if already adjacent, else the nearest legal approach tile. */
  readonly from: Coord | null;
  /** Every legal approach tile (null = in place first), nearest first, then row-major. */
  readonly froms: readonly (Coord | null)[];
}

/**
 * Germs the swarm can legally engulf this turn given the other swarms' pending orders, in germ
 * order, each with the `from` tile to use. A small germ another swarm engulfs is left out; a big
 * one stays, as joining makes a pair fight (#93), unless the pair's lead swarm has no free load
 * slot for a sealed germ. Empty if the swarm is busy or missing.
 */
export function engulfTargets(
  battle: BattleState,
  swarmId: SwarmId,
  orders: readonly Order[] = [],
): EngulfTarget[] {
  const swarm = battle.swarms.find((s) => s.id === swarmId);
  if (!swarm || swarm.busyTurns > 0) return [];
  const approaches: { at: Coord | null; steps: number }[] = [
    { at: null, steps: 0 },
    ...moveOptions(battle, swarmId, orders)
      .map((r) => ({ at: r.at as Coord | null, steps: r.steps }))
      .sort(
        (a, b) =>
          a.steps - b.steps || compareCoords(a.at as Coord, b.at as Coord),
      ),
  ];
  return battle.germs.flatMap((p): EngulfTarget[] => {
    if (p.hidden) return [];
    const froms = approaches
      .filter((a) => isAdjacent(a.at ?? swarm.at, p.at))
      .map((a) => a.at);
    if (froms.length === 0) return [];
    const { others, fight } = bigGermFightFor(battle, p, swarmId, orders);
    if (joinProblem(battle, swarm, p, others)) return [];
    return [
      {
        germId: p.id,
        wall: wallOf(p),
        outcome: engulfOutcome(battle, p, fight),
        fight,
        from: froms[0],
        froms,
      },
    ];
  });
}
