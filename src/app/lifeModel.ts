import { exposurePreview } from "../sim/life/preview";
import { plannedChoices } from "../sim/score";
import type { StatusCell, StatusModel } from "../ui/statusStrip";
import { energyPlan } from "../sim/life/calendar";
import { eventDef } from "../sim/life/events";
import type { CardId, LifeState } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import {
  chargesText,
  medDoses,
  medStateWord,
  medTone,
  weekOdds,
  weekOddsWith,
} from "./lifeOdds";
import { homeBy11Effect } from "./lifePlan";

// Pure helpers that turn life-phase state into plain words and numbers for the calendar UI and
// the body inset. Nothing here touches the DOM or three.js.

const L = PARAMS.life;

const MAX_PARTICLES = 40;
const PARTICLES_PER_PATHOGEN = 30;

/** Preview dots for a card: proportional to the pathogens it brings on average, never 0 if risky. */
export function particleCount(expectedPathogens: number): number {
  if (expectedPathogens <= 0) return 0;
  return Math.min(
    MAX_PARTICLES,
    Math.max(1, Math.round(expectedPathogens * PARTICLES_PER_PATHOGEN)),
  );
}

// ---- The status strip: Points, Energy, Medication, Exposure and Score (B1a design, section 2.2). ----

const energyWord = (energy: number) =>
  energy >= 4 ? "plenty" : energy >= 2 ? "some" : "low";

/**
 * The five life-screen cells. `earlier` is the total score of the weeks already finished; it only
 * appears in the Score explanation.
 */
export function lifeStatusModel(
  life: LifeState,
  earlier = 0,
  pick: CardId | null = null,
): StatusModel {
  const week = exposurePreview(life);
  const rows = energyPlan(life).flat();
  const endEnergy = rows.length ? rows[rows.length - 1] : life.energy;
  const max = L.maxEnergy;
  const target = life.goal.target;
  const points = life.goal.points;
  const planned = Math.max(points, week.points.planned);
  const window = PARAMS.life.meds.window;
  const doses = medDoses(week.medLevel);
  const choices = plannedChoices(life).total;

  const pointsCell: StatusCell = {
    id: "points",
    label: "Points",
    value: `${points}/${target}`,
    state:
      points >= target
        ? "goal met"
        : planned >= target
          ? "on track"
          : "building",
    bar: {
      kind: "fill",
      solid: points / target,
      ghost: planned / target,
    },
    showState: points >= target || planned >= target,
    color: "goal",
    explain:
      planned > points
        ? `Life points from your week: ${points} so far, ${planned} with your plan. Living fully earns them.`
        : `Life points from your week: ${points} so far. Living fully earns them.`,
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
      const slot = slip?.restSlot === 0 ? "morning" : "evening";
      return `Day ${r.day + 1}: ${title}, ${pct}% the pills slip. Resting that ${slot} keeps them on routine.`;
    }
    return r.kind === "sleepover"
      ? `Day ${r.day + 1}: ${pct}% the pills get left at home after the sleepover.`
      : `Day ${r.day + 1}: late night, ${pct}% the pills slip. ${homeBy11Effect(life, r.day)}`;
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
    // A picked card ghosts the part it would add (or, if safer, the part it would take away).
    bar: {
      kind: "fill",
      solid: Math.min(odds.chance, next.chance),
      ghost: Math.max(odds.chance, next.chance),
    },
    // A colour band that follows the odds; the state word always rides with it.
    color: odds.chance < 0.2 ? "swarm" : odds.chance < 0.5 ? "notice" : "heat",
    explain:
      `The chance something from this week's plan comes home with you: ${odds.value}. These are game odds. Your medicine does not change them; it helps your cells in the fight.` +
      (odds.leftover
        ? " Something left over from last week may also flare up; the doctor can find it."
        : ""),
  };
  const scoreCell: StatusCell = {
    id: "score",
    label: "Score",
    value: `${choices}`,
    state: "planned",
    showState: false,
    bar: null,
    color: "goal",
    explain:
      "Your score for this week's choices, if the plan plays out: points, odds pushed, routine kept and a bonus for meeting the goal. Outcome is added after the fight." +
      (earlier > 0 ? ` Earlier weeks: ${earlier}.` : ""),
  };
  return { cells: [pointsCell, energyCell, medCell, exposureCell, scoreCell] };
}
