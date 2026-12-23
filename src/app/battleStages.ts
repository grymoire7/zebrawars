import type { Playback, Speed } from "../render/playback";
import type { EngulfTarget } from "../sim/battle/orders";
import type { InflammationPreview } from "../sim/battle/resolve";
import type {
  BattleOutcome,
  BattleState,
  ChargeOrder,
  Coord,
  Order,
  SimEvent,
} from "../sim/types";
import {
  createController,
  type ChargeChip,
  type ChargeOrderCard,
  type Controller,
  type OddsEntry,
  type WallCard,
} from "./controller";
import { unplacedCount } from "./placementModel";
import {
  createPlacementController,
  type PlacementController,
} from "./placementController";
import type { StageControls } from "./stageControls";
import { revealAnnouncement } from "./turnAnnouncement";

/**
 * A battle's stage (GLOSSARY): "placement", the swarms go on vessels before turn 1 (#89); "turns",
 * turn 1 on.
 */
export type Stage = "placement" | "turns";

/**
 * What the battle screen reads on each refresh, from the stage that is on: the fight's parts are
 * empty (no orders, charges, playback) while the swarms are placed, and the vessels are
 * empty once the fight is on.
 */
export interface StageView {
  /** The swarms are being placed. */
  readonly placing: boolean;
  /** Swarms not on a vessel yet; 0 once the fight is on. */
  readonly unplaced: number;
  /** The vessels to highlight while placing. */
  readonly vessels: readonly Coord[];
  /** The main button may go: Place is ready, or Play Turn may be pressed. */
  readonly canEndTurn: boolean;
  readonly canSkipAhead: boolean;
  readonly canReplay: boolean;
  /** The latest turn's playback (finished ones included). */
  readonly playback: Playback | null;
  readonly over: boolean;
  readonly outcome: BattleOutcome | null;
  readonly orders: readonly Order[];
  readonly targets: readonly EngulfTarget[];
  readonly options: readonly Coord[];
  readonly dose: { targets: Coord[]; queued: Coord | null };
  readonly forecast: InflammationPreview | null;
  readonly wall: WallCard | null;
  readonly charges: ChargeChip[];
  readonly noTargets: boolean;
  readonly chargeOrder: ChargeOrder | null;
  readonly chargeOrderCard: ChargeOrderCard | null;
  readonly odds: OddsEntry[];
  /** The events of the turn played back (Controller.playedEvents), for the coach. */
  readonly playedEvents: readonly SimEvent[];
}

/**
 * A battle's stages (#96): placement, when the battle has vessels, then the turns. Each stage has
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
  /** What the screen reads from the stage that is on (StageView). */
  view(): StageView;
  /**
   * Place: the swarms go on their vessels and the battle controller takes over. False, with the
   * placement's problems set, if the placement is not ready (or the fight is already on).
   */
  place(): boolean;
  /** Reloads the fight from its start: back to placement if it has one. Speed is kept. */
  reset(): void;
  /**
   * What just happened, for screen readers: the last placement change; after Place, what Place
   * revealed (else the last placement line); then what each turn did. "" before any.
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
  const notify = () => onChange();
  const fight = (
    start: BattleState,
    events: readonly SimEvent[] = [],
    announcement = "",
  ) =>
    createController(() => start, notify, {
      reducedMotion: reduced,
      walls: options.walls,
      speed,
      events,
      announcement,
    });
  const begin = () => {
    const start = load();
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
    stage: () => (placer ? "placement" : "turns"),
    placement: () => placer,
    battle: () => battle,
    active: () => (placer ?? battle)!,
    view: () => (placer ? placingView(placer) : fightView(battle!)),
    place() {
      const r = placer?.place();
      if (!placer || !r) return false;
      // A germ found beside a vessel is the one thing Place changes on the board: say so.
      const said =
        r.events.length > 0
          ? revealAnnouncement(placer.state(), r.events)
          : placer.announcement();
      const pointer = placer.hovered();
      placer = null;
      battle = fight(r.state, r.events, said);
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
    announcement: () => s.active().announcement(),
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

function placingView(p: PlacementController): StageView {
  return {
    placing: true,
    unplaced: unplacedCount(p.placement()),
    vessels: p.vessels(),
    canEndTurn: p.canPlace(),
    canSkipAhead: false,
    canReplay: false,
    playback: null,
    over: false,
    outcome: null,
    orders: [],
    targets: [],
    options: [],
    dose: { targets: [], queued: null },
    forecast: null,
    wall: null,
    charges: [],
    noTargets: false,
    chargeOrder: null,
    chargeOrderCard: null,
    odds: [],
    playedEvents: [],
  };
}

function fightView(b: Controller): StageView {
  return {
    placing: false,
    unplaced: 0,
    vessels: [],
    canEndTurn: b.canEndTurn(),
    canSkipAhead: b.canSkipAhead(),
    canReplay: b.canReplay(),
    playback: b.playback(),
    over: b.over(),
    outcome: b.outcome(),
    orders: b.orders(),
    targets: b.targets(),
    options: b.options(),
    dose: b.dose(),
    forecast: b.forecast(),
    wall: b.wallCard(),
    charges: b.charges(),
    noTargets: b.noTargets(),
    chargeOrder: b.chargeOrder(),
    chargeOrderCard: b.chargeOrderCard(),
    odds: b.odds(),
    playedEvents: b.playedEvents(),
  };
}
