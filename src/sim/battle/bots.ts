import { distance, sameCoord } from "../board";
import { PARAMS } from "../params";
import { wallOf } from "../germs";
import { rngFromSeed, rngInt, type RngState } from "../rng";
import type {
  BattleOutcome,
  BattleState,
  Coord,
  Order,
  Germ,
  ChargeOrder,
  Swarm,
} from "../types";
import { telegraph } from "./intents";
import {
  engulfTargets,
  moveOptions,
  needsLoadSlot,
  orderProblems,
} from "./orders";
import { battleStatus, gradeOutcome } from "./outcome";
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

/** Where a swarm will stand once `orders` resolve. */
function endOf(s: Swarm, orders: readonly Order[]): Coord {
  const o = orders.find((q) => q.swarmId === s.id);
  if (o?.type === "move") return o.to;
  if (o?.type === "engulf" && o.from) return o.from;
  return s.at;
}

/**
 * The legal move that gets closest to `goal`; null if none gets closer than where it stands. With
 * `avoidCrowd`, tiles touching another swarm's end tile are skipped.
 */
function toward(t: BotTurn, goal: Coord, avoidCrowd = false): Order | null {
  const ends = t.battle.swarms
    .filter((s) => s.id !== t.swarm.id)
    .map((s) => endOf(s, t.orders));
  const crowded = (c: Coord) =>
    avoidCrowd &&
    ends.some((e) => Math.abs(e.x - c.x) <= 1 && Math.abs(e.y - c.y) <= 1);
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

const wallOff = (t: BotTurn): Order => ({
  type: "wallOff",
  swarmId: t.swarm.id,
});

function carefulPlay(t: BotTurn, leave: (p: Germ) => boolean): Order | null {
  if (t.swarm.busyTurns > 0) return null;
  const leaky = engulfIf(t, (p) => wallOf(p) === "leaky");
  if (leaky) return leaky;
  const reach = moveOptions(t.battle, t.swarm.id, t.orders);
  const block = landingTargets(t, leave).find((to) =>
    reach.some((r) => sameCoord(r.at, to)),
  );
  if (block) return { type: "move", swarmId: t.swarm.id, to: block };
  if (full(t.swarm)) return wallOff(t);
  const sealed = engulfIf(t, (p) => t.swarm.load.length === 0 && !leave(p));
  if (sealed) return sealed;
  const goal = nearest(
    t.swarm.at,
    visible(t.battle).filter((p) => canTake(t)(p) && !leave(p)),
  );
  // With the fight kept open by what is swallowed, a loaded swarm with no leaky germ left to
  // chase would just sit heating its tile: wall the load off.
  if (
    t.swarm.load.length > 0 &&
    !visible(t.battle).some((p) => wallOf(p) === "leaky")
  )
    return wallOff(t);
  return towardSpaced(t, goal);
}

export const BOTS: Record<string, Bot> = {
  /** Never orders anything. */
  hold: () => null,

  /** Engulfs anything it can reach, else walks to the nearest germ it could take. */
  engulfAll: (t) =>
    engulfIf(t, canTake(t)) ??
    toward(
      t,
      nearest(t.swarm.at, visible(t.battle).filter(canTake(t)))?.at ??
        t.swarm.at,
    ),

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
   * A careful player: kill leaky, stand on any spread or spore about to land, take a sealed one
   * only with an empty swarm, wall off a full swarm, and keep swarms apart when just walking.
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
 * Plays a battle to the end and grades it, with either a planner or a per-swarm `bot` plus a
 * `chargeBot` (none by default). `seed` drives the random stream only.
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
  const rng = { state: rngFromSeed(seed * 7919 + 1) };
  while (!battleStatus(battle).over) {
    const { orders, charge } = planner.planTurn(battle, rng);
    battle = resolveTurn(battle, orders, charge).state;
  }
  return { outcome: gradeOutcome(battle), final: battle };
}
