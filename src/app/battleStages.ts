import type { Speed } from "../render/playback";
import type { BattleState, SimEvent } from "../sim/types";
import { createController, describeEvent, type Controller } from "./controller";
import {
  createPlacementController,
  type PlacementController,
} from "./placementController";
import type { StageControls } from "./stageControls";

/** "place": the swarms go on vessels before turn 1 (#89); "battle": the fight itself. */
export type Stage = "place" | "battle";

/**
 * A fight's stages (#96): placement, when the battle has vessels, then the fight. Each stage has
 * its own controller; the battle controller starts from the placed battle once Place commits.
 */
export interface BattleStages {
  stage(): Stage;
  /** The placement controller while the swarms are placed, else null. */
  placement(): PlacementController | null;
  /** The battle controller once the fight is on, else null. */
  battle(): Controller | null;
  /** The controller of the stage that is on. */
  active(): StageControls;
  /**
   * Place: the swarms go on their vessels and the battle controller takes over. False, with the
   * placement's problems set, if the placement is not ready (or the fight is already on).
   */
  place(): boolean;
  /** Reloads the fight from its start: back to placement if it has one. Speed is kept. */
  reset(): void;
  /**
   * The last placement change for screen readers; after Place, what Place revealed (else the last
   * placement line). "" before any.
   */
  announcement(): string;
  /** Playback speed: the fight's, else the one it will start with. */
  speed(): Speed;
  reducedMotion(): boolean;
  setReducedMotion(on: boolean): void;
}

export function createBattleStages(
  load: () => BattleState,
  onChange: () => void,
  options: { reducedMotion?: boolean; walls?: boolean } = {},
): BattleStages {
  let reduced = options.reducedMotion ?? false;
  let speed: Speed = 1;
  let placer: PlacementController | null = null;
  let battle: Controller | null = null;
  let said = "";
  const notify = () => onChange();
  const fight = (start: BattleState, events: readonly SimEvent[] = []) =>
    createController(() => start, notify, {
      reducedMotion: reduced,
      walls: options.walls,
      speed,
      events,
    });
  const begin = () => {
    const start = load();
    said = "";
    if (start.placing) {
      placer = createPlacementController(start, notify);
      battle = null;
    } else {
      placer = null;
      battle = fight(start);
    }
  };
  begin();
  const s: BattleStages = {
    stage: () => (placer ? "place" : "battle"),
    placement: () => placer,
    battle: () => battle,
    active: () => (placer ?? battle)!,
    place() {
      const r = placer?.place();
      if (!placer || !r) return false;
      // A germ found beside a vessel is the one thing Place changes on the board: say so.
      said =
        r.events.length > 0
          ? r.events.map(describeEvent).join(". ")
          : placer.announcement();
      const pointer = placer.hovered();
      placer = null;
      battle = fight(r.state, r.events);
      // The pointer has not moved: the info card goes on showing what it is over.
      battle.hover(pointer);
      notify();
      return true;
    },
    reset() {
      speed = battle?.speed() ?? speed;
      begin();
      notify();
    },
    announcement: () => (placer ? placer.announcement() : said),
    speed: () => battle?.speed() ?? speed,
    reducedMotion: () => reduced,
    setReducedMotion(on) {
      reduced = on;
      if (battle) battle.setReducedMotion(on);
      else notify();
    },
  };
  return s;
}
