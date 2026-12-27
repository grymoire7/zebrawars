import { telegraph } from "../sim/battle/intents";
import {
  placedSwarms,
  placementProblems,
  placeSwarms,
} from "../sim/battle/placement";
import type {
  BattleState,
  Coord,
  Placement,
  SimEvent,
  SwarmId,
} from "../sim/types";
import { swarmByNumber } from "./controller";
import {
  entityAt,
  infoFor,
  placementStatuses,
  sameRef,
  type InfoRef,
} from "./info";
import { readingOrder } from "./boardCursor";
import {
  emptyPlacement,
  freeVessels,
  placementIds,
  tapPlacement,
} from "./placementModel";
import type { StageControls } from "./stageControls";

/** The placement stage (#89): the swarms go on vessels before turn 1. */
export interface PlacementController extends StageControls {
  /** The board while placing: the battle with the swarms placed so far (nothing revealed yet). */
  displayState(): BattleState;
  /** The vessels to highlight. */
  vessels(): readonly Coord[];
  /** Where each swarm is placed so far, in swarm order (null = not yet). */
  placement(): Placement;
  /** Every swarm is on a free vessel: Place may go ahead. */
  canPlace(): boolean;
  /**
   * Place: the swarms go on their vessels (sim placeSwarms) and the placed battle is returned, with
   * the germs it revealed. Null, with problems() set, if the placement is not ready.
   */
  place(): { state: BattleState; events: readonly SimEvent[] } | null;
}

export function createPlacementController(
  battle: BattleState,
  onChange: (c: PlacementController) => void,
): PlacementController {
  let placement: Placement = emptyPlacement();
  let selected: SwarmId | null = null;
  let problems: readonly string[] = [];
  let hovered: Coord | null = null;
  let inspected: InfoRef | null = null;
  let said = "";
  // The battle with the swarms placed so far, rebuilt on each change.
  let preview: BattleState | null = null;
  const shown = (): BattleState =>
    (preview ??= { ...battle, swarms: placedSwarms(placement) });
  const hoverRef = () => (hovered ? entityAt(shown(), hovered) : null);
  const changed = () => {
    problems = [];
    onChange(c);
  };
  const c: PlacementController = {
    state: () => battle,
    displayState: shown,
    marks: () => telegraph(shown(), [], null),
    statuses: () =>
      placementStatuses(
        placementIds(),
        (id) => shown().swarms.some((s) => s.id === id),
        selected,
      ),
    selected: () => selected,
    info() {
      const ref =
        hoverRef() ??
        inspected ??
        (selected ? { kind: "swarm" as const, id: selected } : null);
      return ref ? infoFor(shown(), c.marks(), ref) : null;
    },
    problems: () => problems,
    select(id) {
      selected = id;
      changed();
    },
    pickNumber(n) {
      const id = swarmByNumber(placementIds(), n);
      if (!id) return;
      selected = id;
      changed();
    },
    tap(at) {
      const r = tapPlacement(battle, { placement, selected }, at);
      placement = r.ui.placement;
      selected = r.ui.selected;
      preview = null;
      if (r.said) said = r.said;
      inspected = at ? entityAt(shown(), at) : null;
      changed();
    },
    usefulTiles: () => readingOrder(freeVessels(battle, placement)),
    hovered: () => hovered,
    hover(at) {
      const before = hoverRef();
      hovered = at;
      if (!sameRef(hoverRef(), before)) onChange(c);
    },
    vessels: () => battle.settings.vessels ?? [],
    placement: () => placement,
    canPlace: () => placementProblems(battle, placement).length === 0,
    place() {
      const found = placementProblems(battle, placement);
      if (found.length > 0) {
        problems = found;
        onChange(c);
        return null;
      }
      return placeSwarms(battle, placement);
    },
    announcement: () => said,
  };
  return c;
}
