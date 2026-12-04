import { PARAMS } from "../params";
import { rngFromSeed, rngNext } from "../rng";
import {
  bodyRoll,
  doctorCost,
  doctorTiming,
  activeChance,
  growthDayOf,
  scheduledSymptoms,
  toLifeReservoirs,
} from "./body";
import {
  activityDef,
  DOCTOR_ACTIVITY,
  exposureKind,
  offeredFor,
  placementCost,
} from "./activities";
import type { CarriedReservoir } from "./loadout";
import { eventDef, eventFor } from "./events";
import { medLevelOf, preWeekDoses, streakOf } from "./meds";
import type { BattleKind } from "../types";
import type {
  Aftermath,
  BattleReason,
  ActivityId,
  Dose,
  EventId,
  ExposedGerm,
  LifeEvent,
  LifeReservoir,
  LifeState,
  LifeStep,
  Placement,
} from "./types";

const L = PARAMS.life;
const C = PARAMS.campaign;
const EVENING = L.slotsPerDay - 1;
/** bodyRoll indices for the late-night slip and the meds left behind; reservoirs use small indices. */
const SLIP_ROLL = 100;
const FORGET_ROLL = 101;

export interface LifeOptions {
  readonly seed: number;
  readonly week?: number;
  /** Energy to start with; defaults to PARAMS.life.startEnergy. */
  readonly energy?: number;
  readonly reservoirs?: readonly CarriedReservoir[];
  /** Dose history carried from an earlier week; defaults to a full window of taken doses. */
  readonly doses?: readonly Dose[];
  /** Last week's skirmish ended with loose germs: the week opens with its aftermath. */
  readonly aftermath?: Aftermath["kind"];
  /** Debug override (?goal=N) of PARAMS.life.goalTarget for this week. */
  readonly goalTarget?: number;
  /** The week's event: omitted draws it from the seed and week, null means none. */
  readonly event?: EventId | null;
}

/** Week 1 rolls from the seed itself; later weeks mix the week in so their dice differ. */
export function lifeRngSeed(seed: number, week: number): number {
  return week === 1
    ? seed
    : (Math.imul(seed ^ C.weekSalt, 0x9e3779b1) + week) >>> 0;
}

/**
 * The exposure roll of an activity this week. The key is seed + week + the activity's base id (not the
 * calendar slot and not the version), so moving an activity, or swapping its version, on the same seed
 * never changes its luck: a replay changes only what the player changed.
 */
export function activityRoll(
  seed: number,
  week: number,
  activity: ActivityId,
): number {
  const base = activityDef(activity).base;
  let h = 0x811c9dc5;
  for (let i = 0; i < base.length; i++) {
    h = Math.imul(h ^ base.charCodeAt(i), 0x01000193);
  }
  let rng = rngFromSeed(
    (Math.imul(seed ^ C.diceSalt, 0x9e3779b1) +
      Math.imul(week, 0x85ebca6b) +
      Math.imul(h, 0xc2b2ae35)) >>>
      0,
  );
  rng = rngNext(rng).rng;
  return rngNext(rng).value;
}

/**
 * A fresh week. Carried reservoirs come in with their symptom day set; symptoms due on day 0
 * show at once (see weekStartEvents), and tiredness and a skirmish aftermath take their energy
 * now.
 */
export function createLife(opts: LifeOptions): LifeState {
  const week = opts.week ?? 1;
  const offered = offeredFor(week);
  const doses = opts.doses ?? preWeekDoses(week);
  const reservoirs = toLifeReservoirs(opts.reservoirs ?? []);
  const symptoms = scheduledSymptoms(opts.seed, week, reservoirs).filter(
    (s) => s.day === 0,
  );
  const tired = symptoms.some((s) => s.kind === "tired")
    ? C.symptoms.tiredEnergy
    : 0;
  const aftermath: Aftermath | null = opts.aftermath
    ? { kind: opts.aftermath, energy: C.skirmish.aftermathEnergy }
    : null;
  return {
    schema: 1,
    seed: opts.seed,
    week,
    day: 0,
    offered: symptoms.length > 0 ? [...offered, DOCTOR_ACTIVITY] : offered,
    plan: Array.from({ length: L.days }, () =>
      Array.from({ length: L.slotsPerDay }, () => null),
    ),
    doses,
    planned: Array.from({ length: L.days }, () => null),
    streak: streakOf(doses),
    medLevel: medLevelOf(doses),
    goal: { points: 0, target: opts.goalTarget ?? L.goalTarget },
    energy: Math.max(
      0,
      Math.min(L.maxEnergy, opts.energy ?? L.startEnergy) -
        tired -
        (aftermath?.energy ?? 0),
    ),
    rolls: [],
    exposures: [],
    reservoirs,
    symptoms,
    aftermath,
    doctor: null,
    event: opts.event === undefined ? eventFor(opts.seed, week) : opts.event,
    flags: { frictionFired: false, doctorVisit: false },
    rng: rngFromSeed(lifeRngSeed(opts.seed, week)),
  };
}

/** The events a fresh week opens with: its life event, a skirmish aftermath, then day 0's symptoms. */
export function weekStartEvents(life: LifeState): LifeEvent[] {
  return [
    ...(life.event ? [{ type: "WeekEvent" as const, event: life.event }] : []),
    ...(life.aftermath
      ? [{ type: "SkirmishAftermath" as const, aftermath: life.aftermath }]
      : []),
    ...life.symptoms
      .filter((s) => s.day === 0)
      .map((symptom) => ({ type: "SymptomAppeared" as const, symptom })),
  ];
}

export const weekOver = (life: LifeState) => life.day >= L.days;

/** Where a offered activity sits on the calendar, if anywhere. */
export function findPlaced(
  life: LifeState,
  activity: ActivityId,
): { day: number; slot: number; placement: Placement } | null {
  const base = activityDef(activity).base;
  for (let day = 0; day < L.days; day++) {
    for (let slot = 0; slot < L.slotsPerDay; slot++) {
      const p = life.plan[day][slot];
      if (p && activityDef(p.activity).base === base)
        return { day, slot, placement: p };
    }
  }
  return null;
}

/** The event that takes this slot, if any. */
export function blockedBy(
  life: LifeState,
  day: number,
  slot: number,
): EventId | null {
  if (!life.event) return null;
  const taken = eventDef(life.event).blocks.some(
    (b) => b.day === day && b.slot === slot,
  );
  return taken ? life.event : null;
}

/** Energy a planned slot costs: the activity's, or the doctor's for that day. */
export function slotCost(life: LifeState, day: number, p: Placement): number {
  return activityDef(p.activity).doctor
    ? doctorCost(life, day)
    : placementCost(p.activity);
}

/**
 * Energy after each remaining slot, in play order, starting from the current energy: an activity costs
 * slotCost, a rest refunds PARAMS.life.restEnergy up to maxEnergy. The doctor's viral refund is
 * not counted (nobody knows yet). A slot an event blocks changes nothing; an event's energy drop
 * lands as its day starts. Index [d][s] is relative to `life.day`.
 */
export function energyPlan(
  life: LifeState,
  plan: LifeState["plan"] = life.plan,
): number[][] {
  let e = life.energy;
  const out: number[][] = [];
  const drop = life.event ? eventDef(life.event).energy : null;
  for (let day = life.day; day < L.days; day++) {
    // The current day's drop is already in life.energy.
    if (drop && drop.day === day && day > life.day) {
      e = Math.max(0, e + drop.delta);
    }
    out.push(
      plan[day].map((p, slot) => {
        if (blockedBy(life, day, slot)) return e;
        e = p
          ? Math.min(L.maxEnergy, e - slotCost(life, day, p))
          : Math.min(L.maxEnergy, e + L.restEnergy);
        return e;
      }),
    );
  }
  return out;
}

function withPlacement(
  life: LifeState,
  day: number,
  slot: number,
  placement: Placement | null,
): LifeState["plan"] {
  return life.plan.map((row, d) =>
    row.map((p, s) => (d === day && s === slot ? placement : p)),
  );
}

function slotProblem(
  life: LifeState,
  day: number,
  slot: number,
): string | null {
  if (weekOver(life)) return "the week is over";
  if (!Number.isInteger(day) || day < 0 || day >= L.days)
    return `no day ${day}`;
  if (!Number.isInteger(slot) || slot < 0 || slot >= L.slotsPerDay) {
    return `no slot ${slot}`;
  }
  if (day < life.day) return "that day is over";
  return null;
}

/**
 * Why `activity` cannot go in this slot (an empty list means placeActivity will accept it). An activity
 * already in the slot is replaced; the same offered activity elsewhere on the calendar blocks it.
 */
export function placementProblems(
  life: LifeState,
  day: number,
  slot: number,
  activity: ActivityId,
): string[] {
  const s = slotProblem(life, day, slot);
  if (s) return [s];
  const def = activityDef(activity);
  const problems: string[] = [];
  if (!life.offered.includes(def.base))
    problems.push(`${def.base} is not offered`);
  const at = findPlaced(life, activity);
  if (at && (at.day !== day || at.slot !== slot)) {
    problems.push(`${def.base} is already on day ${at.day + 1}`);
  }
  const blocker = blockedBy(life, day, slot);
  if (blocker) {
    problems.push(`that time slot is taken by ${eventDef(blocker).title}`);
  }
  if (def.overnight && (slot !== EVENING || day >= L.days - 1)) {
    problems.push("a sleepover needs an evening before another day");
  }
  if (def.lastDayOnly && day !== L.days - 1) {
    problems.push(`the trip leaves on the evening of day ${L.days}`);
  }
  if (def.eveningOnly && slot !== EVENING) {
    problems.push(
      `${def.base === "trip" ? "the trip" : "game night"} is only in the evening`,
    );
  }
  const plan = withPlacement(life, day, slot, { activity });
  if (energyPlan(life, plan).some((row) => row.some((e) => e < 0))) {
    problems.push("not enough energy");
  }
  return problems;
}

/** Puts an activity (either version) in a slot, replacing whatever was there. Throws if not allowed. */
export function placeActivity(
  life: LifeState,
  day: number,
  slot: number,
  activity: ActivityId,
): LifeStep {
  const problems = placementProblems(life, day, slot, activity);
  if (problems.length > 0) throw new Error(problems.join("; "));
  const old = life.plan[day][slot];
  const events: LifeEvent[] = [];
  if (old)
    events.push({ type: "ActivityRemoved", day, slot, activity: old.activity });
  events.push({ type: "ActivityPlaced", day, slot, activity });
  return {
    state: {
      ...life,
      plan: withPlacement(life, day, slot, { activity }),
    },
    events,
  };
}

export function unplaceActivity(
  life: LifeState,
  day: number,
  slot: number,
): LifeStep {
  const s = slotProblem(life, day, slot);
  if (s) throw new Error(s);
  const old = life.plan[day][slot];
  if (!old) return { state: life, events: [] };
  return {
    state: { ...life, plan: withPlacement(life, day, slot, null) },
    events: [{ type: "ActivityRemoved", day, slot, activity: old.activity }],
  };
}

/** Today's dose, once it is decided (tapped, skipped or lost to friction). */
export function todayDose(life: LifeState): Dose | null {
  return (
    life.doses.find((d) => d.week === life.week && d.day === life.day) ?? null
  );
}

function recordDose(
  life: LifeState,
  dose: Dose,
  because?: "lateNight" | "event",
): LifeStep {
  const doses = [
    ...life.doses.filter((d) => !(d.week === dose.week && d.day === dose.day)),
    dose,
  ];
  const medLevel = medLevelOf(doses);
  const streak = streakOf(doses);
  const events: LifeEvent[] = [
    dose.taken
      ? {
          type: "MedsTaken",
          day: dose.day,
          cause: dose.cause as "tapped" | "default",
          streak,
        }
      : {
          type: "MedsSkipped",
          day: dose.day,
          cause: dose.cause as "skipped" | "friction" | "slipped",
          ...(because ? { because } : {}),
        },
  ];
  if (medLevel !== life.medLevel) {
    events.push({ type: "MedLevelChanged", from: life.medLevel, to: medLevel });
  }
  return { state: { ...life, doses, medLevel, streak }, events };
}

/** Why a day's dose cannot be set, or null when it can. */
function doseProblem(life: LifeState, day: number): string | null {
  if (weekOver(life)) return "the week is over";
  if (!Number.isInteger(day) || day < 0 || day >= L.days) {
    return "no such day";
  }
  if (day < life.day) return "that day is already played";
  if (day === life.day && todayDose(life)?.cause === "friction") {
    return "the meds are at home";
  }
  return null;
}

/**
 * DEBUG AND TEST ONLY: the player UI offers no way to skip a dose (doses are taken by routine; a
 * miss arises from life, like meds left behind at a sleepover). The debug panel's "force a missed dose"
 * and the test bots call this.
 *
 * Sets the planned dose for `day`, any day of the current week not yet played: true taken, false
 * skipped. It can be called again to change the choice, as often as wanted, until the day is
 * played. Today's choice lands in the dose history at once (and moves the med level); a later
 * day's waits in `planned` until that day starts. Today's dose, once the meds were left behind at
 * a sleepover, is locked and throws. A day left undecided is taken when it is played.
 */
export function setDose(
  life: LifeState,
  day: number,
  taken: boolean,
): LifeStep {
  const p = doseProblem(life, day);
  if (p) throw new Error(p);
  if (day === life.day) {
    const r = recordDose(life, {
      week: life.week,
      day,
      taken,
      cause: taken ? "tapped" : "skipped",
    });
    return r;
  }
  const planned = life.planned.map((v, i) => (i === day ? taken : v));
  return { state: { ...life, planned }, events: [] };
}

/** Takes today's dose (setDose for today). */
export const takeMeds = (life: LifeState): LifeStep =>
  setDose(life, life.day, true);

/** Skips today's dose (setDose for today). */
export const skipMeds = (life: LifeState): LifeStep =>
  setDose(life, life.day, false);

/** The late-night activity's chance that `day`'s evening meds slip, or null. */
function lateNightSlip(life: LifeState, day: number): number | null {
  const p = life.plan[day]?.[EVENING];
  return p && activityDef(p.activity).lateNight ? L.meds.slip.lateNight : null;
}

/** The week's event's chance on `day`, or null: none, another day, or its rest slot is a rest. */
function eventSlip(life: LifeState, day: number): number | null {
  const slip = life.event ? eventDef(life.event).slip : null;
  if (!slip || slip.day !== day || !life.plan[day]?.[slip.restSlot])
    return null;
  return slip.chance;
}

/** What puts `day`'s meds at risk: the larger chance wins, a tie goes to the late night. */
export function slipCause(
  life: LifeState,
  day: number,
): "lateNight" | "event" | null {
  const late = lateNightSlip(life, day);
  const event = eventSlip(life, day);
  if (late !== null && (event === null || late >= event)) return "lateNight";
  return event !== null ? "event" : null;
}

/** What `day`'s meds still risk if the late night is swapped for an early one: the event's chance, or null. */
export function slipWithoutLateNight(
  life: LifeState,
  day: number,
): number | null {
  return eventSlip(life, day);
}

/** Chance that `day`'s meds slip, from a late-night activity or the week's event (the larger), or null. */
export function slipChanceFor(life: LifeState, day: number): number | null {
  const late = lateNightSlip(life, day);
  const event = eventSlip(life, day);
  if (late === null) return event;
  return event === null ? late : Math.max(late, event);
}

/** The fixed roll behind a day's slip: per seed, week and day, never per activity or slot. */
export function slipRoll(seed: number, week: number, day: number): number {
  return bodyRoll(seed, week, day, SLIP_ROLL);
}

/** The overnight activity on the evening before `day`, if any: the meds may be left behind there. */
export function overnightBefore(
  life: LifeState,
  day: number,
): ActivityId | null {
  const p = day > 0 ? life.plan[day - 1][EVENING] : null;
  return p && activityDef(p.activity).overnight ? p.activity : null;
}

/** Chance the meds are left behind for `day`'s morning dose, from the overnight activity before it, or null. */
export function forgetChanceFor(life: LifeState, day: number): number | null {
  return overnightBefore(life, day) ? L.meds.slip.sleepover : null;
}

/** The fixed roll behind the meds left behind: per seed, week and day, never per activity or slot. */
export function forgetRoll(seed: number, week: number, day: number): number {
  return bodyRoll(seed, week, day, FORGET_ROLL);
}

/**
 * Ends the current day: an undecided dose is taken (the default), each slot plays in order
 * (points and energy for an activity, a refund for a rest, the visit for the doctor), then one roll per
 * slot decides each activity's exposure. Then the body: an untreated reservoir at the end of its early
 * window grows, and each not yet active one rolls whether it turns active (both stop once the doctor is seen). The
 * next day then starts: its symptoms show (the first puts the doctor on offer), and after a
 * sleepover the night before the meds may be left behind (a fixed roll against
 * PARAMS.life.meds.slip.sleepover), which fires the friction event and misses that morning's dose. After the last day, WeekEnded.
 */
export function advanceDay(life: LifeState): LifeStep {
  if (weekOver(life)) throw new Error("the week is over");
  const events: LifeEvent[] = [];
  let s = life;
  const day = s.day;
  if (!todayDose(s)) {
    const r = recordDose(s, {
      week: s.week,
      day,
      taken: true,
      cause: "default",
    });
    s = r.state;
    events.push(...r.events);
  }

  let energy = s.energy;
  let points = s.goal.points;
  let rng = s.rng;
  let reservoirs: LifeReservoir[] = [...s.reservoirs];
  let doctor = s.doctor;
  const rolls = [...s.rolls];
  const exposures: ExposedGerm[] = [...s.exposures];
  for (let slot = 0; slot < L.slotsPerDay; slot++) {
    const p = s.plan[day][slot];
    const from = energy;
    // The week rng still advances once per slot (the week-end skirmish reads it), but exposure
    // dice come from activityRoll, keyed by activity, not from this draw.
    rng = rngNext(rng).rng;
    const blocker = blockedBy(s, day, slot);
    if (blocker) {
      events.push({ type: "SlotBlocked", day, slot, event: blocker });
    } else if (!p) {
      energy = Math.min(L.maxEnergy, energy + L.restEnergy);
      events.push({ type: "Rested", day, slot });
    } else if (activityDef(p.activity).doctor) {
      const finding = reservoirs.length > 0 ? "reservoir" : "viral";
      const cost = doctorCost(s, day);
      const refund = finding === "viral" ? C.doctor.viralRefund : 0;
      energy = Math.min(L.maxEnergy, energy - cost + refund);
      doctor = {
        day,
        slot,
        timing: doctorTiming(s, day),
        finding,
        energy: cost - refund,
      };
      const revealed = reservoirs.filter((r) => r.hidden).length;
      reservoirs = reservoirs.map((r) => ({ ...r, hidden: false }));
      events.push(
        { type: "ActivityPlayed", day, slot, activity: p.activity },
        { type: "DoctorVisited", ...doctor, revealed },
      );
    } else {
      const def = activityDef(p.activity);
      energy -= placementCost(p.activity);
      points += def.points;
      events.push(
        { type: "ActivityPlayed", day, slot, activity: p.activity },
        {
          type: "GoalPoints",
          activity: p.activity,
          points: def.points,
          total: points,
          target: s.goal.target,
        },
      );
      const x = def.exposure;
      const roll = {
        day,
        slot,
        activity: p.activity,
        kind: x.kind,
        chance: x.chance,
        roll: activityRoll(s.seed, s.week, p.activity),
        exposed: activityRoll(s.seed, s.week, p.activity) < x.chance,
      };
      rolls.push(roll);
      events.push({
        type: "ExposureRolled",
        ...roll,
        size: x.size,
        count: x.count,
        kinds: Array.from({ length: x.count }, (_, i) =>
          exposureKind(p.activity, i),
        ),
      });
      if (roll.exposed) {
        for (let i = 0; i < x.count; i++) {
          exposures.push({
            day,
            slot,
            activity: p.activity,
            kind: exposureKind(p.activity, i),
            size: x.size,
          });
        }
      }
    }
    if (energy !== from)
      events.push({ type: "EnergyChanged", from, to: energy });
  }

  // A late night or the week's event: the day's meds may slip. Rolled once per seed, week and day, so moving the activity
  // to another day changes which day, never the roll's fairness. A dose already missed stays so.
  const slipChance = slipChanceFor(s, day);
  if (
    slipChance !== null &&
    slipRoll(s.seed, s.week, day) < slipChance &&
    todayDose(s)?.taken !== false
  ) {
    const r = recordDose(
      s,
      { week: s.week, day, taken: false, cause: "slipped" },
      slipCause(s, day) ?? undefined,
    );
    s = r.state;
    events.push(...r.events);
  }

  if (!doctor) {
    reservoirs = reservoirs.map((r, index) => {
      let next = r;
      if (day === growthDayOf(r) && r.size < PARAMS.maxGermSize) {
        const size = Math.min(PARAMS.maxGermSize, r.size + C.growth);
        next = { ...next, size, grown: true };
        events.push({ type: "ReservoirGrew", day, index, size });
      }
      if (!next.active) {
        const chance = activeChance(day, next.size);
        if (bodyRoll(s.seed, s.week, day, index) < chance) {
          next = { ...next, active: true };
          events.push({ type: "ReservoirTurnedActive", day, index, chance });
        }
      }
      return next;
    });
  }

  s = {
    ...s,
    day: day + 1,
    energy,
    goal: { ...s.goal, points },
    rng,
    rolls,
    exposures,
    reservoirs,
    doctor,
    flags: { ...s.flags, doctorVisit: doctor !== null },
  };

  if (weekOver(s)) {
    const battleKind = battleKindOf(s);
    events.push({
      type: "WeekEnded",
      battleDue: battleKind !== null,
      battleKind,
    });
    return { state: s, events };
  }
  events.push({ type: "DayStarted", day: s.day });
  const drop = s.event ? eventDef(s.event).energy : null;
  if (drop && drop.day === s.day) {
    const to = Math.max(0, s.energy + drop.delta);
    events.push({ type: "EnergyChanged", from: s.energy, to });
    s = { ...s, energy: to };
  }
  const today = scheduledSymptoms(s.seed, s.week, s.reservoirs).filter(
    (x) => x.day === s.day && !s.symptoms.some((y) => y.kind === x.kind),
  );
  if (today.length > 0) {
    s = {
      ...s,
      symptoms: [...s.symptoms, ...today],
      offered: s.offered.includes(DOCTOR_ACTIVITY)
        ? s.offered
        : [...s.offered, DOCTOR_ACTIVITY],
    };
    for (const symptom of today)
      events.push({ type: "SymptomAppeared", symptom });
  }
  const forget = forgetChanceFor(s, s.day);
  const away =
    forget !== null && forgetRoll(s.seed, s.week, s.day) < forget
      ? overnightBefore(s, s.day)
      : null;
  if (away) {
    events.push({ type: "FrictionEvent", day: s.day, activity: away });
    const r = recordDose(s, {
      week: s.week,
      day: s.day,
      taken: false,
      cause: "friction",
    });
    s = { ...r.state, flags: { ...r.state.flags, frictionFired: true } };
    events.push(...r.events);
  } else if (s.planned[s.day] !== null) {
    const taken = s.planned[s.day] === true;
    const r = recordDose(s, {
      week: s.week,
      day: s.day,
      taken,
      cause: taken ? "tapped" : "skipped",
    });
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/**
 * Why a full battle follows this week: the player was exposed, a carried reservoir turned active, or the
 * doctor found a reservoir (the visit turns it into a fight on the player's terms). A viral visit
 * adds no reason.
 */
export function battleDueReasons(life: LifeState): BattleReason[] {
  const reasons: BattleReason[] = [];
  if (life.exposures.length > 0) reasons.push("exposure");
  if (life.reservoirs.some((r) => r.active)) reasons.push("reservoir");
  if (life.doctor?.finding === "reservoir") reasons.push("doctor");
  return reasons;
}

/**
 * The week's battle as it stands: full with any reason, otherwise a skirmish (the body is always
 * on patrol, even after a doctor visit that found only a virus). Never null today; the type keeps
 * room for a week with no fight.
 */
export function battleKindOf(life: LifeState): BattleKind | null {
  return battleDueReasons(life).length > 0 ? "full" : "skirmish";
}

/** Which of last week's lost-skirmish aftermaths `week` opens with, fixed by seed and week. */
export function aftermathKind(seed: number, week: number): Aftermath["kind"] {
  return bodyRoll(seed, week, -2, 0) < 0.5 ? "wornOut" : "flareUp";
}

export interface DoseRisk {
  readonly kind: "lateNight" | "sleepover" | "event";
  readonly chance: number;
}

export interface DoseForecast {
  readonly day: number;
  readonly taken: boolean;
  readonly cause: Dose["cause"];
  /**
   * What could still break this day's dose (a late-night activity in its evening; an overnight activity the
   * evening before; the week's event). The forecast still counts the dose as taken: the rolls are only made when the
   * day is played, and are never shown.
   */
  readonly risks: readonly DoseRisk[];
  /** Med level once this day's dose is in. */
  readonly level: number;
}

/**
 * The dose and med level for each day from today to the week's end if the player keeps the
 * default: decided doses as they are, the player's planned choice for a later day, taken
 * otherwise (a risky day is taken too, with its risks listed). The last entry's level is what the
 * battle gets.
 */
export function medForecast(life: LifeState): DoseForecast[] {
  const out: DoseForecast[] = [];
  let doses = [...life.doses];
  for (let day = life.day; day < L.days; day++) {
    const decided = doses.find((d) => d.week === life.week && d.day === day);
    const choice = life.planned[day];
    const dose: Dose =
      decided ??
      (choice === null
        ? { week: life.week, day, taken: true, cause: "default" }
        : {
            week: life.week,
            day,
            taken: choice,
            cause: choice ? "tapped" : "skipped",
          });
    if (!decided) doses = [...doses, dose];
    const risks: DoseRisk[] = [];
    if (!decided && dose.taken) {
      const cause = slipCause(life, day);
      const chance = slipChanceFor(life, day);
      if (cause !== null && chance !== null)
        risks.push({ kind: cause, chance });
      // Today's morning roll is already made; only later mornings are still ahead.
      const left = day > life.day ? forgetChanceFor(life, day) : null;
      if (left !== null) risks.push({ kind: "sleepover", chance: left });
    }
    out.push({
      day,
      taken: dose.taken,
      cause: dose.cause,
      risks,
      level: medLevelOf(doses),
    });
  }
  return out;
}
