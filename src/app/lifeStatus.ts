import { exposurePreview } from "../sim/life/preview";
import { plannedChoices } from "../sim/score";
import type { StatusCell, StatusModel } from "../ui/statusStrip";
import { energyPlan } from "../sim/life/calendar";
import { eventDef } from "../sim/life/events";
import type { ActivityId, LifeState } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";
import {
  chargesText,
  MED_LABEL,
  medDoses,
  medStateWord,
  medTone,
  weekOdds,
  weekOddsWith,
} from "./lifeOdds";
import { homeBy11Effect, restSlotWord } from "./lifePlan";

// The status strip model: Living points, Energy, Medication, Exposure and Score for the life screen.
// Nothing here touches the DOM or three.js.

const L = PARAMS.life;

// ---- The status strip: Living points, Energy, Medication, Exposure and Score (B1a design, section 2.2). ----

/** The life strip's words, by cell: label, state words and the explain line's pieces. */
export const STATUS_COPY = {
  livingPoints: {
    label: "Living points",
    goalMet: "goal met",
    onTrack: "on track",
    building: "building",
    /** With `planned`, the sentence also says what the plan brings the total to. */
    explain: (soFar: number, planned?: number): string =>
      `Living points from your week: ${soFar} so far${planned === undefined ? "" : `, ${planned} with your plan`}. Living fully earns them.`,
  },
  energy: {
    label: "Energy",
    plenty: "plenty",
    some: "some",
    low: "low",
    explain:
      "Energy is a game-only resource. Activities cost it, rest gives it back.",
    /** Added to `explain` when the plan changes the energy. */
    afterPlan: (now: number, after: number): string =>
      ` You have ${now} now and ${after} after your plan.`,
  },
  medication: {
    explain: (window: number, doses: number, charges: string): string =>
      `Doses taken over the last ${window} days, as planned: ${doses} of ${window}. That gives ${charges} in the fight. Fewer doses means a weaker glow and fewer charges.`,
    eventNote: (
      day: number,
      event: string,
      pct: number,
      slot: string,
    ): string =>
      `Day ${day}: ${event}, ${pct}% the meds slip. Resting in the ${slot} keeps them on routine.`,
    sleepoverNote: (day: number, pct: number): string =>
      `Day ${day}: ${pct}% the meds get left at home after the sleepover.`,
    lateNightNote: (day: number, pct: number, swap: string): string =>
      `Day ${day}: late night, ${pct}% the meds slip. ${swap}`,
    shading:
      "The bar shades from green to red as a full set of doses gets less likely.",
  },
  exposure: {
    label: "Exposure",
    withLeftover: (value: string): string => `${value} + leftover`,
    explain: (value: string): string =>
      `The chance something from this week's plan exposes you: ${value}. These are game odds. Your medicine does not change them; it helps your cells in the fight.`,
    /** The explain line's note that a leftover reservoir may turn active. */
    leftover:
      " Something left over from last week may also turn active; the doctor can find it.",
  },
  score: {
    planned: "planned",
    explain: `Your ${CHOICES_SCORE_LABEL} for this week, if the plan plays out: living points, odds pushed, routine kept and a bonus for meeting the goal. The ${OUTCOME_SCORE_LABEL} is added after the fight.`,
    earlier: (total: number): string => ` Earlier weeks: ${total}.`,
  },
} as const;

const energyWord = (energy: number) =>
  energy >= 4
    ? STATUS_COPY.energy.plenty
    : energy >= 2
      ? STATUS_COPY.energy.some
      : STATUS_COPY.energy.low;

/**
 * The five life-screen cells. `earlier` is the total score of the weeks already finished; it only
 * appears in the Score explanation.
 */
export function lifeStatusModel(
  life: LifeState,
  earlier = 0,
  pick: ActivityId | null = null,
): StatusModel {
  const week = exposurePreview(life);
  const rows = energyPlan(life).flat();
  const endEnergy = rows.length ? rows[rows.length - 1] : life.energy;
  const max = L.maxEnergy;
  const target = life.goal.target;
  const livingPoints = life.goal.points;
  const planned = Math.max(livingPoints, week.points.planned);
  const window = PARAMS.life.meds.window;
  const doses = medDoses(week.medLevel);
  const choices = plannedChoices(life).total;
  const C = STATUS_COPY;

  const livingPointsCell: StatusCell = {
    id: "livingPoints",
    label: C.livingPoints.label,
    value: `${livingPoints}/${target}`,
    state:
      livingPoints >= target
        ? C.livingPoints.goalMet
        : planned >= target
          ? C.livingPoints.onTrack
          : C.livingPoints.building,
    bar: {
      kind: "fill",
      solid: livingPoints / target,
      ghost: planned / target,
    },
    showState: livingPoints >= target || planned >= target,
    color: "goal",
    explain: C.livingPoints.explain(
      livingPoints,
      planned > livingPoints ? planned : undefined,
    ),
  };
  const energyCell: StatusCell = {
    id: "energy",
    label: C.energy.label,
    value: `${life.energy}/${max}`,
    state: energyWord(life.energy),
    showState: life.energy < 2,
    bar: {
      kind: "segments",
      count: max,
      solid: Math.min(life.energy, endEnergy),
      ghost: Math.max(life.energy, endEnergy),
    },
    color: "energy",
    explain:
      C.energy.explain +
      (endEnergy !== life.energy
        ? C.energy.afterPlan(life.energy, endEnergy)
        : ""),
  };
  // The chance a full window of doses is taken: nil once a dose is already lost.
  const fullChance =
    doses < window ? 0 : week.doseRisks.reduce((p, r) => p * (1 - r.chance), 1);
  const medNotes = week.doseRisks.map((r) => {
    const pct = Math.round(r.chance * 100);
    const day = r.day + 1;
    if (r.kind === "event" && life.event) {
      const { title, slip } = eventDef(life.event);
      return C.medication.eventNote(
        day,
        title,
        pct,
        restSlotWord(slip?.restSlot),
      );
    }
    return r.kind === "sleepover"
      ? C.medication.sleepoverNote(day, pct)
      : C.medication.lateNightNote(day, pct, homeBy11Effect(life, r.day));
  });
  const medCell: StatusCell = {
    id: "medication",
    label: MED_LABEL.label,
    short: MED_LABEL.short,
    value: `${doses}/${window}`,
    state: medStateWord(doses, window),
    showState: doses < window,
    bar: { kind: "segments", count: window, solid: doses, ghost: doses },
    color: "med",
    barTone: medTone(fullChance),
    explain:
      C.medication.explain(window, doses, chargesText(week.charges)) +
      (medNotes.length ? ` ${medNotes.join(" ")} ${C.medication.shading}` : ""),
  };
  const odds = weekOdds(life);
  const next = pick ? weekOddsWith(life, pick) : odds;
  const exposureCell: StatusCell = {
    id: "exposure",
    label: C.exposure.label,
    value: odds.leftover ? C.exposure.withLeftover(odds.value) : odds.value,
    state: odds.state,
    showState: true,
    // A picked activity ghosts the part it would add (or, if safer, the part it would take away).
    bar: {
      kind: "fill",
      solid: Math.min(odds.chance, next.chance),
      ghost: Math.max(odds.chance, next.chance),
    },
    // A colour band that follows the odds; the state word always rides with it.
    color: odds.chance < 0.2 ? "swarm" : odds.chance < 0.5 ? "notice" : "heat",
    explain:
      C.exposure.explain(odds.value) +
      (odds.leftover ? C.exposure.leftover : ""),
  };
  const scoreCell: StatusCell = {
    id: "score",
    label: CHOICES_SCORE_LABEL,
    value: `${choices}`,
    state: C.score.planned,
    showState: false,
    bar: null,
    color: "goal",
    explain: C.score.explain + (earlier > 0 ? C.score.earlier(earlier) : ""),
  };
  return {
    cells: [livingPointsCell, energyCell, medCell, exposureCell, scoreCell],
  };
}
