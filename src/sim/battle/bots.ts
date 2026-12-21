import { distance, sameCoord } from "../board";
import { PARAMS, placementOn } from "../params";
import { wallOf } from "../germs";
import { rngFromSeed, rngInt, type RngState } from "../rng";
import type {
  BattleOutcome,
  BattleState,
  Coord,
  Order,
  Germ,
  ChargeOrder,
  Placement,
  Swarm,
} from "../types";
import { telegraph } from "./intents";
import {
  engulfTargets,
  isBigGerm,
  moveOptions,
  needsLoadSlot,
  orderProblems,
} from "./orders";
import { battleStatus, gradeOutcome } from "./outcome";
import { openVessels, placeSwarms } from "./placement";
import { resolveTurn, turnProblems } from "./resolve";
import {
  availableCharges,
  chargeCovers,
  chargeOrderTargets,
} from "./chargeOrder";

// Headless players for balance checks. Each bot picks one order per swarm, in swarm order,
// seeing the orders already picked this turn. They are deliberately simple. A turn planner picks
// the whole turn at once; planFromBots makes one from a bot, and the lookahead player
// (lookahead.ts) is one.

export interface BotTurn {
  readonly battle: BattleState;
  readonly swarm: Swarm;
  readonly orders: readonly Order[];
  readonly rng: { state: RngState };
}

export type Bot = (turn: BotTurn) => Order | null;

const visible = (b: BattleState) => b.germs.filter((p) => !p.hidden);

/** Whether two tiles touch, diagonals included (a swarm there would crowd the other). */
const touching = (a: Coord, b: Coord) =>
  Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;

/** Where a swarm will stand once `orders` resolve. */
function endOf(s: Swarm, orders: readonly Order[]): Coord {
  const o = orders.find((q) => q.swarmId === s.id);
  if (o?.type === "move") return o.to;
  if (o?.type === "engulf" && o.from) return o.from;
  return s.at;
}

/** Where the other swarms will stand once the orders picked so far resolve. */
const otherEnds = (t: BotTurn): Coord[] =>
  t.battle.swarms
    .filter((s) => s.id !== t.swarm.id)
    .map((s) => endOf(s, t.orders));

/**
 * A test of whether a tile touches where another swarm will stand once the orders picked so far
 * resolve (standing there would crowd it).
 */
function crowdTest(t: BotTurn): (c: Coord) => boolean {
  const ends = otherEnds(t);
  return (c) => ends.some((e) => touching(e, c));
}

/**
 * A move off a tile that touches another swarm, to the nearest reachable tile that touches none;
 * null if the swarm isn't crowded or every reachable tile is.
 */
function stepApart(t: BotTurn): Order | null {
  return crowdTest(t)(t.swarm.at) ? moveUncrowded(t, t.swarm.at) : null;
}

/**
 * A move to the reachable tile nearest `near` that touches no other swarm and that `ok` accepts
 * (ties in moveOptions order); null if there is none.
 */
function moveUncrowded(
  t: BotTurn,
  near: Coord,
  ok: (c: Coord) => boolean = () => true,
): Order | null {
  const crowded = crowdTest(t);
  const to = moveOptions(t.battle, t.swarm.id, t.orders)
    .filter((r) => !crowded(r.at) && ok(r.at))
    .sort((a, b) => distance(a.at, near) - distance(b.at, near))[0];
  return to ? { type: "move", swarmId: t.swarm.id, to: to.at } : null;
}

/**
 * The legal move that gets closest to `goal`; null if none gets closer than where it stands. With
 * `avoidCrowd`, tiles touching another swarm's end tile are skipped.
 */
function toward(t: BotTurn, goal: Coord, avoidCrowd = false): Order | null {
  const crowdedTile = crowdTest(t);
  const crowded = (c: Coord) => avoidCrowd && crowdedTile(c);
  let best: Coord | null = null;
  let bestD = distance(t.swarm.at, goal);
  for (const r of moveOptions(t.battle, t.swarm.id, t.orders)) {
    if (crowded(r.at)) continue;
    const d = distance(r.at, goal);
    if (d < bestD) {
      best = r.at;
      bestD = d;
    }
  }
  return best ? { type: "move", swarmId: t.swarm.id, to: best } : null;
}

/** toward `goal`, keeping off the tiles around the other swarms while that still gets closer. */
function towardSpaced(t: BotTurn, goal: Germ | null): Order | null {
  return goal ? (toward(t, goal.at, true) ?? toward(t, goal.at)) : null;
}

function nearest(from: Coord, ps: readonly Germ[]): Germ | null {
  return (
    [...ps].sort((a, b) => distance(from, a.at) - distance(from, b.at))[0] ??
    null
  );
}

/** An engulf on the first target `ok` accepts, leaky ones first. */
function engulfIf(t: BotTurn, ok: (p: Germ) => boolean): Order | null {
  const targets = engulfTargets(t.battle, t.swarm.id, t.orders)
    .map((e) => ({
      e,
      p: t.battle.germs.find((q) => q.id === e.germId) as Germ,
    }))
    .filter(({ p }) => ok(p))
    .sort(
      (a, b) =>
        (wallOf(a.p) === "leaky" ? 0 : 1) - (wallOf(b.p) === "leaky" ? 0 : 1),
    );
  const first = targets[0];
  return first
    ? {
        type: "engulf",
        swarmId: t.swarm.id,
        germId: first.p.id,
        from: first.e.from,
      }
    : null;
}

const full = (s: Swarm) => s.load.length >= PARAMS.loadCap;
/** Whether the swarm may engulf the germ: it needs a free load slot only if the germ may load. */
const canTake = (t: BotTurn) => (p: Germ) =>
  !needsLoadSlot(t.battle, p) || !full(t.swarm);

/**
 * Telegraphed spread or spore targets that will land with the orders picked so far, except from
 * germs `skip` accepts.
 */
function landingTargets(
  t: BotTurn,
  skip: (p: Germ) => boolean = () => false,
): Coord[] {
  return telegraph(t.battle, t.orders).flatMap((m) => {
    // An arrival has no germ yet: stand in for it with one of its kind.
    const p =
      m.type === "arrive" && m.kind
        ? {
            id: m.germId,
            kind: m.kind,
            size: m.sizeAfter,
            at: m.from,
            hidden: false,
          }
        : t.battle.germs.find((q) => q.id === m.germId);
    return m.to &&
      !m.blockedBy &&
      !m.cancelledBy &&
      !m.cancelledByBite &&
      p &&
      !skip(p)
      ? [m.to]
      : [];
  });
}

/**
 * Joins a pair (#94): an engulf on a big germ an earlier swarm engulfs this turn, if this swarm can
 * reach it too and `whole` accepts taking it whole with that lead (the pair's first swarm, which
 * loads a sealed germ that survives), from a tile not touching the other fighters when it can.
 * Null if there is none, so a bite the lead chose stays a bite.
 */
function joinPair(
  t: BotTurn,
  whole: (p: Germ, lead: Swarm) => boolean,
): Order | null {
  for (const e of engulfTargets(t.battle, t.swarm.id, t.orders)) {
    if (e.fight !== "pair") continue;
    const p = t.battle.germs.find((q) => q.id === e.germId) as Germ;
    const fighters = t.battle.swarms.filter((s) =>
      t.orders.some(
        (o) => o.swarmId === s.id && o.type === "engulf" && o.germId === p.id,
      ),
    );
    if (!whole(p, fighters[0])) continue;
    const ends = fighters.map((s) => endOf(s, t.orders));
    const from =
      e.froms.find((f) => !ends.some((x) => touching(x, f ?? t.swarm.at))) ??
      e.from;
    return { type: "engulf", swarmId: t.swarm.id, germId: p.id, from };
  }
  return null;
}

/**
 * Whether this swarm's engulf would take `p` whole: a small germ always does; a big one only when
 * a free swarm still to order (after this one in swarm order) could join it this turn as a pair
 * (#94).
 */
function takesWhole(t: BotTurn, p: Germ): boolean {
  if (!isBigGerm(t.battle, p)) return true;
  const own = engulfTargets(t.battle, t.swarm.id, t.orders).find(
    (e) => e.germId === p.id,
  );
  if (!own) return false;
  const orders: Order[] = [
    ...t.orders,
    { type: "engulf", swarmId: t.swarm.id, germId: p.id, from: own.from },
  ];
  const later = t.battle.swarms.slice(
    t.battle.swarms.findIndex((s) => s.id === t.swarm.id) + 1,
  );
  return later.some((o) =>
    engulfTargets(t.battle, o.id, orders).some((e) => e.germId === p.id),
  );
}

const wallOff = (t: BotTurn): Order => ({
  type: "wallOff",
  swarmId: t.swarm.id,
});

/** The smallest germ the careful line walls off rather than let break out (#112). */
const BREAKOUT_WALL_SIZE = 2;

/**
 * Whether the swarm's load is marked to break out as a germ of BREAKOUT_WALL_SIZE or more, and it
 * can wall the load off (the settings let the player order it, and it doesn't stand on a granuloma
 * already). A size-1 germ loose is cheaper
 * than a granuloma, which heats its tile for good and keeps the fight from clearing.
 */
const sealsBreakout = (t: BotTurn) =>
  t.battle.settings.wallOffOrder &&
  t.swarm.load.some((g) => g.breakout && g.size >= BREAKOUT_WALL_SIZE) &&
  !t.battle.granulomas.some((g) => sameCoord(g.at, t.swarm.at));

/**
 * The careful line (careful and saveForCharge). With placement on (#95) it also follows the heat
 * rules a player can learn from the heat (#84): it never walls off (a full or loaded swarm falls
 * through to biting and chasing instead), no order ends next to another swarm when another way
 * exists (spaceOut), and a loaded swarm keeps moving so its load doesn't heat one tile. It also
 * follows the door rule (towardIncoming). These habits switch on with placement because #87's
 * rules ship together. Whatever the rules, it walls off a load marked to break out as a germ of
 * size 2 or more (sealsBreakout, #112): the one wall-off that pays.
 */
function carefulPlay(t: BotTurn, leave: (p: Germ) => boolean): Order | null {
  if (t.swarm.busyTurns > 0) return null;
  if (sealsBreakout(t)) return wallOff(t);
  const heatRules = placementOn(t.battle.settings);
  const spaced = (o: Order | null) => (heatRules ? spaceOut(t, o) : o);
  // A pair loads a sealed germ that survives into its lead, so join only when the lead could have
  // taken it alone: an empty swarm, and a germ not left to the charges.
  const join = joinPair(
    t,
    (p, lead) => wallOf(p) === "leaky" || (lead.load.length === 0 && !leave(p)),
  );
  if (join) return spaced(join);
  // Every other engulf starts a fight: joining one is joinPair's call alone.
  const unclaimed = (p: Germ) =>
    !t.orders.some((o) => o.type === "engulf" && o.germId === p.id);
  const leaky = engulfIf(
    t,
    (p) => wallOf(p) === "leaky" && unclaimed(p) && takesWhole(t, p),
  );
  if (leaky) return spaced(leaky);
  // Standing on a spread or arrival about to land blocks it, crowded or not; with the heat rules,
  // an uncrowded landing tile comes first.
  const reach = moveOptions(t.battle, t.swarm.id, t.orders);
  const blocks = landingTargets(t, leave).filter((to) =>
    reach.some((r) => sameCoord(r.at, to)),
  );
  const crowded = crowdTest(t);
  const block =
    (heatRules ? blocks.find((to) => !crowded(to)) : undefined) ?? blocks[0];
  if (block) return { type: "move", swarmId: t.swarm.id, to: block };
  const walls = t.battle.settings.wallOffOrder;
  if (full(t.swarm) && !heatRules && walls) return wallOff(t);
  const sealed = engulfIf(
    t,
    (p) =>
      t.swarm.load.length === 0 &&
      !leave(p) &&
      unclaimed(p) &&
      takesWhole(t, p),
  );
  if (sealed) return spaced(sealed);
  // No pair to be had: bite a big germ down (a sealed one left to the charges too, since a bitten
  // germ can come into a charge's size range).
  const bite = engulfIf(t, (p) => isBigGerm(t.battle, p) && unclaimed(p));
  if (bite) return spaced(bite);
  const goal = nearest(
    t.swarm.at,
    visible(t.battle).filter((p) => canTake(t)(p) && !leave(p)),
  );
  const walk = towardSpaced(t, goal);
  if (heatRules)
    return spaceOut(
      t,
      walk ??
        towardIncoming(t) ??
        (t.swarm.load.length > 0 ? moveUncrowded(t, t.swarm.at) : null),
    );
  // With the fight kept open by what is swallowed, a loaded swarm with no leaky germ left to
  // chase would just sit heating its tile: wall the load off.
  if (
    walls &&
    t.swarm.load.length > 0 &&
    !visible(t.battle).some((p) => wallOf(p) === "leaky")
  )
    return wallOff(t);
  return walk;
}

/**
 * The heat rule on crowding (#95): if the order (or holding, for null) ends next to another swarm,
 * another approach tile for an engulf, else the nearest reachable tile that touches no other
 * swarm. The order as given if there is none.
 */
function spaceOut(t: BotTurn, o: Order | null): Order | null {
  const crowded = crowdTest(t);
  const end = o ? endOf(t.swarm, [o]) : t.swarm.at;
  if (!crowded(end)) return o;
  if (o?.type === "engulf") {
    const froms =
      engulfTargets(t.battle, t.swarm.id, t.orders).find(
        (e) => e.germId === o.germId,
      )?.froms ?? [];
    const from = froms.find((f) => !crowded(f ?? t.swarm.at));
    return from === undefined ? o : { ...o, from };
  }
  return moveUncrowded(t, end) ?? o;
}

/**
 * The door rule (#95): an idle swarm walks toward the nearest incoming mark (a group due this turn,
 * the only door a player sees) that no other swarm is nearer to, onto the reachable tile closest
 * to it that touches no other swarm. Null if there is none, or no such tile gets closer. (A door
 * in reach is the careful line's block; this only gives a head start on the group that lands.)
 */
function towardIncoming(t: BotTurn): Order | null {
  const ends = otherEnds(t);
  const stepsTo = (c: Coord) => distance(t.swarm.at, c);
  const door = t.battle.arrivals
    .filter((a) => a.turn <= t.battle.turn)
    .map((a) => a.door)
    .filter((d) => !ends.some((e) => distance(e, d) < stepsTo(d)))
    .sort((a, b) => stepsTo(a) - stepsTo(b))[0];
  return door
    ? moveUncrowded(t, door, (c) => distance(c, door) < stepsTo(door))
    : null;
}

export const BOTS: Record<string, Bot> = {
  /** Never orders anything. */
  hold: () => null,

  /**
   * Engulfs anything it can reach, else walks to the nearest germ it could take. The no-thought
   * floor. With placement on (#95), a swarm with nowhere to go steps off a tile next to another
   * swarm rather than stand there heating it while an arrival keeps the fight open.
   */
  engulfAll: (t) =>
    engulfIf(t, canTake(t)) ??
    toward(
      t,
      nearest(t.swarm.at, visible(t.battle).filter(canTake(t)))?.at ??
        t.swarm.at,
    ) ??
    (placementOn(t.battle.settings) ? stepApart(t) : null),

  /**
   * The obvious strategy, spread out and attack (#84): engulfAll, but a swarm that walks keeps off
   * the tiles around the others (when it can still get closer). Pair it with the eager charge bot.
   * It never stands in a germ's spread and never walls off.
   */
  spacedAttack: (t) =>
    engulfIf(t, canTake(t)) ??
    towardSpaced(t, nearest(t.swarm.at, visible(t.battle).filter(canTake(t)))),

  /** Engulfs sealed germs before leaky ones, so carried loads get longer to die. */
  sealedFirst: (t) => {
    const targets = engulfTargets(t.battle, t.swarm.id, t.orders);
    const sealed = targets.find((e) => e.wall === "sealed" && !full(t.swarm));
    if (sealed) {
      return {
        type: "engulf",
        swarmId: t.swarm.id,
        germId: sealed.germId,
        from: sealed.from,
      };
    }
    return BOTS.engulfAll(t);
  },

  /** Kills leaky germs and ignores sealed ones. */
  leakyOnly: (t) =>
    engulfIf(t, (p) => wallOf(p) === "leaky") ??
    toward(
      t,
      nearest(
        t.swarm.at,
        visible(t.battle).filter((p) => wallOf(p) === "leaky"),
      )?.at ?? t.swarm.at,
    ),

  /** engulfAll, but walls off any load as soon as it has one. */
  wallAtOnce: (t) =>
    t.swarm.load.length > 0 && t.swarm.busyTurns === 0
      ? wallOff(t)
      : BOTS.engulfAll(t),

  /** engulfAll, but walls off a loaded swarm that has nothing to engulf this turn. */
  wallIdle: (t) => {
    if (t.swarm.load.length === 0 || t.swarm.busyTurns > 0) {
      return BOTS.engulfAll(t);
    }
    return engulfIf(t, canTake(t)) ?? wallOff(t);
  },

  /** engulfAll, but walls off a full swarm. */
  wallWhenFull: (t) =>
    full(t.swarm) && t.swarm.busyTurns === 0 ? wallOff(t) : BOTS.engulfAll(t),

  /**
   * A careful player: join a pair on a big germ, kill leaky, stand on any spread or spore about to
   * land, take a sealed one only with an empty swarm, wall off a full swarm, bite a big germ no
   * second swarm can reach this turn, and keep swarms apart when just walking. It engulfs a big
   * germ whole only when a free swarm still to order could join it as a pair (#94). With placement
   * on, it follows the heat rules and the door rule instead of walling off (#95).
   */
  careful: (t) => carefulPlay(t, () => false),

  /**
   * careful, but leaves a sealed germ to the charges while one that works on it is left
   * ("wait and kill it with the charge"). Pair it with a charge bot that spends them.
   */
  saveForCharge: (t) =>
    carefulPlay(
      t,
      (p) =>
        wallOf(p) === "sealed" &&
        availableCharges(t.battle).some((c) => chargeCovers(c, p.kind)),
    ),

  /** A random legal order (or nothing) per swarm. */
  random: (t) => {
    const options: Order[] = [
      ...engulfTargets(t.battle, t.swarm.id, t.orders).map((e): Order => ({
        type: "engulf",
        swarmId: t.swarm.id,
        germId: e.germId,
        from: e.from,
      })),
      ...moveOptions(t.battle, t.swarm.id, t.orders).map((r): Order => ({
        type: "move",
        swarmId: t.swarm.id,
        to: r.at,
      })),
    ];
    if (t.swarm.load.length > 0) options.push(wallOff(t));
    const pick = rngInt(t.rng.state, options.length + 1);
    t.rng.state = pick.rng;
    return options[pick.value] ?? null;
  },
};

/** Picks the turn's charge (or none) once the swarm orders are chosen. */
export type ChargeBot = (
  battle: BattleState,
  orders: readonly Order[],
) => ChargeOrder | null;

/**
 * The legal charge use that removes the biggest threat: size, plus 2 if sealed, plus 2 if its
 * spread or spore is about to land; a carried load scores 1 + the swarm's load. Strong charges
 * prefer sealed targets. Ties keep chargeOrderTargets order.
 */
function bestChargeOrder(
  battle: BattleState,
  orders: readonly Order[],
): ChargeOrder | null {
  const marks = telegraph(battle, orders);
  const score = (order: ChargeOrder): number => {
    if (order.target === "load") {
      const s = battle.swarms.find((q) => q.id === order.swarmId) as Swarm;
      return 1 + s.load.length;
    }
    const p = battle.germs.find((q) => q.id === order.germId) as Germ;
    const m = marks.find((q) => q.germId === p.id);
    const landing =
      m?.to && !m.blockedBy && !m.cancelledBy && !m.cancelledByBite ? 2 : 0;
    const sealed = wallOf(p) === "sealed" ? 2 : 0;
    const waste = order.charge === "strong" && !sealed ? -1 : 0;
    return p.size + sealed + landing + waste;
  };
  let best: ChargeOrder | null = null;
  for (const charge of availableCharges(battle)) {
    for (const { order } of chargeOrderTargets(battle, orders, charge)) {
      if (!best || score(order) > score(best)) best = order;
    }
  }
  return best;
}

export const CHARGE_BOTS: Record<string, ChargeBot> = {
  /** Never spends a charge. */
  none: () => null,
  /** Spends a charge every turn it can, on the biggest threat. */
  eager: bestChargeOrder,
};

/** A whole turn's choices: every swarm's order and the charge order (or none). */
export interface PlannedTurn {
  readonly orders: readonly Order[];
  readonly charge: ChargeOrder | null;
}

/**
 * Chooses a whole turn at once, so a planner can weigh the swarms' orders together. The turn it
 * returns must be legal: playBattle resolves it as given and throws on an illegal one. `rng` is the
 * players' own random stream, seeded by playBattle and separate from the battle's rolls.
 */
export interface TurnPlanner {
  readonly planTurn: (
    battle: BattleState,
    rng: { state: RngState },
  ) => PlannedTurn;
  /**
   * Where the swarms go when the battle opens in its placement stage (one vessel each, in swarm
   * order); it must be a placement with no problems. Omitted = nearestPlacement.
   */
  readonly place?: (battle: BattleState) => Placement;
}

/**
 * A per-swarm bot and a charge bot as a planner: each swarm in swarm order, seeing the orders
 * already kept, with any order that would make the turn illegal dropped; then the charge bot,
 * whose order is dropped if illegal.
 */
export function planFromBots(
  bot: Bot,
  chargeBot: ChargeBot = CHARGE_BOTS.none,
): TurnPlanner {
  return {
    planTurn: (battle, rng) => {
      let orders: Order[] = [];
      for (const swarm of battle.swarms) {
        const order = bot({ battle, swarm, orders, rng });
        if (!order) continue;
        const next = [...orders, order];
        if (orderProblems(battle, next).length === 0) orders = next;
      }
      const charge = chargeBot(battle, orders);
      return {
        orders,
        charge:
          charge && turnProblems(battle, orders, charge).length === 0
            ? charge
            : null,
      };
    },
  };
}

/**
 * The per-swarm bots' placement (#94): the open vessels nearest the visible germs, each scored by
 * its steps to the nearest one (ties in the settings' order), the closest PARAMS.swarmCount taken
 * in that order, so the first swarm gets the closest.
 */
export function nearestPlacement(battle: BattleState): Placement {
  const germs = visible(battle);
  const steps = (v: Coord) =>
    germs.length === 0 ? 0 : Math.min(...germs.map((p) => distance(v, p.at)));
  return openVessels(battle)
    .map((v, i) => ({ v, i, d: steps(v) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, PARAMS.swarmCount)
    .map((x) => x.v);
}

/**
 * Plays a battle to the end and grades it, with either a planner or a per-swarm `bot` plus a
 * `chargeBot` (none by default), placing the swarms first when the battle opens in its placement
 * stage (the planner's place, else nearestPlacement). `seed` drives the random stream only.
 */
export function playBattle(
  planner: TurnPlanner,
  start: BattleState,
  seed: number,
): { outcome: BattleOutcome; final: BattleState };
export function playBattle(
  bot: Bot,
  start: BattleState,
  seed: number,
  chargeBot?: ChargeBot,
): { outcome: BattleOutcome; final: BattleState };
export function playBattle(
  player: Bot | TurnPlanner,
  start: BattleState,
  seed: number,
  chargeBot: ChargeBot = CHARGE_BOTS.none,
): { outcome: BattleOutcome; final: BattleState } {
  const planner =
    typeof player === "function" ? planFromBots(player, chargeBot) : player;
  let battle = start;
  if (battle.placing)
    battle = placeSwarms(
      battle,
      (planner.place ?? nearestPlacement)(battle),
    ).state;
  const rng = { state: rngFromSeed(seed * 7919 + 1) };
  while (!battleStatus(battle).over) {
    const { orders, charge } = planner.planTurn(battle, rng);
    battle = resolveTurn(battle, orders, charge).state;
  }
  return { outcome: gradeOutcome(battle), final: battle };
}
