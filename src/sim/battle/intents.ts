import {
  allCoords,
  compareCoords,
  distance,
  inBounds,
  neighbors,
  sameCoord,
  tileId,
} from "../board";
import { PARAMS } from "../params";
import { germKind, type GermKindId } from "../germs";
import { rngInt, rngNext, type RngState } from "../rng";
import type {
  BattleState,
  ChargeKind,
  Coord,
  Intent,
  Order,
  Germ,
  GermId,
  ChargeOrder,
  SwarmId,
  TileId,
} from "../types";
import {
  applyMoves,
  biteCancels,
  canActAt,
  engulfsByGerm,
  isBigGerm,
} from "./orders";
import { chargeOrderProblem } from "./chargeOrder";
import { rollBreakouts } from "./carried";

/**
 * Tiles a spread or spore may target right now: in bounds and holding no germ (hidden ones
 * included) or granuloma, and not the door of an arrival due this turn or the next (a spread landing there would block it). Swarm tiles stay legal; a
 * swarm there blocks the action at resolve.
 */
export function landingBlockers(battle: BattleState): Set<TileId> {
  const { board } = battle;
  return new Set([
    ...battle.germs.map((p) => tileId(board, p.at)),
    ...battle.granulomas.map((g) => tileId(board, g.at)),
    ...battle.arrivals
      .filter((a) => a.turn <= battle.turn + 1)
      .map((a) => tileId(board, a.door)),
  ]);
}

/** Candidate targets, row-major (spread: N, E, S, W) so a rolled index always means the same tile. */
function targetsFor(
  battle: BattleState,
  p: Germ,
  taken: ReadonlySet<TileId>,
): Coord[] {
  const { board } = battle;
  const free = (c: Coord) => inBounds(board, c) && !taken.has(tileId(board, c));
  if (!germKind(p.kind).canSpore) return neighbors(board, p.at).filter(free);
  const { sporeMinDistance, sporeMaxDistance } = PARAMS.intents[p.kind];
  return allCoords(board)
    .filter((c) => {
      const d = distance(p.at, c);
      return d >= sporeMinDistance && d <= sporeMaxDistance && free(c);
    })
    .sort(compareCoords);
}

/** The chance a visible germ stalls each turn under `glow` (0..1). Always under 1. */
export function stallChance(glow: number): number {
  return Math.min(1, Math.max(0, glow)) * PARAMS.meds.glowStallChance;
}

/**
 * The stall roll comes first and is always made, so the same seed lines up across med levels: a
 * germ that stalls at a weaker glow also stalls at a stronger one on that roll.
 */
function rollIntent(
  battle: BattleState,
  p: Germ,
  taken: ReadonlySet<TileId>,
  rng: RngState,
): { intent: Intent | null; rng: RngState } {
  const stall = rngNext(rng);
  rng = stall.rng;
  if (stall.value < stallChance(battle.meds.glow)) {
    return { intent: { type: "stall", germId: p.id }, rng };
  }
  const b = PARAMS.intents[p.kind];
  const canGrow = p.size < PARAMS.maxGermSize;
  const targets = canActAt(p.kind, p.size) ? targetsFor(battle, p, taken) : [];
  let act = targets.length > 0;
  if (act && canGrow) {
    const roll = rngNext(rng);
    rng = roll.rng;
    act = roll.value < b.actChance;
  }
  if (act) {
    const pick = rngInt(rng, targets.length);
    return {
      intent: {
        type: germKind(p.kind).canSpore ? "spore" : "spread",
        germId: p.id,
        to: targets[pick.value],
        size: b.childSize,
        cost: b.actCost,
      },
      rng: pick.rng,
    };
  }
  if (!canGrow) return { intent: null, rng };
  return {
    intent: {
      type: "grow",
      germId: p.id,
      amount: Math.min(b.growAmount, PARAMS.maxGermSize - p.size),
    },
    rng,
  };
}

/**
 * Rolls the telegraph for the coming resolve from `rng.intents` only: at most one intent per
 * visible germ, in germ (id) order, then the carried germs' breakout marks (rollBreakouts, #112)
 * on tiles no intent took. Under the med glow a germ may stall instead. Each new target is taken, so no two intents share a
 * tile. A germ at max size with nowhere to go gets no intent.
 */
export function generateIntents(battle: BattleState): BattleState {
  const taken = landingBlockers(battle);
  const intents: Intent[] = [];
  let rng = battle.rng.intents;
  for (const p of battle.germs) {
    if (p.hidden) continue;
    const r = rollIntent(battle, p, taken, rng);
    rng = r.rng;
    if (!r.intent) continue;
    intents.push(r.intent);
    if (r.intent.type === "spread" || r.intent.type === "spore")
      taken.add(tileId(battle.board, r.intent.to));
  }
  const marked = rollBreakouts(battle, taken, rng);
  return {
    ...battle,
    swarms: marked.swarms,
    intents,
    rng: { ...battle.rng, intents: marked.rng },
  };
}

/** Fills the first telegraph of a freshly set-up battle. */
export function initBattle(battle: BattleState): BattleState {
  return generateIntents(battle);
}

/**
 * What the telegraph draws for one germ, or for an arrival due this turn (type "arrive":
 * `from` and `to` are both its door, `germId` is "arrive:<index>" and `kind` is set).
 */
export interface TelegraphMark {
  readonly germId: GermId;
  readonly type: Intent["type"] | "arrive";
  /** Set on arrive marks only. */
  readonly kind?: GermKindId;
  readonly from: Coord;
  /** Target tile for spread/spore, null for grow and stall. */
  readonly to: Coord | null;
  /**
   * The germ's size when the intent acts: after a pending bite (#92) that leaves the intent standing,
   * else its size now. An arrive mark's is the group's size.
   */
  readonly sizeBefore: number;
  /** The germ's size after the intent lands. */
  readonly sizeAfter: number;
  /** Size of the new germ for spread/spore, 0 for grow and stall. */
  readonly childSize: number;
  /** The swarm that will stand on the target once `orders` move, which blocks it. */
  readonly blockedBy: SwarmId | null;
  /**
   * The swarm whose pending engulf removes this germ first, so the intent will not happen.
   * The other fields still describe the intent as telegraphed.
   */
  readonly cancelledBy: SwarmId | null;
  /** The charge whose pending charge order kills this germ first, so the intent will not happen. */
  readonly cancelledByCharge: ChargeKind | null;
  /**
   * The swarm whose pending bite (#92) leaves this germ too small for its spread or spore, so the
   * intent will not happen. A bite that leaves it big enough only shrinks it (see sizeAfter).
   */
  readonly cancelledByBite: SwarmId | null;
}

/**
 * The marks to draw, as they will resolve if the turn ends with `orders` and `chargeOrder`. Uses the
 * same move, engulf and charge order validation as resolveTurn, so a preview block or cancel is real.
 * Invalid orders are ignored here. The one gap: a move that will be cut short by a hidden germ is
 * previewed in full, since showing the stop would reveal the token.
 */
export function telegraph(
  current: BattleState,
  orders: readonly Order[] = [],
  chargeOrder: ChargeOrder | null = null,
): TelegraphMark[] {
  const battle = applyMoves(current, orders, false).state;
  // A lone engulf on a big germ is a bite (#92): the germ stays, one size smaller. A pair (#93)
  // takes it whole, as one swarm takes a small germ; its lead swarm is the one that removes it.
  const engulfedBy = new Map<GermId, SwarmId>();
  const bittenBy = new Map<GermId, SwarmId>();
  const bitten = new Map<GermId, number>();
  for (const { germ, swarmIds } of engulfsByGerm(current, orders)) {
    if (!isBigGerm(current, germ) || swarmIds.length > 1) {
      engulfedBy.set(germ.id, swarmIds[0]);
      continue;
    }
    bittenBy.set(germ.id, swarmIds[0]);
    bitten.set(germ.id, germ.size - 1);
  }
  const charged =
    chargeOrder?.target === "germ" &&
    chargeOrderProblem(current, orders, chargeOrder) === null
      ? chargeOrder
      : null;
  const arrivals = battle.arrivals.flatMap((a, index): TelegraphMark[] => {
    if (a.turn > battle.turn) return [];
    const swarm = battle.swarms.find((s) => sameCoord(s.at, a.door));
    return [
      {
        germId: `arrive:${index}`,
        type: "arrive",
        kind: a.kind,
        from: a.door,
        to: a.door,
        sizeBefore: a.size,
        sizeAfter: a.size,
        childSize: a.size,
        blockedBy: swarm?.id ?? null,
        cancelledBy: null,
        cancelledByCharge: null,
        cancelledByBite: null,
      },
    ];
  });
  const marks = battle.intents.flatMap((i): TelegraphMark[] => {
    const found = battle.germs.find((q) => q.id === i.germId);
    if (!found) return [];
    const cancelledBy = engulfedBy.get(found.id) ?? null;
    const cancelledByCharge =
      charged?.germId === found.id ? charged.charge : null;
    const cancelledByBite = biteCancels(i, battle, bitten)
      ? (bittenBy.get(found.id) ?? null)
      : null;
    // A bitten germ acts from its bitten size; a cancelled mark still shows the intent as telegraphed.
    const size = cancelledByBite
      ? found.size
      : (bitten.get(found.id) ?? found.size);
    const p = { ...found, size };
    if (i.type === "grow" || i.type === "stall") {
      return [
        {
          germId: p.id,
          type: i.type,
          from: p.at,
          to: null,
          sizeBefore: p.size,
          sizeAfter: p.size + (i.type === "grow" ? i.amount : 0),
          childSize: 0,
          blockedBy: null,
          cancelledBy,
          cancelledByCharge,
          cancelledByBite,
        },
      ];
    }
    const swarm = battle.swarms.find((s) => sameCoord(s.at, i.to));
    return [
      {
        germId: p.id,
        type: i.type,
        from: p.at,
        to: i.to,
        sizeBefore: p.size,
        sizeAfter: swarm ? p.size : p.size - i.cost,
        childSize: i.size,
        blockedBy: swarm?.id ?? null,
        cancelledBy,
        cancelledByCharge,
        cancelledByBite,
      },
    ];
  });
  return [...marks, ...arrivals];
}
