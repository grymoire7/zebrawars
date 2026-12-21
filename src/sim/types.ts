import type { GermKindId, Wall } from "./germs";
import type { RngState } from "./rng";

// All sim state is plain JSON data: no classes, Maps, Sets or functions.
// Collections are arrays kept in a stable order (ids ascending) so output is deterministic.

/** x is the column (0 = left), y is the row (0 = far edge, height-1 = near the camera). */
export interface Coord {
  readonly x: number;
  readonly y: number;
}

/** Row-major tile index: y * width + x. */
export type TileId = number;

export type SwarmId = string;
export type GermId = string;
export type GranulomaId = string;

export interface Tile {
  /** 0..PARAMS.maxInflammation. Integer so the tint has a small, readable number of steps. */
  readonly inflammation: number;
}

export interface Board {
  readonly width: number;
  readonly height: number;
  /** Indexed by TileId. */
  readonly tiles: readonly Tile[];
}

/** A sealed germ held in a swarm or granuloma. Left at battle end, it becomes a reservoir. */
export interface Contained {
  readonly kind: GermKindId;
  readonly size: number;
}

/**
 * A swallowed sealed germ in a swarm's load. The two fields exist only while the battle settings'
 * carried rules are on (#112), so a battle without them keeps the plain Contained shape.
 */
export interface LoadedGerm extends Contained {
  /**
   * Resolves it has survived in the load since the one that loaded it; omitted = 0. The body
   * walls the load off once one germ reaches CarriedRules.autoWallAfter.
   */
  readonly carriedTurns?: number;
  /**
   * Telegraphed breakout: the tile it lands on in the coming resolve, unless walling off, a charge
   * on the load or its carried kill roll stops it first, or a swarm stands on the tile.
   */
  readonly breakout?: Coord;
}

/**
 * Deliberately no cell count or hit points: neutrophil numbers are normal in CGD and swarms always
 * arrive. What varies is what they carry.
 */
export interface Swarm {
  readonly id: SwarmId;
  readonly at: Coord;
  readonly load: readonly LoadedGerm[];
  /** Turns left before the swarm can act again (walling off, T7, or the digest turn). 0 = free. */
  readonly busyTurns: number;
  /** Why the swarm is busy, while busyTurns > 0. Omitted when free. */
  readonly busyReason?: BusyReason;
}

/** What keeps a swarm busy: walling off its load, or digesting a germ it engulfed. */
export type BusyReason = "walledOff" | "digesting";

export interface Germ {
  readonly id: GermId;
  /** Key into GERM_KINDS; wall, form and names come from there. */
  readonly kind: GermKindId;
  readonly size: number;
  readonly at: Coord;
  /**
   * A carried-over reservoir not yet revealed. It never acts, inflames or blocks movement checks;
   * a swarm that steps next to it reveals it and stops (see applyMoves).
   */
  readonly hidden: boolean;
}

export interface Granuloma {
  readonly id: GranulomaId;
  readonly at: Coord;
  readonly contents: readonly Contained[];
}

/**
 * Germ intents. Every random choice (which intent, which tile) is already made here,
 * so the telegraph shows exactly what will happen.
 */
export type Intent =
  | {
      readonly type: "grow";
      readonly germId: GermId;
      readonly amount: number;
    }
  | {
      readonly type: "spread";
      readonly germId: GermId;
      readonly to: Coord;
      /** Size of the new germ. */
      readonly size: number;
      /** Taken off the parent's size if the action lands (not when blocked). */
      readonly cost: number;
    }
  | {
      readonly type: "spore";
      readonly germId: GermId;
      readonly to: Coord;
      readonly size: number;
      readonly cost: number;
    }
  | {
      /** Held back by the medication glow: it does nothing this turn (and emits no event). */
      readonly type: "stall";
      readonly germId: GermId;
    };

/** At most one order per swarm per turn; a swarm with no order holds. */
export type Order =
  | { readonly type: "move"; readonly swarmId: SwarmId; readonly to: Coord }
  | { readonly type: "hold"; readonly swarmId: SwarmId }
  | {
      readonly type: "engulf";
      readonly swarmId: SwarmId;
      readonly germId: GermId;
      /** Tile to move to first (null = engulf from where it stands). Target must be adjacent to it. */
      readonly from: Coord | null;
    }
  | { readonly type: "wallOff"; readonly swarmId: SwarmId };

export type ChargeKind = "antibacterial" | "antifungal" | "strong";

/**
 * Spending one charge. Not tied to a swarm, and at most one per turn, so it is passed to
 * resolveTurn beside the swarm orders rather than inside them.
 * - germ: kills a visible germ anywhere. Antibacterial takes leaky ones, antifungal sealed
 *   ones, strong either.
 * - load: kills the oldest germ a swarm carries (antifungal or strong; only sealed ones are
 *   ever carried).
 */
export type ChargeOrder =
  | {
      readonly type: "charge";
      readonly charge: ChargeKind;
      readonly target: "germ";
      readonly germId: GermId;
    }
  | {
      readonly type: "charge";
      readonly charge: ChargeKind;
      readonly target: "load";
      readonly swarmId: SwarmId;
    };

export interface MedCharges {
  readonly antibacterial: number;
  readonly antifungal: number;
  /** Granted by the doctor visit (T13). */
  readonly strong: number;
}

export interface MedState {
  /** 0..1, from adherence in the life phase. */
  readonly level: number;
  /**
   * 0..1 glow strength, equal to the level at setup. Each turn every visible germ stalls with
   * chance glow * PARAMS.meds.glowStallChance (rolled with its intent), so even a full glow only
   * slows germs and never stops them.
   */
  readonly glow: number;
  readonly charges: MedCharges;
}

/**
 * Separate streams so a resolution-time roll (residual kill) never shifts which intents
 * the germs pick. Same seed + different orders = same enemy behaviour.
 */
export interface BattleRng {
  readonly intents: RngState;
  readonly resolution: RngState;
}

/**
 * A group of one germ kind due at a door on `turn` (it lands in that turn's intents phase,
 * after the player's orders). A swarm standing on the door blocks it: a leaky group dies there, a
 * sealed one comes back next turn at the nearest free door. A door that is taken some other way
 * (a germ or granuloma on it) also sends the group on to the next turn.
 */
export interface Arrival {
  readonly turn: number;
  readonly kind: GermKindId;
  /** Includes the missed-dose bonus. */
  readonly size: number;
  readonly door: Coord;
  /**
   * Size this group gained from missed doses, after the cap (battleFromLoadout sets it; omitted =
   * 0). Carried per group because `oneGermPerDose` grows only some of them (PARAMS.battle).
   */
  readonly bonus?: number;
}

/** A full battle (an exposure, a reservoir turning active or was found), or the always-on patrol's skirmish. */
export type BattleKind = "full" | "skirmish";

/** How missed doses grow a battle's germs (see PARAMS.battle). */
export type MissedDoseGrowth = "everyGerm" | "oneGermPerDose";

/** The patrol's threats: `min`..`max` of one kind and size, drawn onto distinct `tiles`. */
export interface PatrolThreats {
  readonly from: "patrol";
  readonly min: number;
  readonly max: number;
  readonly kind: GermKindId;
  readonly size: number;
  readonly tiles: readonly Coord[];
}

/** Where a battle's threats come from: the week's exposures, or the patrol's drawn threats. */
export type ThreatSource = { readonly from: "week" } | PatrolThreats;

/** How a battle's threats split into the opening board and later arrivals (see PARAMS.battle). */
export interface WaveSettings {
  /**
   * Threats that start on the board ("all" = every one); the rest arrive `delay` turns in at their
   * own tile.
   */
  readonly onBoard: number | "all";
  readonly delay: number;
  /** Threats on the board that also send a second group `delay` turns in. */
  readonly secondGroups: number;
  /** How much smaller a second group is than its threat (at least size 1). */
  readonly sizeDrop: number;
}

/**
 * One battle kind's settings (PARAMS.battle). The two kinds share every rule; a difference between
 * them is a value here (docs/adr/0001-lung-skirmish-is-a-scaled-full-battle.md).
 */
export interface BattleSettings {
  readonly maxTurns: number;
  readonly threats: ThreatSource;
  readonly waves: WaveSettings;
  /** Turns a swarm stays busy after the turn it engulfs (the digest turn); 0 = none. */
  readonly digestTurns: number;
  readonly missedDoseGrowth: MissedDoseGrowth;
  /** Whether the week's carried reservoirs start on the board. */
  readonly reservoirs: boolean;
  /** Whether the week's doctor visit reaches the board (reveals, strong charges). */
  readonly doctorVisit: boolean;
  /** Energy handed to the life phase, per grade. */
  readonly energy: Readonly<Record<BattleGrade, number>>;
  /**
   * The tiles the player places the swarms on before turn 1 (#87); null = placement off, and the
   * swarms start on PARAMS.setup.swarmStarts.
   */
  readonly vessels: readonly Coord[] | null;
  /** Where the germs start (#87). */
  readonly germPlacement: GermPlacement;
  /** Steps a free swarm moves a turn, before the load and heat penalties. */
  readonly moveRange: number;
  /** The size from which a germ is a big germ, which needs a pair (#87); null = off. */
  readonly bigGermSize: number | null;
  /** Heat a fight adds to its germ's tile per swarm beyond the first (#87); 0 = none. */
  readonly fightHeat: number;
  /** Turns added to maxTurns when placement is on (vessels set). */
  readonly placementExtraTurns: number;
  /** What happens to a swallowed sealed germ the swarm keeps carrying (#112). */
  readonly carried: CarriedRules;
  /**
   * Whether the player may order a wall-off. Off (#112), a granuloma forms only when the body walls
   * a load off on its own (CarriedRules.autoWallAfter).
   */
  readonly wallOffOrder: boolean;
}

/**
 * Carrying a swallowed sealed germ (#112). A carried germ can break out: once it has been carried
 * `breakoutAfter` turns, each telegraph rolls `breakoutChance` and a hit marks the tile it lands
 * on. Once one has been carried `autoWallAfter` turns, the body walls the whole load off on its
 * own. breakoutChance 0 and autoWallAfter null turn the rules off.
 */
export interface CarriedRules {
  readonly breakoutAfter: number;
  readonly breakoutChance: number;
  readonly autoWallAfter: number | null;
}

/**
 * Where a battle's germs start: `fixed` on the loadout's tiles (today), or `varied`, drawn from
 * the battle's seed onto tiles at least `minVesselDistance` steps from every vessel (from the
 * swarm starts when placement is off), with second groups at doors on every edge (#87).
 */
export type GermPlacement =
  | { readonly mode: "fixed" }
  | { readonly mode: "varied"; readonly minVesselDistance: number };

export interface BattleState {
  readonly scenario: string;
  readonly kind: BattleKind;
  /** The settings the battle was built with. Battle code reads these, never the kind. */
  readonly settings: BattleSettings;
  /** 1-based. */
  readonly turn: number;
  readonly maxTurns: number;
  readonly board: Board;
  readonly swarms: readonly Swarm[];
  readonly germs: readonly Germ[];
  readonly granulomas: readonly Granuloma[];
  /** Groups still to arrive, in turn order. The battle is not over while any are pending. */
  readonly arrivals: readonly Arrival[];
  /**
   * `everyGerm` battles only (PARAMS.battle): the doses missed in the med window, each of which
   * made every exposure and arrival one size bigger (already in their sizes). Omitted = 0, and
   * always omitted under `oneGermPerDose`. What explains an arrival's size is its own
   * Arrival.bonus.
   */
  readonly missedDoses?: number;
  /** Telegraphed intents for the coming resolve, at most one per germ. */
  readonly intents: readonly Intent[];
  readonly meds: MedState;
  readonly tissueHealth: number;
  /** Per-disease residual oxidase activity, 0..1. */
  readonly residualKillChance: number;
  readonly rng: BattleRng;
  /** Counter for ids of entities created mid-battle (spread, spore, granuloma). */
  readonly nextId: number;
  /**
   * The battle is in its placement stage (#89): placement is on, no swarm is on the board yet, and
   * turn 1 waits for placeSwarms. Omitted once the swarms are placed, and in a battle without
   * placement.
   */
  readonly placing?: true;
}

/** Where each swarm enters, in swarm order (s1, s2, s3): a vessel tile, or null while not placed. */
export type Placement = readonly (Coord | null)[];

export type BattleGrade = "cleared" | "contained" | "neededBackup";

export interface BattleStatus {
  readonly over: boolean;
  /** Why it ended; null while it goes on. */
  readonly reason: "noFreeGerms" | "maxTurns" | "backup" | null;
  /** Turns still to play, counting the current one. 0 once over. */
  readonly turnsLeft: number;
}

/** Something still alive at battle end that carries over (T13). */
export interface Reservoir extends Contained {
  /** A swarm's load, a granuloma's contents, or a hidden germ never revealed. */
  readonly source: "swarm" | "granuloma" | "hidden";
  /** Swarm, granuloma or germ id. */
  readonly sourceId: string;
}

export interface BattleOutcome {
  readonly grade: BattleGrade;
  /** Why the grade is neededBackup; empty otherwise. */
  readonly backupReasons: readonly ("tissue" | "freeGerms")[];
  /** Visible germs still on the board. */
  readonly freeGerms: number;
  readonly reservoirs: readonly Reservoir[];
  readonly tissue: {
    readonly health: number;
    readonly max: number;
    readonly lost: number;
  };
  /** Energy handed to the life phase. */
  readonly energy: number;
  /** Turns resolved. */
  readonly turnsPlayed: number;
}

export type Mode = "life" | "battle" | "outcome";

/** Top-level state. LifeState and campaign fields land with T11/T13. */
export interface GameState {
  readonly schema: 1;
  readonly mode: Mode;
  /** Life-phase and campaign stream; each battle seeds its own BattleRng. */
  readonly rng: RngState;
  readonly battle: BattleState | null;
}

export type SimEvent =
  | {
      readonly type: "SwarmMoved";
      readonly swarmId: SwarmId;
      readonly path: readonly Coord[];
    }
  | {
      readonly type: "Engulfed";
      readonly swarmId: SwarmId;
      readonly germId: GermId;
      readonly wall: Wall;
    }
  | {
      /**
       * A lone swarm engulfed a big germ (#92): the germ shrank by one to `size` and stays on its
       * tile, and the swarm loaded nothing. Not an engulf: no digest turn, no kill.
       */
      readonly type: "Bitten";
      readonly swarmId: SwarmId;
      readonly germId: GermId;
      readonly at: Coord;
      readonly size: number;
    }
  | {
      /**
       * Two or more swarms engulfed a big germ together (#93), a pair fight. `swarmIds` lists the
       * fighters, the lead swarm first (it is Engulfed, and loads a sealed germ that survives); the
       * rest load nothing. Each swarm beyond the first adds fight heat to `at`, and
       * every fighter starts the digest turn.
       */
      readonly type: "Paired";
      readonly germId: GermId;
      readonly at: Coord;
      readonly swarmIds: readonly SwarmId[];
    }
  | {
      readonly type: "Killed";
      readonly germId: GermId;
      readonly at: Coord;
      readonly cause: "engulf" | "charge";
    }
  | {
      readonly type: "Loaded";
      readonly swarmId: SwarmId;
      readonly load: readonly Contained[];
    }
  | {
      readonly type: "ResidualKill";
      readonly swarmId: SwarmId;
      readonly chance: number;
      readonly success: boolean;
    }
  | {
      readonly type: "Grew";
      readonly germId: GermId;
      readonly size: number;
    }
  | {
      readonly type: "Spread";
      readonly germId: GermId;
      readonly newGermId: GermId;
      readonly from: Coord;
      readonly to: Coord;
      readonly size: number;
      /** The parent's size afterwards. */
      readonly parentSize: number;
    }
  | {
      readonly type: "Spored";
      readonly germId: GermId;
      readonly newGermId: GermId;
      readonly from: Coord;
      readonly to: Coord;
      readonly size: number;
      /** The parent's size afterwards. */
      readonly parentSize: number;
    }
  | {
      /** A swarm standing on the target tile stopped a spread or spore. */
      readonly type: "Blocked";
      readonly germId: GermId;
      readonly intent: "spread" | "spore";
      readonly at: Coord;
      readonly swarmId: SwarmId;
    }
  | {
      /** A group arrived at its door (see Arrival). */
      readonly type: "Arrived";
      readonly germId: GermId;
      readonly kind: GermKindId;
      /** Includes the missed-dose bonus. */
      readonly size: number;
      /** The group's own missed-dose bonus (Arrival.bonus), after the cap; omitted = 0. */
      readonly bonus?: number;
      readonly at: Coord;
    }
  | {
      /**
       * An arrival could not land on `at`: a swarm stood there (swarmId) or something else did
       * (null). "died" = a leaky group met a swarm; "delayed" = it tries again next turn.
       */
      readonly type: "ArrivalBlocked";
      readonly kind: GermKindId;
      readonly size: number;
      readonly at: Coord;
      readonly swarmId: SwarmId | null;
      readonly fate: "died" | "delayed";
    }
  | {
      readonly type: "Walled";
      readonly swarmId: SwarmId;
      readonly granulomaId: GranulomaId;
      readonly at: Coord;
      /** The body walled the load off on its own (CarriedRules.autoWallAfter), not an order. */
      readonly byBody?: true;
    }
  | {
      /**
       * A carried germ broke out of its swarm (#112) onto `to`, as a visible germ of its carried
       * size; the swarm's load no longer holds it.
       */
      readonly type: "BrokeOut";
      readonly swarmId: SwarmId;
      readonly germId: GermId;
      readonly kind: GermKindId;
      readonly size: number;
      readonly from: Coord;
      readonly to: Coord;
    }
  | {
      /** A swarm standing on a breakout's tile kept the germ in its load (#112). */
      readonly type: "BreakoutBlocked";
      readonly swarmId: SwarmId;
      readonly at: Coord;
      readonly blockedBy: SwarmId;
    }
  | {
      readonly type: "InflammationChanged";
      readonly at: Coord;
      readonly inflammation: number;
    }
  | {
      readonly type: "TissueDamaged";
      readonly amount: number;
      readonly tissueHealth: number;
    }
  | {
      /**
       * A moving swarm stepped next to a hidden germ: the token turns visible and the swarm
       * stops there (its SwarmMoved path ends on that tile). A doctor visit reveals tokens at
       * setup instead, with no event.
       */
      readonly type: "Revealed";
      readonly germId: GermId;
      readonly at: Coord;
      readonly kind: GermKindId;
      readonly size: number;
      readonly swarmId: SwarmId;
    }
  | {
      /**
       * A charge was spent. Followed by Killed (cause "charge") for a germ target, or
       * Loaded with what is left for a load target.
       */
      readonly type: "ChargeUsed";
      readonly charge: ChargeKind;
      readonly target: "germ" | "load";
      readonly at: Coord;
      readonly germId: GermId | null;
      readonly swarmId: SwarmId | null;
    };
