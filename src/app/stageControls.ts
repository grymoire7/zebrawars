import type { TelegraphMark } from "../sim/battle/intents";
import type { BattleState, Coord, SwarmId } from "../sim/types";
import type { InfoCard, SwarmStatus } from "./info";

/**
 * What the battle screen asks of whichever stage is on (placement or the fight): the board, the
 * selection, taps and the info card. The battle controller and the placement controller both offer
 * it.
 */
export interface StageControls {
  /** The sim state: the battle being placed, or the fight's (post-turn during playback). */
  state(): BattleState;
  /** What the board should show. */
  displayState(): BattleState;
  /** Telegraph marks as they will resolve. */
  marks(): TelegraphMark[];
  /** One status per swarm, for the swarm list. */
  statuses(): SwarmStatus[];
  selected(): SwarmId | null;
  /** Info card for the hovered, else tapped, else selected germ or swarm. */
  info(): InfoCard | null;
  /** Why the last Place or Play Turn was refused; cleared by any change. */
  problems(): readonly string[];
  select(id: SwarmId | null): void;
  /** A number key: select that swarm (1 is s1); a number with no swarm changes nothing. */
  pickNumber(n: number): void;
  tap(at: Coord | null): void;
  /** The tiles worth a tap now, in the order T steps through them (#136). */
  usefulTiles(): readonly Coord[];
  /** Pointer tile (null = off the board); only changes the odds and info panels. */
  hover(at: Coord | null): void;
  /** The pointer tile last given to hover. */
  hovered(): Coord | null;
  /**
   * What just happened, for screen readers: the last placement change, or what the last turn did
   * once it has played ("" while one plays, so that the same words are spoken again after it).
   */
  announcement(): string;
}
