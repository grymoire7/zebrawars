import { isAdjacent, sameCoord } from "../board";
import { swarmName } from "../names";
import { PARAMS } from "../params";
import type {
  BattleState,
  Coord,
  Placement,
  SimEvent,
  Swarm,
  SwarmId,
} from "../types";
import { freshSwarm, swarmIdAt } from "./setup";

const xy = (c: Coord) => `${c.x},${c.y}`;

/** What can be wrong with a placement, as placementProblems words it. */
export const PLACEMENT_PROBLEM = {
  notPlacing: "the battle is not in its placement stage",
  missing: (id: SwarmId) => `${swarmName(id)} is not placed`,
  notVessel: (id: SwarmId, at: Coord) =>
    `${swarmName(id)}: ${xy(at)} is not a vessel`,
  shared: (id: SwarmId, at: Coord) =>
    `${swarmName(id)}: another swarm is on the vessel at ${xy(at)}`,
  taken: (id: SwarmId, at: Coord) =>
    `${swarmName(id)}: something stands on the vessel at ${xy(at)}`,
} as const;

/** Something already stands on this tile at the start: a germ or a granuloma. */
export function vesselTaken(battle: BattleState, at: Coord): boolean {
  return (
    battle.germs.some((p) => sameCoord(p.at, at)) ||
    battle.granulomas.some((g) => sameCoord(g.at, at))
  );
}

/** The battle's vessels no germ or granuloma stands on, in the settings' order. */
export function openVessels(battle: BattleState): Coord[] {
  return (battle.settings.vessels ?? []).filter((v) => !vesselTaken(battle, v));
}

/**
 * Every reason placeSwarms would refuse `placement` (one tile per swarm, in swarm order), the way
 * orderProblems words a turn's: a swarm not placed (a null or a short list), a tile that is not
 * one of the battle's vessels, a vessel another swarm took first, or one a germ stands on. Empty
 * means turn 1 may start. A battle past its placement stage has nothing to place.
 */
export function placementProblems(
  battle: BattleState,
  placement: Placement,
): string[] {
  const vessels = battle.settings.vessels;
  if (!battle.placing || !vessels) return [PLACEMENT_PROBLEM.notPlacing];
  const problems: string[] = [];
  for (let i = 0; i < PARAMS.swarmCount; i++) {
    const id = swarmIdAt(i);
    const at = placement[i] ?? null;
    if (!at) problems.push(PLACEMENT_PROBLEM.missing(id));
    else if (!vessels.some((v) => sameCoord(v, at)))
      problems.push(PLACEMENT_PROBLEM.notVessel(id, at));
    else if (placement.slice(0, i).some((u) => u && sameCoord(u, at)))
      problems.push(PLACEMENT_PROBLEM.shared(id, at));
    else if (vesselTaken(battle, at))
      problems.push(PLACEMENT_PROBLEM.taken(id, at));
  }
  return problems;
}

/** The swarms a placement puts on the board, unplaced ones left out (previews show these). */
export function placedSwarms(placement: Placement): Swarm[] {
  return placement.flatMap((at, i) => (at ? [freshSwarm(i, at)] : []));
}

/**
 * Ends the placement stage: each swarm goes on its vessel, free and unloaded, and turn 1 can
 * start. Rolls nothing, so the battle's dice and telegraph are the same whatever is placed. A
 * hidden germ next to a placed swarm is revealed, as a step beside it would (Revealed, credited to
 * the swarm beside it); it was hidden when the turn-1 telegraph was rolled, so it
 * does nothing on turn 1. Throws, listing every problem, unless placementProblems finds none.
 */
export function placeSwarms(
  battle: BattleState,
  placement: Placement,
): { state: BattleState; events: SimEvent[] } {
  const problems = placementProblems(battle, placement);
  if (problems.length > 0)
    throw new Error(`invalid placement: ${problems.join("; ")}`);
  const swarms = placedSwarms(placement);
  const events: SimEvent[] = [];
  const germs = battle.germs.map((p) => {
    const by = p.hidden && swarms.find((s) => isAdjacent(s.at, p.at));
    if (!by) return p;
    events.push({
      type: "Revealed",
      germId: p.id,
      at: p.at,
      kind: p.kind,
      size: p.size,
      swarmId: by.id,
    });
    return { ...p, hidden: false };
  });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { placing, ...rest } = battle;
  return { state: { ...rest, swarms, germs }, events };
}
