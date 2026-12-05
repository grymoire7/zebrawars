import {
  blockedBy,
  findPlaced,
  placeActivity,
  placementProblems,
  slipWithoutLateNight,
} from "../sim/life/calendar";
import { activityDef } from "../sim/life/activities";
import { eventDef } from "../sim/life/events";
import type {
  ActivityId,
  LifeState,
  OfferedActivityId,
} from "../sim/life/types";
import { PARAMS } from "../sim/params";

// Planning and picking: whether an activity fits a slot and why not, the pending activity and slot pick,
// and the card-face lines for the late night. Nothing here touches the DOM or three.js.

const L = PARAMS.life;
const EVENING = L.slotsPerDay - 1;

export const slotName = (slot: number) =>
  slot === EVENING ? "Evening" : "Daytime";

/** Sim wording to warm, plain wording. Unknown messages pass through. */
export function friendlyProblem(problem: string): string {
  if (problem === "not enough energy") return "Not enough energy for this";
  if (problem === "that day is over") return "That day is already played";
  if (problem === "the week is over") return "The week is over";
  if (problem === "game night is only in the evening")
    return "Game night is only in the evening";
  if (problem === "the trip is only in the evening")
    return "The trip leaves in the evening";
  if (problem.startsWith("the trip leaves on the evening of day "))
    return `The trip leaves on the evening of day ${problem.slice(problem.lastIndexOf(" ") + 1)}`;
  if (problem.startsWith("that time slot is taken by "))
    return `T${problem.slice(1)}`;
  if (problem.startsWith("a sleepover needs"))
    return "A sleepover needs an evening with a day after it";
  const done = /is already on day (\d+)/.exec(problem);
  if (done) return `Already planned for day ${Number(done[1]) + 1}`;
  return problem;
}

export interface PlacementCheck {
  readonly day: number;
  readonly slot: number;
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const dayName = (day: number, slot: number) =>
  `${slotName(slot).toLowerCase()} on Day ${day + 1}`;

function tooTight(
  life: LifeState,
  day: number,
  slot: number,
  activity: ActivityId,
): boolean {
  return placementProblems(life, day, slot, activity).includes(
    "not enough energy",
  );
}

/** The last-resort line when no move or single drop makes the activity fit. */
export const ENERGY_ADVICE_FALLBACK = "Rest a slot first, or drop an activity.";

/**
 * What to do when `activity` does not fit the energy in this slot: another slot where it does, or the
 * placed activity(s) that cost the fewest life points to drop. Plain and concrete, never a scolding.
 * `life` must already have `activity` lifted off any other spot.
 */
export function energyAdvice(
  life: LifeState,
  day: number,
  slot: number,
  activity: ActivityId,
): string {
  const lead = "Not enough energy.";
  // A later slot has had more rests before it.
  for (let d = life.day; d < L.days; d++) {
    for (let s = 0; s < L.slotsPerDay; s++) {
      if (d === day && s === slot) continue;
      if (life.plan[d][s].activity !== "rest") continue;
      if (placementProblems(life, d, s, activity).length === 0)
        return `${lead} It fits in the ${dayName(d, s)}.`;
    }
  }
  const placed: { label: string; points: number; day: number; slot: number }[] =
    [];
  for (let d = life.day; d < L.days; d++) {
    for (let s = 0; s < L.slotsPerDay; s++) {
      const p = life.plan[d][s];
      if (
        p.activity !== "rest" &&
        !activityDef(p.activity).doctor &&
        !(d === day && s === slot)
      )
        placed.push({
          label: activityDef(p.activity).label,
          points: activityDef(p.activity).points,
          day: d,
          slot: s,
        });
    }
  }
  const without = (...xs: typeof placed) =>
    xs.reduce((l, x) => placeActivity(l, x.day, x.slot, "rest").state, life);
  const fits = (l: LifeState) => !tooTight(l, day, slot, activity);
  const one = placed
    .filter((x) => fits(without(x)))
    .sort((a, b) => a.points - b.points)[0];
  const swapWith = activityDef(activity).label;
  if (one)
    return `${lead} Drop ${one.label} (${one.points} living points) to fit ${swapWith}, or rest a time slot first.`;
  let best: [(typeof placed)[number], (typeof placed)[number]] | null = null;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (!fits(without(placed[i], placed[j]))) continue;
      const cost = placed[i].points + placed[j].points;
      if (!best || cost < best[0].points + best[1].points)
        best = [placed[i], placed[j]];
    }
  }
  if (best)
    return `${lead} Drop ${best[0].label} and ${best[1].label} to fit ${swapWith}, or rest a time slot first.`;
  return `${lead} ${ENERGY_ADVICE_FALLBACK}`;
}

/**
 * Whether `activity` can go in this slot. An activity already on a future slot moves (the old spot is
 * cleared first), so only a played activity or a real conflict blocks it.
 */
export function placementCheck(
  life: LifeState,
  day: number,
  slot: number,
  activity: ActivityId,
): PlacementCheck {
  const at = findPlaced(life, activity);
  const base =
    at && (at.day !== day || at.slot !== slot) && at.day >= life.day
      ? placeActivity(life, at.day, at.slot, "rest").state
      : life;
  const reasons = placementProblems(base, day, slot, activity).map((r) =>
    r === "not enough energy"
      ? energyAdvice(base, day, slot, activity)
      : friendlyProblem(r),
  );
  return { day, slot, ok: reasons.length === 0, reasons };
}

/** The earliest empty slot from today on where the doctor visit is allowed, or null. */
export function earliestDoctorSlot(
  life: LifeState,
): { day: number; slot: number } | null {
  for (let day = life.day; day < L.days; day++) {
    for (let slot = 0; slot < L.slotsPerDay; slot++) {
      if (
        life.plan[day][slot].activity === "rest" &&
        placementProblems(life, day, slot, "doctor").length === 0
      )
        return { day, slot };
    }
  }
  return null;
}

// ---- Pending pick: an activity and a time slot, chosen in either order. ----

/** What the player has picked: an offered activity's base id, or "rest" (which clears a slot). */
export type PickedActivity = OfferedActivityId | "rest";

export interface Pending {
  readonly activity: PickedActivity | null;
  readonly slot: { readonly day: number; readonly slot: number } | null;
}

export type PickEffect =
  | {
      readonly type: "place";
      readonly activity: PickedActivity;
      readonly day: number;
      readonly slot: number;
    }
  | { readonly type: "remove"; readonly day: number; readonly slot: number };

export interface PickResult {
  readonly pending: Pending;
  readonly effect: PickEffect | null;
}

export const NO_PENDING: Pending = { activity: null, slot: null };

/**
 * The version of the picked activity that the Exposure preview and the status strip should show.
 *
 * Takes the life state, the current pick (`pending`), and `chosen`, the version the player chose for each
 * offered activity not yet placed. The version is the placed one if the activity is already on the calendar,
 * else the chosen one, else the activity's base id.
 *
 * Returns null when there is nothing to preview: no activity picked, rest picked, a slot already waiting
 * (the pick is being placed, not browsed), or the doctor visit, which brings nothing in.
 */
export function pickedActivityVersion(
  life: LifeState,
  pending: Pending,
  chosen: ReadonlyMap<OfferedActivityId, ActivityId>,
): ActivityId | null {
  const sel = pending.activity;
  if (!sel || sel === "rest" || pending.slot) return null;
  const v = findPlaced(life, sel)?.placement.activity ?? chosen.get(sel) ?? sel;
  return activityDef(v).doctor ? null : v;
}

/** Tapping an activity: places it in a waiting slot, else selects it (tap again to unselect). */
export function tapActivity(p: Pending, activity: PickedActivity): PickResult {
  if (p.slot) {
    return {
      pending: NO_PENDING,
      effect: { type: "place", activity, day: p.slot.day, slot: p.slot.slot },
    };
  }
  return {
    pending: p.activity === activity ? NO_PENDING : { activity, slot: null },
    effect: null,
  };
}

/**
 * Tapping a time slot. `occupant` is the base id of the activity already there (or null).
 * With an activity picked it places it (tapping its own spot takes it off); with none, a
 * filled slot is emptied and an empty one is highlighted to wait for an activity.
 */
export function tapSlot(
  p: Pending,
  day: number,
  slot: number,
  occupant: string | null,
): PickResult {
  if (p.activity) {
    if (p.activity === "rest" || occupant === p.activity) {
      return {
        pending: NO_PENDING,
        effect: occupant ? { type: "remove", day, slot } : null,
      };
    }
    return {
      pending: NO_PENDING,
      effect: { type: "place", activity: p.activity, day, slot },
    };
  }
  if (occupant) {
    return { pending: NO_PENDING, effect: { type: "remove", day, slot } };
  }
  const same = p.slot?.day === day && p.slot.slot === slot;
  return {
    pending: same ? NO_PENDING : { activity: null, slot: { day, slot } },
    effect: null,
  };
}

/** Changing an activity's version or meds option also makes it the pending pick. */
export function selectActivity(_p: Pending, activity: PickedActivity): Pending {
  return { activity, slot: null };
}

/** Escape: drop whatever is pending. */
export const clearPending = (): Pending => NO_PENDING;

/** The week's event title when it takes this slot, else null. */
export function blockedTitle(
  life: LifeState,
  day: number,
  slot: number,
): string | null {
  const id = blockedBy(life, day, slot);
  return id ? eventDef(id).title : null;
}

/** The week's event and its chance on `day` once the late night is gone, or null when none remains. */
function eventRiskLeft(
  life: LifeState,
  day: number,
): { def: ReturnType<typeof eventDef>; left: number } | null {
  const left = slipWithoutLateNight(life, day);
  if (left === null || !life.event) return null;
  return { def: eventDef(life.event), left };
}

/** The card-face line for the early version of a placed late night, truthful about an event's risk that day. */
export function earlyHomeCardLine(life: LifeState, day: number): string {
  const risk = eventRiskLeft(life, day);
  if (!risk) return "No late night, the meds stay on routine";
  return `No late night, but ${risk.def.title} still leaves ${Math.round(risk.left * 100)}% the meds slip`;
}

/**
 * What swapping the late night for "Game night, home by 11" does to `day`'s meds, read from the
 * same chances the sim rolls: it removes the risk only when no event risk applies that day.
 */
export function homeBy11Effect(life: LifeState, day: number): string {
  const risk = eventRiskLeft(life, day);
  if (!risk) return '"Game night, home by 11" removes it.';
  const slot = risk.def.slip?.restSlot === 0 ? "daytime" : "evening";
  return `"Game night, home by 11" leaves ${Math.round(risk.left * 100)}% from ${risk.def.title}; resting in the ${slot} removes that part.`;
}
