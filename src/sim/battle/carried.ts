import { neighbors, sameCoord, tileId } from "../board";
import { rngInt, rngNext, type RngState } from "../rng";
import type {
  BattleSettings,
  BattleState,
  Contained,
  Germ,
  Granuloma,
  LoadedGerm,
  SimEvent,
  Swarm,
  TileId,
} from "../types";

// The carried rules (#112): a swallowed sealed germ that a swarm keeps carrying can break out,
// and the body walls the load off on its own once it has been carried long enough. The settings'
// CarriedRules turn each rule up, down or off (ADR 0001).

/** Whether either carried rule is on. Off, no load ever gets carriedTurns or a breakout mark. */
export const carriedRulesOn = (settings: BattleSettings): boolean =>
  settings.carried.breakoutChance > 0 ||
  settings.carried.autoWallAfter !== null;

/** A load as a granuloma or a reservoir holds it: kind and size only. */
export const sealedContents = (load: readonly LoadedGerm[]): Contained[] =>
  load.map(({ kind, size }) => ({ kind, size }));

/**
 * Counts one more carried turn for every germ that was in its swarm's load before the turn and is
 * still there after it (kill rolls and charges keep the germs they spare as they are). Germs
 * loaded this turn stay at 0 (no carriedTurns). With the rules off it changes nothing.
 */
export function ageLoads(before: BattleState, after: BattleState): BattleState {
  if (!carriedRulesOn(after.settings)) return after;
  return mapLoads(after, (g, s) =>
    before.swarms.find((b) => b.id === s.id)?.load.includes(g)
      ? { ...g, carriedTurns: (g.carriedTurns ?? 0) + 1 }
      : g,
  );
}

/** Drops every breakout mark left in a load: each is spent in the resolve it was rolled for. */
export function spendBreakoutMarks(battle: BattleState): BattleState {
  if (!battle.swarms.some((s) => s.load.some((g) => g.breakout))) return battle;
  return mapLoads(battle, (g) => (g.breakout ? withoutMark(g) : g));
}

/** The germ without its breakout mark. */
export function withoutMark(g: LoadedGerm): LoadedGerm {
  const rest = { ...g };
  delete (rest as { breakout?: unknown }).breakout;
  return rest;
}

function mapLoads(
  battle: BattleState,
  f: (g: LoadedGerm, s: Swarm) => LoadedGerm,
): BattleState {
  return {
    ...battle,
    swarms: battle.swarms.map((s) =>
      s.load.length === 0 ? s : { ...s, load: s.load.map((g) => f(g, s)) },
    ),
  };
}

/**
 * Whether the body walls `swarm`'s load off at the end of the coming resolve (bodyWallsOff), unless
 * a charge or the kill rolls finish the germs that are due first: one of them has been carried one
 * turn short of `autoWallAfter`. The board shows it one turn ahead.
 */
export function bodyWallsOffNow(battle: BattleState, swarm: Swarm): boolean {
  return loadDue(battle, swarm, 1);
}

/** Whether the body walls off any swarm's load at the end of the coming resolve (bodyWallsOffNow). */
export function anyWallsOffNow(battle: BattleState): boolean {
  return battle.swarms.some((s) => bodyWallsOffNow(battle, s));
}

/** Whether a germ in `swarm`'s load reaches `autoWallAfter` carried turns after `ahead` more resolves. */
function loadDue(battle: BattleState, swarm: Swarm, ahead: number): boolean {
  const after = battle.settings.carried.autoWallAfter;
  return (
    after !== null &&
    swarm.load.some((g) => (g.carriedTurns ?? 0) + ahead >= after)
  );
}

/**
 * The body walls off (#112): once a germ in a swarm's load has been carried `autoWallAfter` turns
 * (after this turn's ageLoads), the whole load becomes a granuloma on the swarm's tile, as the
 * wall-off order makes one (Walled with byBody; settleBusyTurns makes the swarm busy). A swarm
 * already standing on a granuloma adds its load to it. It runs before the breakouts, so a breakout
 * due the same turn is sealed in.
 */
export function bodyWallsOff(battle: BattleState): {
  state: BattleState;
  events: SimEvent[];
} {
  const due = (s: Swarm) => loadDue(battle, s, 0);
  if (!battle.swarms.some(due)) return { state: battle, events: [] };
  const events: SimEvent[] = [];
  const granulomas: Granuloma[] = [...battle.granulomas];
  let nextId = battle.nextId;
  const swarms = battle.swarms.map((s): Swarm => {
    if (!due(s)) return s;
    const contents = sealedContents(s.load);
    const i = granulomas.findIndex((g) => sameCoord(g.at, s.at));
    let granulomaId: string;
    if (i >= 0) {
      const g = granulomas[i];
      granulomas[i] = { ...g, contents: [...g.contents, ...contents] };
      granulomaId = g.id;
    } else {
      granulomaId = `g${nextId++}`;
      granulomas.push({ id: granulomaId, at: s.at, contents });
    }
    events.push({
      type: "Walled",
      swarmId: s.id,
      granulomaId,
      at: s.at,
      byBody: true,
    });
    return { ...s, load: [] };
  });
  return { state: { ...battle, swarms, granulomas, nextId }, events };
}

/**
 * Plays the breakout marks still in the loads, in swarm then load order, once walling off, the
 * charge and the kill rolls have had their say (a germ they removed took its mark with it). A
 * swarm standing on the marked tile blocks it (BreakoutBlocked) and the germ stays loaded, as does
 * one whose tile now holds a germ or a granuloma; otherwise the germ lands there as a visible
 * germ of its carried size and leaves the load (BrokeOut).
 */
export function runBreakouts(battle: BattleState): {
  state: BattleState;
  events: SimEvent[];
} {
  if (!battle.swarms.some((s) => s.load.some((g) => g.breakout)))
    return { state: battle, events: [] };
  const events: SimEvent[] = [];
  const germs: Germ[] = [...battle.germs];
  let nextId = battle.nextId;
  const swarms = battle.swarms.map((s): Swarm => {
    const load = s.load.filter((g) => {
      const to = g.breakout;
      if (!to) return true;
      const blocker = battle.swarms.find((o) => sameCoord(o.at, to));
      if (blocker) {
        events.push({
          type: "BreakoutBlocked",
          swarmId: s.id,
          at: to,
          blockedBy: blocker.id,
        });
        return true;
      }
      if (
        germs.some((p) => sameCoord(p.at, to)) ||
        battle.granulomas.some((q) => sameCoord(q.at, to))
      )
        return true;
      const germId = `p${nextId++}`;
      germs.push({
        id: germId,
        kind: g.kind,
        size: g.size,
        at: to,
        hidden: false,
      });
      events.push({
        type: "BrokeOut",
        swarmId: s.id,
        germId,
        kind: g.kind,
        size: g.size,
        from: s.at,
        to,
      });
      return false;
    });
    return load.length === s.load.length ? s : { ...s, load };
  });
  return { state: { ...battle, swarms, germs, nextId }, events };
}

/**
 * Rolls the breakout marks for the coming resolve from `rng` (the intents stream), in swarm then
 * load order: each germ carried `breakoutAfter`+ turns rolls `breakoutChance`, and a hit marks one
 * of the swarm's neighbours (N, E, S, W) that `taken` leaves free, rolled, then takes it. A hit with
 * no free neighbour marks nothing. No roll is made for a germ that can't break out, so with the
 * rules off the stream is untouched.
 */
export function rollBreakouts(
  battle: BattleState,
  taken: Set<TileId>,
  rng: RngState,
): { swarms: Swarm[]; rng: RngState } {
  const { breakoutAfter, breakoutChance } = battle.settings.carried;
  const swarms = battle.swarms.map((s): Swarm => {
    if (breakoutChance <= 0 || s.load.length === 0) return s;
    let marked = false;
    const load = s.load.map((g): LoadedGerm => {
      if ((g.carriedTurns ?? 0) < breakoutAfter) return g;
      const roll = rngNext(rng);
      rng = roll.rng;
      if (roll.value >= breakoutChance) return g;
      const free = neighbors(battle.board, s.at).filter(
        (c) => !taken.has(tileId(battle.board, c)),
      );
      if (free.length === 0) return g;
      const pick = rngInt(rng, free.length);
      rng = pick.rng;
      const to = free[pick.value];
      taken.add(tileId(battle.board, to));
      marked = true;
      return { ...g, breakout: to };
    });
    return marked ? { ...s, load } : s;
  });
  return { swarms, rng };
}
