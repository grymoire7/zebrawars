import { activityDef } from "../sim/life/activities";
import { eventDef } from "../sim/life/events";
import type {
  BattleReason,
  ActivityId,
  EventId,
  LifeEvent,
  LifeState,
} from "../sim/life/types";
import type { BattleKind } from "../sim/types";
import { bodyBeats } from "./campaignModel";
import { germList, germName } from "../sim/germNames";
import { unique } from "./lifeOdds";
import type { GermKindId } from "../sim/germs";

// Week play and week end: the day's beats, why "Play the week" stops, and the end-of-week card text.
// Nothing here touches the DOM or three.js.

/** The week-end line when a reservoir turned active. */
export const RESERVOIR_ACTIVE_LINE =
  "Something left over has turned active. A battle is next.";

export const START_SKIRMISH_LABEL = "Start the skirmish";

export const pct = (x: number) => `${Math.round(x * 100)}%`;

const labelOf = (activity: ActivityId) => activityDef(activity).label;

/** The day's beats for the week in `life`: lifeBeats with the week's event, as the screen shows them. */
export function dayBeatLines(
  life: LifeState,
  events: readonly LifeEvent[],
): string[] {
  return lifeBeats(events, life.event);
}

/** The day's events as short plain-language beats. */
export function lifeBeats(
  events: readonly LifeEvent[],
  /** The week's event, for wording only the event knows (its meds line, its energy drop). */
  event: EventId | null = null,
): string[] {
  const out: string[] = [];
  for (const [i, e] of events.entries()) {
    switch (e.type) {
      case "MedsTaken":
        out.push(
          e.cause === "tapped"
            ? `Meds taken. Streak: ${e.streak}.`
            : `Meds counted as taken. Streak: ${e.streak}.`,
        );
        break;
      case "MedsSkipped":
        out.push(
          e.cause === "friction"
            ? "That dose is missed."
            : e.cause === "slipped"
              ? e.because === "event"
                ? (eventDef(event ?? "busyNight").slipLine ?? "")
                : "Game night ran late; the evening meds slipped."
              : "Today's dose is missed.",
        );
        break;
      case "EnergyChanged":
        // Only the day's start drop gets a line; an activity's cost is shown elsewhere.
        {
          // Name the day: the step that ends with this drop is filed under the day before it.
          const started = events[i - 1];
          if (event && started?.type === "DayStarted" && e.to < e.from) {
            out.push(
              `${eventDef(event).title}: day ${started.day + 1} starts with ${e.from - e.to} less energy.`,
            );
          }
        }
        break;
      case "WeekEvent": {
        const def = eventDef(e.event);
        out.push(`${def.title}. ${def.text}`);
        break;
      }
      case "SlotBlocked":
        out.push(`${eventDef(e.event).title} took that time slot.`);
        break;
      case "ActivityPlayed":
        out.push(
          e.activity === "rest"
            ? "You took a breather and got some energy back."
            : `${labelOf(e.activity)}.`,
        );
        break;
      case "GoalPoints":
        out.push(`+${e.points} toward the goal (${e.total} of ${e.target}).`);
        break;
      case "ExposureRolled":
        out.push(
          e.exposed
            ? `You were exposed to ${germName(e.kind)} (it was a ${pct(e.chance)} chance).`
            : `No exposure to ${germName(e.kind)} this time (${pct(e.chance)} chance).`,
        );
        break;
      case "FrictionEvent":
        out.push("Morning after the sleepover: the meds are in the other bag.");
        break;
      case "MedLevelChanged":
        out.push(
          e.to < e.from
            ? `Medication level fell from ${pct(e.from)} to ${pct(e.to)}.`
            : `Medication level rose from ${pct(e.from)} to ${pct(e.to)}.`,
        );
        break;
      case "WeekEnded":
        out.push("The week is over.");
        break;
      default:
        out.push(...bodyBeats([e]));
        break;
    }
  }
  return out;
}

/**
 * Whether "Play the week" stops after a day that produced these events. It stops where the player
 * has something to decide on the new morning: a symptom showed (book the doctor). It also stops
 * when the week ends. The sleepover's missed dose does not stop it: that choice was made when the
 * activity was placed without the meds, and the day log reports it. The first day pressed is always played.
 */
export function weekPlayStops(events: readonly LifeEvent[]): boolean {
  return events.some(
    (e) => e.type === "SymptomAppeared" || e.type === "WeekEnded",
  );
}

export interface StopBanner {
  readonly kind: "symptom";
  /** 1-based day number the event belongs to, as the player sees it. */
  readonly day: number;
  /** Plain names of the symptoms that showed ("a low fever"). */
  readonly symptoms: readonly string[];
  readonly text: string;
}

const SYMPTOM_NAME: Record<string, string> = {
  lowFever: "a low fever",
  soreSpot: "a sore spot",
  tired: "tiredness",
};

const joinWords = (xs: readonly string[]) =>
  xs.length <= 1
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

/**
 * Why "Play the week" stopped, in words, from the events of the day just played. Null when nothing but the week's end stopped it. `canBook` says the
 * doctor visit is still free to place, which decides whether the text offers it.
 */
export function stopBanner(
  events: readonly LifeEvent[],
  canBook: boolean,
): StopBanner | null {
  const shown = events.flatMap((e) =>
    e.type === "SymptomAppeared" ? [e.symptom] : [],
  );
  if (shown.length > 0) {
    const day = shown[0].day + 1;
    const names = shown.map((s) => SYMPTOM_NAME[s.kind] ?? s.kind);
    const said = joinWords(names);
    const lead = `${said.charAt(0).toUpperCase()}${said.slice(1)} showed up on Day ${day}.`;
    return {
      kind: "symptom",
      day,
      symptoms: names,
      text: canBook
        ? `${lead} You can book the doctor now, or play on for now.`
        : lead,
    };
  }
  return null;
}

export interface WeekSummary {
  readonly exposed: readonly { readonly text: string }[];
  readonly dodged: number;
  readonly medLevel: number;
  readonly streak: number;
  readonly livingPoints: number;
  readonly target: number;
  readonly metGoal: boolean;
}

/** What the week came to, for the end-of-week card. */
export function weekSummary(life: LifeState): WeekSummary {
  const groups = new Map<
    string,
    { activity: ActivityId; kinds: GermKindId[]; n: number }
  >();
  for (const x of life.exposures) {
    const key = `${x.day}:${x.slot}`;
    const g = groups.get(key) ?? { activity: x.activity, kinds: [], n: 0 };
    g.n += 1;
    g.kinds.push(x.kind);
    groups.set(key, g);
  }
  return {
    exposed: [...groups.values()].map((g) => ({
      text: `${labelOf(g.activity)}: ${g.n} exposure${g.n > 1 ? "s" : ""} to ${germList(unique(g.kinds))}`,
    })),
    dodged: life.rolls.filter((r) => !r.exposed).length,
    medLevel: life.medLevel,
    streak: life.streak,
    livingPoints: life.goal.points,
    target: life.goal.target,
    metGoal: life.goal.points >= life.goal.target,
  };
}

// ---- The end of the week: which battle follows, in plain words. ----

export type SkirmishPick = "lung" | "skin";

export interface WeekEndText {
  readonly due: boolean;
  readonly line: string;
  /** The button that leaves the week screen. */
  readonly button: string;
  /** Where to fight a skirmish; empty for a full battle and for no battle. */
  readonly choices: readonly {
    readonly id: SkirmishPick;
    readonly label: string;
  }[];
}

/**
 * The closing line and button for a finished week. Only a viral doctor result has no battle; a
 * skirmish is the body's everyday patrol, never a quiet week.
 */
export function weekEndText(
  kind: BattleKind | null,
  reasons: readonly BattleReason[],
  medPct: string,
): WeekEndText {
  if (kind === null) {
    return {
      due: false,
      line: "It was just a virus. You were not exposed to anything else.",
      button: "Continue",
      choices: [],
    };
  }
  if (kind === "skirmish") {
    return {
      due: true,
      line: "You were not seriously exposed this week, but your body is always on patrol. A small skirmish is starting. Where will you look for it, in the lungs or on the skin?",
      button: START_SKIRMISH_LABEL,
      choices: [
        { id: "lung", label: "Lungs" },
        { id: "skin", label: "Skin" },
      ],
    };
  }
  const line = reasons.includes("exposure")
    ? `You were exposed. A battle is next, with your medication at ${medPct}.`
    : reasons.includes("reservoir")
      ? RESERVOIR_ACTIVE_LINE
      : "The doctor found something, and now it is out in the open. A battle is next, with strong backup on your side.";
  return { due: true, line, button: "Start the battle", choices: [] };
}

/** The energy as a signed amount: a cost has a minus, a refund a plus. */
export function energyDelta(cost: number): string {
  if (cost > 0) return `-${cost} energy`;
  if (cost < 0) return `+${-cost} energy`;
  return "0 energy";
}

/** The card face line: "+4 living points, -2 energy, +40 score". `cost` is the sim's energy cost. */
export function scoreLine(points: number, cost: number, score: number): string {
  return `+${points} living points, ${energyDelta(cost)}, +${score} score`;
}

/** The week's event as the banner above the calendar shows it, or null when the week has none. */
export function eventBanner(
  life: LifeState,
): { title: string; text: string } | null {
  if (!life.event) return null;
  const { title, text } = eventDef(life.event);
  return { title, text };
}
