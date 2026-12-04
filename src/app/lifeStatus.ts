import { exposurePreview } from "../sim/life/preview";
import { plannedChoices } from "../sim/score";
import type { StatusCell, StatusModel } from "../ui/statusStrip";
import { energyPlan } from "../sim/life/calendar";
import { eventDef } from "../sim/life/events";
import type { ActivityId, LifeState } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { CHOICES_SCORE_LABEL } from "./scoreLabels";
import {
  chargesText,
  medDoses,
  medStateWord,
  medTone,
  weekOdds,
  weekOddsWith,
} from "./lifeOdds";
import { homeBy11Effect } from "./lifePlan";

// The status strip model: Living points, Energy, Medication, Exposure and Score for the life screen.
// Nothing here touches the DOM or three.js.

const L = PARAMS.life;

// ---- The status strip: Living points, Energy, Medication, Exposure and Score (B1a design, section 2.2). ----

const energyWord = (energy: number) =>
  energy >= 4 ? "plenty" : energy >= 2 ? "some" : "low";

/**
 * The five life-screen cells. `earlier` is the total score of the weeks already finished; it only
 * appears in the Score explanation.
 */
/** The explain line's note that a leftover reservoir may turn active. */
export const LEFTOVER_MAY_TURN_ACTIVE =
  " Something left over from last week may also turn active; the doctor can find it.";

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

  const livingPointsCell: StatusCell = {
    id: "livingPoints",
    label: "Living points",
    value: `${livingPoints}/${target}`,
    state:
      livingPoints >= target
        ? "goal met"
        : planned >= target
          ? "on track"
          : "building",
    bar: {
      kind: "fill",
      solid: livingPoints / target,
      ghost: planned / target,
    },
    showState: livingPoints >= target || planned >= target,
    color: "goal",
    explain:
      planned > livingPoints
        ? `Living points from your week: ${livingPoints} so far, ${planned} with your plan. Living fully earns them.`
        : `Living points from your week: ${livingPoints} so far. Living fully earns them.`,
  };
  const energyCell: StatusCell = {
    id: "energy",
    label: "Energy",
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
      endEnergy !== life.energy
        ? `Energy is a game-only resource. Activities cost it, rest gives it back. You have ${life.energy} now and ${endEnergy} after your plan.`
        : "Energy is a game-only resource. Activities cost it, rest gives it back.",
  };
  // The chance a full window of doses is taken: nil once a dose is already lost.
  const fullChance =
    doses < window ? 0 : week.doseRisks.reduce((p, r) => p * (1 - r.chance), 1);
  const medNotes = week.doseRisks.map((r) => {
    const pct = Math.round(r.chance * 100);
    if (r.kind === "event" && life.event) {
      const { title, slip } = eventDef(life.event);
      const slot = slip?.restSlot === 0 ? "daytime" : "evening";
      return `Day ${r.day + 1}: ${title}, ${pct}% the meds slip. Resting in the ${slot} keeps them on routine.`;
    }
    return r.kind === "sleepover"
      ? `Day ${r.day + 1}: ${pct}% the meds get left at home after the sleepover.`
      : `Day ${r.day + 1}: late night, ${pct}% the meds slip. ${homeBy11Effect(life, r.day)}`;
  });
  const medCell: StatusCell = {
    id: "medication",
    label: "Medication",
    short: "Meds",
    value: `${doses}/${window}`,
    state: medStateWord(doses, window),
    showState: doses < window,
    bar: { kind: "segments", count: window, solid: doses, ghost: doses },
    color: "med",
    barTone: medTone(fullChance),
    explain:
      `Doses taken over the last ${window} days, as planned: ${doses} of ${window}. That gives ${chargesText(week.charges)} in the fight. Fewer doses means a weaker aura and fewer charges.` +
      (medNotes.length
        ? ` ${medNotes.join(" ")} The bar shades from green to red as a full set of doses gets less likely.`
        : ""),
  };
  const odds = weekOdds(life);
  const next = pick ? weekOddsWith(life, pick) : odds;
  const exposureCell: StatusCell = {
    id: "exposure",
    label: "Exposure",
    value: odds.leftover ? `${odds.value} + leftover` : odds.value,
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
      `The chance something from this week's plan exposes you: ${odds.value}. These are game odds. Your medicine does not change them; it helps your cells in the fight.` +
      (odds.leftover ? LEFTOVER_MAY_TURN_ACTIVE : ""),
  };
  const scoreCell: StatusCell = {
    id: "score",
    label: CHOICES_SCORE_LABEL,
    value: `${choices}`,
    state: "planned",
    showState: false,
    bar: null,
    color: "goal",
    explain:
      "Your Choices score for this week, if the plan plays out: living points, odds pushed, routine kept and a bonus for meeting the goal. The Outcome score is added after the fight." +
      (earlier > 0 ? ` Earlier weeks: ${earlier}.` : ""),
  };
  return {
    cells: [livingPointsCell, energyCell, medCell, exposureCell, scoreCell],
  };
}
