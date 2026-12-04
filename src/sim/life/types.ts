import type { GermKindId } from "../germs";
import type { RngState } from "../rng";
import type { BattleKind } from "../types";
import type { CarriedReservoir } from "./loadout";

// Life-phase state is plain JSON, like the battle: no classes, Maps or functions.

/** Every activity version. The offered list holds base activities; a smarter version replaces its base when placed. */
export type ActivityId =
  | "yard"
  | "yardIndoor"
  | "lake"
  | "beach"
  | "band"
  | "sleepover"
  | "game"
  | "gameEarly"
  | "wood"
  | "woodDry"
  | "crawl"
  | "crawlRake"
  | "flytrap"
  | "flytrapGarage"
  | "trip"
  | "tripPlan"
  | "doctor";

/** The base activities a week is dealt from (five a week, see offeredFor), plus the doctor once a symptom shows. */
export type OfferedActivityId =
  | "yard"
  | "lake"
  | "band"
  | "sleepover"
  | "game"
  | "wood"
  | "crawl"
  | "flytrap"
  | "trip"
  | "doctor";

/** An activity on the calendar. */
export interface Placement {
  readonly activity: ActivityId;
}

/** One day's dose. Days before the week (pre-filled as taken) have week = this week - 1. */
export interface Dose {
  readonly week: number;
  /** 0-based day of that week. */
  readonly day: number;
  readonly taken: boolean;
  /**
   * "default": nobody tapped, so the day ended with the dose taken. "friction": the meds were left
   * at the sleepover. "slipped": a late night made the evening meds slip (no one's choice).
   */
  readonly cause: "tapped" | "default" | "skipped" | "friction" | "slipped";
}

/** One exposure roll, made for every activity when its day ends (exposed or not). */
export interface ExposureRoll {
  readonly day: number;
  readonly slot: number;
  readonly activity: ActivityId;
  /** The activity's main kind (see ActivityDef.exposure.kinds for a mix). */
  readonly kind: GermKindId;
  readonly chance: number;
  /** The uniform roll; the player was exposed if roll < chance. */
  readonly roll: number;
  readonly exposed: boolean;
}

/** A germ an activity exposed the player to. Becomes a Loadout exposure. */
export interface ExposedGerm {
  readonly day: number;
  readonly slot: number;
  readonly activity: ActivityId;
  readonly kind: GermKindId;
  readonly size: number;
}

/**
 * How the body shows a hidden reservoir (or a passing virus) in the life phase. A symptom never
 * says which: only the doctor can tell.
 */
export interface Symptom {
  readonly kind: "lowFever" | "soreSpot" | "tired";
  /** 0-based day whose morning it showed. */
  readonly day: number;
}

/** A carried reservoir during a life week. */
export interface LifeReservoir extends CarriedReservoir {
  /** The morning its symptom shows. */
  readonly symptomDay: number;
  /** Turned active this week: a battle is due and it starts visible. */
  readonly active: boolean;
  /** Grew this week (it went untreated past its early window). */
  readonly grown: boolean;
}

/**
 * How a lost skirmish (loose germs at its end) shows the next week: flavor only, not a symptom.
 * It never brings the doctor and says nothing about reservoirs.
 */
export interface Aftermath {
  readonly kind: "wornOut" | "flareUp";
  /** Energy it took at the week's start. */
  readonly energy: number;
}

export type DoctorTiming = "early" | "late";

/** A doctor visit that has happened this week. */
export interface DoctorVisit {
  readonly day: number;
  readonly slot: number;
  readonly timing: DoctorTiming;
  /** What the doctor found: a reservoir (now revealed), or only a passing virus. */
  readonly finding: "reservoir" | "viral";
  readonly energy: number;
}

/** The week's life event, drawn from the deck in sim/life/events.ts. */
export type EventId =
  "examReview" | "stomachBug" | "familyDinner" | "busyNight";

export interface LifeState {
  readonly schema: 1;
  readonly seed: number;
  /** 1-based; part of the battle seed. */
  readonly week: number;
  /** 0-based current day; equals PARAMS.life.days once the week is over. */
  readonly day: number;
  readonly offered: readonly OfferedActivityId[];
  /** [day][slot] (slot 0 = day, 1 = evening); null = rest. */
  readonly plan: readonly (readonly (Placement | null)[])[];
  /** Every dose, oldest first, including the pre-week days that seed the window. */
  readonly doses: readonly Dose[];
  /**
   * Choices for days after today, set ahead of time: true taken, false skipped, null undecided
   * (the default, taken). A day's choice moves into `doses` when that day starts. Debug and test
   * only: the player UI never sets it (see setDose).
   */
  readonly planned: readonly (boolean | null)[];
  /** Doses taken in a row, up to and including the latest one. */
  readonly streak: number;
  /** 0..1, share of doses taken over the last PARAMS.life.meds.window days. */
  readonly medLevel: number;
  readonly goal: { readonly points: number; readonly target: number };
  /** Game-only resource. */
  readonly energy: number;
  readonly rolls: readonly ExposureRoll[];
  readonly exposures: readonly ExposedGerm[];
  /** Carried in from an earlier battle (T13). */
  readonly reservoirs: readonly LifeReservoir[];
  /** Symptoms that have shown so far this week, in order. */
  readonly symptoms: readonly Symptom[];
  /** Left by last week's lost skirmish, or null. */
  readonly aftermath: Aftermath | null;
  readonly doctor: DoctorVisit | null;
  /** This week's event, or null for an ordinary week. */
  readonly event: EventId | null;
  readonly flags: {
    readonly frictionFired: boolean;
    /** The doctor-visit activity was played. */
    readonly doctorVisit: boolean;
  };
  /** Exposure rolls only: slotsPerDay draws at every day end, so placement never shifts them. */
  readonly rng: RngState;
}

export type LifeEvent =
  | { readonly type: "DayStarted"; readonly day: number }
  | { readonly type: "WeekEvent"; readonly event: EventId }
  | {
      readonly type: "SlotBlocked";
      readonly day: number;
      readonly slot: number;
      readonly event: EventId;
    }
  | {
      readonly type: "ActivityPlaced";
      readonly day: number;
      readonly slot: number;
      readonly activity: ActivityId;
    }
  | {
      readonly type: "ActivityRemoved";
      readonly day: number;
      readonly slot: number;
      readonly activity: ActivityId;
    }
  | {
      readonly type: "ActivityPlayed";
      readonly day: number;
      readonly slot: number;
      readonly activity: ActivityId;
    }
  | {
      readonly type: "Rested";
      readonly day: number;
      readonly slot: number;
    }
  | {
      readonly type: "MedsTaken";
      readonly day: number;
      readonly cause: "tapped" | "default";
      readonly streak: number;
    }
  | {
      readonly type: "MedsSkipped";
      readonly day: number;
      readonly cause: "skipped" | "friction" | "slipped";
      readonly because?: "lateNight" | "event";
    }
  | {
      /** The sleepover's "meds are in the other bag": the next morning's dose is missed. */
      readonly type: "FrictionEvent";
      readonly day: number;
      readonly activity: ActivityId;
    }
  | {
      readonly type: "MedLevelChanged";
      readonly from: number;
      readonly to: number;
    }
  | {
      readonly type: "EnergyChanged";
      readonly from: number;
      readonly to: number;
    }
  | ({ readonly type: "ExposureRolled" } & ExposureRoll & {
        readonly size: number;
        readonly count: number;
        /** The kind of each germ it brings if it lands. */
        readonly kinds: readonly GermKindId[];
      })
  | {
      readonly type: "GoalPoints";
      readonly activity: ActivityId;
      readonly points: number;
      readonly total: number;
      readonly target: number;
    }
  | { readonly type: "SymptomAppeared"; readonly symptom: Symptom }
  | {
      /** Last week's skirmish ended with loose germs: flavor, not a symptom (see Aftermath). */
      readonly type: "SkirmishAftermath";
      readonly aftermath: Aftermath;
    }
  | ({ readonly type: "DoctorVisited" } & DoctorVisit & {
        /** Tokens the visit revealed. */
        readonly revealed: number;
      })
  | {
      /** An untreated reservoir grew at the end of its early window. */
      readonly type: "ReservoirGrew";
      readonly day: number;
      readonly index: number;
      readonly size: number;
    }
  | {
      /** A reservoir active: the symptoms spike and a battle is due. */
      readonly type: "ReservoirTurnedActive";
      readonly day: number;
      readonly index: number;
      readonly chance: number;
    }
  | {
      readonly type: "WeekEnded";
      /** Always true, except a viral doctor visit in a week where no exposure. */
      readonly battleDue: boolean;
      readonly battleKind: BattleKind | null;
    };

export type BattleReason = "exposure" | "reservoir" | "doctor";

export interface LifeStep {
  readonly state: LifeState;
  readonly events: readonly LifeEvent[];
}
