import { sameCoord } from "../sim/board";
import { vesselTaken } from "../sim/battle/placement";
import { swarmIdAt } from "../sim/battle/setup";
import { swarmName } from "../sim/names";
import { PARAMS } from "../sim/params";
import type { BattleState, Coord, Placement, SwarmId } from "../sim/types";

// The placement stage's player-facing copy and tap rules (#89). The engine checks a placement
// (sim/battle/placement); this decides what a tap does while the player is still choosing.

const placementPrompt = (verb: "tap" | "choose") =>
  `Place each of your ${PARAMS.swarmCount} neutrophil swarms on one of the highlighted vessel entry points, then ${verb} Place.`;
/**
 * The battle bar's instruction while the swarms are placed (Tracy's wording, #87). The button it
 * names is PLACE_LABEL.
 */
export const PLACEMENT_PROMPT = placementPrompt("tap");
/** The same, when the last input was a key. */
export const PLACEMENT_PROMPT_KEYS = placementPrompt("choose");

/** The Key's line for the vessel picture. */
export const VESSEL_KEY_TEXT =
  "Double red ring: a vessel entry point, where a swarm can enter";

/**
 * The main button's label during placement: it puts the swarms on their vessels, and turn 1 is
 * then planned and played with Play Turn.
 */
export const PLACE_LABEL = "Place";

/**
 * The Key's explanation of placement while the swarms are placed (#90). `moveRange` is the battle
 * settings' move range.
 */
export const placementKeyText = (moveRange: number): string =>
  `Neutrophils leave the blood through the walls of small vessels, so your swarms enter the fight at vessel entry points. Tap a vessel to place a swarm there, one swarm per vessel, and tap a placed swarm to pick it back up. Then tap ${PLACE_LABEL}. Where they enter matters: a swarm moves up to ${moveRange} tiles a turn.`;

/** The Key's line once a placed fight is on (#90): the vessels are no longer shown. */
export const ENTERED_AT_VESSELS_KEY_TEXT =
  "Your swarms came in at vessel entry points: neutrophils leave the blood through the walls of small vessels.";

const xy = (c: Coord) => `${c.x},${c.y}`;

/** Announced when a swarm goes on a vessel. */
export const placedLine = (id: SwarmId, at: Coord): string =>
  `${swarmName(id)} placed on the vessel at ${xy(at)}.`;
/** Announced when a placed swarm is taken back off its vessel. */
export const pickedUpLine = (id: SwarmId, at: Coord): string =>
  `${swarmName(id)} picked up from the vessel at ${xy(at)}.`;

/** Beside Play while swarms are still to place; "" once every swarm is on a vessel. */
export function placementHint(left: number): string {
  if (left <= 0) return "";
  return `(${left} ${left === 1 ? "swarm" : "swarms"} to place)`;
}

/** Nothing placed yet: one empty slot per swarm. */
export const emptyPlacement = (): (Coord | null)[] =>
  Array.from({ length: PARAMS.swarmCount }, () => null);

/** Every swarm id, placed or not, in swarm order. */
export const placementIds = (): SwarmId[] =>
  Array.from({ length: PARAMS.swarmCount }, (_, i) => swarmIdAt(i));

/** Swarms not on a vessel yet. */
export const unplacedCount = (placement: Placement): number =>
  placementIds().filter((_, i) => !placement[i]).length;

/** The swarm on `at` in this placement, or null. */
export function placedAt(placement: Placement, at: Coord): SwarmId | null {
  const i = placement.findIndex((c) => c !== null && sameCoord(c, at));
  return i < 0 ? null : swarmIdAt(i);
}

/** A vessel nothing stands on: no placed swarm, germ or granuloma. */
function freeVessel(
  battle: BattleState,
  placement: Placement,
  at: Coord,
): boolean {
  return (
    (battle.settings.vessels ?? []).some((v) => sameCoord(v, at)) &&
    placedAt(placement, at) === null &&
    !vesselTaken(battle, at)
  );
}

export interface PlacementUi {
  readonly placement: Placement;
  readonly selected: SwarmId | null;
}

/**
 * What a tap does while the swarms are placed, and the line to announce (null for none):
 * - a placed swarm: pick it back up, and select it so the next vessel tap puts it there;
 * - a free vessel: put the selected swarm there (moving it if it was placed), else the next
 *   unplaced one in swarm order; nothing once every swarm is placed and none is selected;
 * - anything else (or off the board): deselect.
 * One swarm per vessel: a vessel with a swarm on it is never free, so a tap picks that one up.
 */
export function tapPlacement(
  battle: BattleState,
  ui: PlacementUi,
  at: Coord | null,
): { ui: PlacementUi; said: string | null } {
  const none = { ui: { ...ui, selected: null }, said: null };
  if (!at) return none;
  const here = placedAt(ui.placement, at);
  const ids = placementIds();
  const set = (i: number, c: Coord | null) =>
    ids.map((_, k) => (k === i ? c : (ui.placement[k] ?? null)));
  if (here) {
    return {
      ui: { placement: set(ids.indexOf(here), null), selected: here },
      said: pickedUpLine(here, at),
    };
  }
  if (!freeVessel(battle, ui.placement, at)) return none;
  const i = ui.selected
    ? ids.indexOf(ui.selected)
    : ids.findIndex((_, k) => !ui.placement[k]);
  if (i < 0) return none;
  return {
    ui: { placement: set(i, at), selected: null },
    said: placedLine(ids[i]!, at),
  };
}
