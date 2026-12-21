import { distance } from "../board";
import { PARAMS } from "../params";
import type {
  BattleState,
  ChargeOrder,
  Coord,
  Order,
  Placement,
  Swarm,
} from "../types";
import { CHARGE_BOTS, type PlannedTurn, type TurnPlanner } from "./bots";
import { openVessels, placeSwarms } from "./placement";
import { engulfTargets, moveOptions, orderProblems } from "./orders";
import { chargeOrderProblem } from "./chargeOrder";
import { foreseeTurn } from "./resolve";

// The lookahead player: a turn planner that picks every swarm's order together, one turn ahead,
// so the balance suites can measure what a strong player can do. It must not peek: it scores the
// foreseen turn (foreseeTurn), never the real one, so no hidden roll or hidden germ can steer it.

/**
 * How good the state after a turn looks; higher is better. The weights come from the spike (#67):
 * a point of tissue outweighs any one germ, and a germ outweighs the distance to it.
 */
function score(after: BattleState, before: BattleState): number {
  const visible = after.germs.filter((g) => !g.hidden);
  const free = after.swarms.filter((s) => s.busyTurns === 0);
  // How far the nearest swarm free next turn is; far when none is.
  const reach = (at: Coord) =>
    free.length === 0 ? 12 : Math.min(...free.map((s) => distance(s.at, at)));
  let v = -30 * (before.tissueHealth - after.tissueHealth);
  for (const g of visible) {
    v -= 12 + 4 * g.size;
    // A germ of size 2 or more can act next turn.
    v -= (g.size >= 2 ? 1.5 : 1) * reach(g.at);
  }
  for (const a of after.arrivals) {
    if (a.turn <= after.turn + 2) v -= 0.5 * reach(a.door);
  }
  for (const s of after.swarms) v -= 3 * s.load.length;
  if (visible.length === 0 && after.arrivals.length === 0) v += 50;
  return v;
}

/** The eager charge bot's charge for these legal orders, or none if it would be illegal. */
function chargeFor(
  battle: BattleState,
  orders: readonly Order[],
): ChargeOrder | null {
  const charge = CHARGE_BOTS.eager(battle, orders);
  return charge && chargeOrderProblem(battle, orders, charge) === null
    ? charge
    : null;
}

function evaluate(battle: BattleState, orders: readonly Order[]): number {
  if (orderProblems(battle, orders).length > 0) return -Infinity;
  return score(foreseeTurn(battle, orders, chargeFor(battle, orders)), battle);
}

/** What the lookahead player may order beyond engulfs and moves. */
export interface LookaheadOptions {
  /** It may wall off a loaded swarm (default true). Off for the #112 comparison. */
  readonly wallOff?: boolean;
}

/**
 * Every legal order for `swarm` with `others` fixed: each engulf, each move, and wall off when
 * loaded (unless `wallOff` is false).
 */
function candidates(
  battle: BattleState,
  swarm: Swarm,
  others: readonly Order[],
  wallOff: boolean,
): Order[] {
  const out: Order[] = [
    ...engulfTargets(battle, swarm.id, others).map((e): Order => ({
      type: "engulf",
      swarmId: swarm.id,
      germId: e.germId,
      from: e.from,
    })),
    ...moveOptions(battle, swarm.id, others).map((r): Order => ({
      type: "move",
      swarmId: swarm.id,
      to: r.at,
    })),
  ];
  if (wallOff && swarm.load.length > 0)
    out.push({ type: "wallOff", swarmId: swarm.id });
  return out;
}

const PASSES = 2;

/**
 * Coordinate descent: each free swarm in turn tries holding and every legal order with the others
 * fixed, and keeps the best-scoring turn; `passes` passes (two). Returns the turn and its score.
 */
function bestTurn(
  battle: BattleState,
  passes = PASSES,
  wallOff = true,
): PlannedTurn & { readonly score: number } {
  const chosen = new Map<string, Order>();
  // The chosen orders in swarm order, with `swarmId`'s replaced by `o` (none for null).
  const turnWith = (swarmId: string | null, o: Order | null = null) =>
    battle.swarms.flatMap((s) => {
      const q = s.id === swarmId ? o : chosen.get(s.id);
      return q ? [q] : [];
    });
  // Trials list their orders in swarm order, so a repeated trial is scored once.
  const scores = new Map<string, number>();
  const scoreOf = (orders: readonly Order[]) => {
    const key = JSON.stringify(orders);
    let v = scores.get(key);
    if (v === undefined) {
      v = evaluate(battle, orders);
      scores.set(key, v);
    }
    return v;
  };
  let best = scoreOf([]);
  for (let pass = 0; pass < passes; pass++) {
    for (const swarm of battle.swarms) {
      if (swarm.busyTurns > 0) continue;
      const others = turnWith(swarm.id);
      for (const o of [null, ...candidates(battle, swarm, others, wallOff)]) {
        const v = scoreOf(turnWith(swarm.id, o));
        if (v <= best) continue;
        best = v;
        if (o) chosen.set(swarm.id, o);
        else chosen.delete(swarm.id);
      }
    }
  }
  const orders = turnWith(null); // just the chosen orders
  return { orders, charge: chargeFor(battle, orders), score: best };
}

/** Every way to pick `k` of `vessels`, each in the vessels' order. */
function combinations(vessels: readonly Coord[], k: number): Coord[][] {
  if (k === 0) return [[]];
  return vessels.flatMap((v, i) =>
    combinations(vessels.slice(i + 1), k - 1).map((rest) => [v, ...rest]),
  );
}

/**
 * Scores every way to pick PARAMS.swarmCount open vessels (ten ways to pick three of five) by its
 * foreseen first turn, the best turn one pass of the descent finds from it, and keeps the best;
 * ties keep the first in vessel order (#94). One pass, not planTurn's two: the #94 survey measured
 * the same outcomes with either, and placement is most of the lookahead player's time. It places
 * on the board as the player sees it: hidden germs are left out, so a placement beside one never
 * reveals it to the score.
 */
function place(battle: BattleState, wallOff: boolean): Placement {
  const seen = { ...battle, germs: battle.germs.filter((p) => !p.hidden) };
  let best: Placement = [];
  let bestScore = -Infinity;
  for (const placement of combinations(
    openVessels(battle),
    PARAMS.swarmCount,
  )) {
    const { score } = bestTurn(placeSwarms(seen, placement).state, 1, wallOff);
    if (score > bestScore) {
      best = placement;
      bestScore = score;
    }
  }
  return best;
}

/** A lookahead player with `options`. It ignores the players' random stream. */
export function makeLookahead({
  wallOff = true,
}: LookaheadOptions = {}): TurnPlanner {
  return {
    planTurn: (battle) => {
      const { orders, charge } = bestTurn(battle, PASSES, wallOff);
      return { orders, charge };
    },
    place: (battle) => place(battle, wallOff),
  };
}

/** The lookahead player. It ignores the players' random stream. */
export const lookahead: TurnPlanner = makeLookahead();
