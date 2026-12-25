import { findPlaced, weekOver } from "../sim/life/calendar";
import { doctorPreview } from "../sim/life/body";
import { activityDef } from "../sim/life/activities";
import { battleDue } from "../sim/life/loadout";
import { activityPreview } from "../sim/life/preview";
import type {
  ActivityId,
  OfferedActivityId,
  LifeState,
} from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { activityChoices } from "../sim/score";
import type {
  LifeActivityModel,
  LifePanelModel,
  LifeSlotModel,
} from "../ui/lifePanel";
import {
  aftermathDetail,
  aftermathTitle,
  doctorLines,
  DOCTOR_NUDGE,
  symptomText,
} from "./campaignModel";
import { exposureShift, luckLine, oddsText, weekOdds } from "./lifeOdds";
import {
  blockedTitle,
  earlyHomeCardLine,
  LATE_NIGHT,
  pickedActivityVersion,
  placementCheck,
  slotName,
  type Pending,
  type PickedActivity,
} from "./lifePlan";
import {
  eventBanner,
  pct,
  scoreLine,
  weekEndText,
  weekSummary,
  type SkirmishPick,
  type StopBanner,
} from "./lifeWeek";
import type { WeekView } from "./weekView";

const L = PARAMS.life;

/** The week screen panel's own words. */
export const LIFE_PANEL_COPY = {
  title: (week: number): string => `Week ${week}`,
  titleDone: (week: number): string => `Week ${week} is done`,
  /** A slot named in a hint or on a placed tile, as "Day 2 daytime". */
  daySlot: (day: number, slot: string): string => `Day ${day} ${slot}`,
  backTo: (label: string): string => `Back to: ${label}`,
  tryInstead: (label: string): string => `Try instead: ${label}`,
  rest: { label: "Rest", facts: "+1 energy, no exposure" },
  doctorFound: (timing: string): string =>
    `You saw the doctor (${timing}) and they found something. It goes into the battle out in the open, with strong backup.`,
  doctorViral: (timing: string): string =>
    `You saw the doctor (${timing}). It was only a virus.`,
  symptomsUnseen:
    "Symptoms showed up this week, and you did not see the doctor.",
  slotChosen: (where: string): string =>
    `${where} is chosen. Now pick an activity.`,
  restPicked: "Now tap a time slot to clear it for a rest.",
  activityPicked: (label: string): string =>
    `Now tap a time slot for ${label}.`,
  refused: (message: string): string => `Can't do that: ${message}`,
  help: "Tap an activity, then a time slot. Or tap a time slot first. Tap a planned activity to take it off.",
  goal: (points: number, target: number): string =>
    `${points} of ${target} living points.`,
  playWeek: "Play the week",
  playRest: "Play the rest of the week",
  playDay: (day: number): string => `Play day ${day} only`,
} as const;

/** What the life screen owns that the panel shows: the life state plus the screen's own view state. */
export interface LifePanelInput {
  readonly life: LifeState;
  /** The activity and slot currently picked. */
  readonly pending: Pending;
  /** The last rejected action's message, or "". */
  readonly message: string;
  readonly banner: StopBanner | null;
  readonly bookNote: string;
  readonly beats: WeekView["beats"];
  /** The version the player chose for each offered activity not yet placed. */
  readonly chosen: ReadonlyMap<OfferedActivityId, ActivityId>;
  readonly standalone: boolean;
  readonly skirmishPick: SkirmishPick;
}

/** The week screen's panel model: what the panel renders for this life state and screen view. */
export function lifePanelModel(input: LifePanelInput): LifePanelModel {
  const {
    life,
    pending,
    message,
    banner,
    bookNote,
    beats,
    chosen,
    standalone,
    skirmishPick,
  } = input;
  // The activity currently picked, if any (the slot half of the pick lives in `pending.slot`).
  const selOf = (): PickedActivity | null => pending.activity;
  const placed = (base: OfferedActivityId) => findPlaced(life, base);
  const versionOf = (base: OfferedActivityId): ActivityId =>
    placed(base)?.placement.activity ?? chosen.get(base) ?? base;
  const here = (day: number, slot: number) =>
    LIFE_PANEL_COPY.daySlot(day + 1, slotName(slot).toLowerCase());
  const pickShift = (): string => {
    const v = pickedActivityVersion(life, pending, chosen);
    return v ? ` ${exposureShift(life, v).text}` : "";
  };
  // A doctor visit only comes from a placement, which stays in the plan, so an unplaced doctor is an unseen one.
  const canBookBanner = () =>
    banner !== null && life.offered.includes("doctor") && !placed("doctor");

  const sel = selOf();
  const over = weekOver(life);
  const grid = Array.from({ length: L.days }, (_, day) =>
    Array.from({ length: L.slotsPerDay }, (_, slot): LifeSlotModel => {
      const p = life.plan[day][slot];
      // The slot shows as unplanned when it holds rest.
      const planned = p.activity === "rest" ? null : p;
      const base = sel && sel !== "rest" ? sel : null;
      const played = day < life.day;
      let target: LifeSlotModel["target"] = null;
      if (base && !played) {
        const c = placementCheck(life, day, slot, versionOf(base));
        target = { ok: c.ok, reason: c.reasons[0] ?? "" };
      }
      return {
        day,
        slot,
        name: slotName(slot),
        activity: planned
          ? {
              version: planned.activity,
              label: activityDef(planned.activity).label,
              points: activityDef(planned.activity).points,
            }
          : null,
        played,
        today: day === life.day,
        blocked: blockedTitle(life, day, slot),
        pending: pending.slot?.day === day && pending.slot.slot === slot,
        target,
      };
    }),
  );
  const offeredTiles = life.offered.map((base) => {
    const version = versionOf(base);
    const pv = activityPreview(life, version);
    const at = placed(base);
    const other = pv.otherVersion
      ? activityPreview(life, pv.otherVersion)
      : null;
    const isDoctor = activityDef(version).doctor === true;
    return {
      doctor: isDoctor
        ? doctorLines(doctorPreview(life, at ? at.day : life.day))
        : null,
      base,
      version,
      label: pv.label,
      people: pv.people,
      blurb: pv.blurb,
      facts: scoreLine(pv.points, pv.energy, activityChoices(version).total),
      odds: oddsText(pv.chance, pv.kinds),
      chance: pv.chance,
      doseRisk: pv.doseRisk ? pv.doseRisk.text : null,
      alt: other
        ? {
            version: other.activity,
            text: pv.smarter
              ? LIFE_PANEL_COPY.backTo(other.label)
              : LIFE_PANEL_COPY.tryInstead(other.label),
            odds: `${oddsText(other.chance, other.kinds)}. ${scoreLine(other.points, other.energy, activityChoices(other.activity).total)}${pv.doseRisk && !other.doseRisk ? (at ? `. ${earlyHomeCardLine(life, at.day)}` : `. ${LATE_NIGHT.earlyClear}`) : ""}`,
          }
        : null,
      placedAt: at ? here(at.day, at.slot) : null,
      selected: sel === base,
      played: !!at && at.day < life.day,
    };
  });
  // Rest is always on offer, last, and has no slot to place: it clears one.
  const restTile: LifeActivityModel = {
    base: "rest",
    version: "rest",
    label: LIFE_PANEL_COPY.rest.label,
    people: "",
    blurb: "",
    facts: LIFE_PANEL_COPY.rest.facts,
    odds: "",
    chance: 0,
    doseRisk: null,
    alt: null,
    placedAt: null,
    doctor: null,
    selected: sel === "rest",
    played: false,
  };
  const due = battleDue(life);
  const s = weekSummary(life);
  const end = weekEndText(due.battleKind, due.reasons, pct(s.medLevel));
  const symptomLines = life.symptoms.map(symptomText);
  const notes: string[] = [];
  if (life.doctor) {
    notes.push(
      life.doctor.finding === "reservoir"
        ? LIFE_PANEL_COPY.doctorFound(life.doctor.timing)
        : LIFE_PANEL_COPY.doctorViral(life.doctor.timing),
    );
  } else if (symptomLines.length > 0) {
    notes.push(LIFE_PANEL_COPY.symptomsUnseen);
  }
  const hintBase = pending.slot
    ? LIFE_PANEL_COPY.slotChosen(here(pending.slot.day, pending.slot.slot))
    : sel === "rest"
      ? LIFE_PANEL_COPY.restPicked
      : sel
        ? LIFE_PANEL_COPY.activityPicked(activityDef(versionOf(sel)).label) +
          pickShift()
        : "";
  return {
    title: over
      ? LIFE_PANEL_COPY.titleDone(life.week)
      : LIFE_PANEL_COPY.title(life.week),
    over,
    day: over ? null : life.day,
    hint: message ? LIFE_PANEL_COPY.refused(message) : hintBase,
    help: LIFE_PANEL_COPY.help,
    offered: [...offeredTiles, restTile],
    grid,
    beats,
    summary: over
      ? {
          exposed: s.exposed.map((x) => x.text),
          dodged: s.dodged,
          medPct: pct(s.medLevel),
          streak: s.streak,
          goalText: LIFE_PANEL_COPY.goal(s.livingPoints, s.target),
          metGoal: s.metGoal,
          notes,
          luck: luckLine(weekOdds(life), due.reasons.includes("exposure"), {
            active: due.reasons.includes("reservoir"),
            doctorFound: due.reasons.includes("doctor"),
          }),
          battleLine: end.line,
        }
      : null,
    playLabel:
      life.day === 0 ? LIFE_PANEL_COPY.playWeek : LIFE_PANEL_COPY.playRest,
    playDayLabel:
      L.days - life.day > 1 ? LIFE_PANEL_COPY.playDay(life.day + 1) : null,
    feel: {
      lines: symptomLines,
      nudge:
        life.offered.includes("doctor") &&
        !life.doctor &&
        !over &&
        !canBookBanner()
          ? DOCTOR_NUDGE
          : null,
    },
    banner:
      banner && !over
        ? {
            text: banner.text,
            canBook: canBookBanner(),
            note: bookNote,
          }
        : null,
    event: eventBanner(life),
    skirmish:
      !standalone && end.choices.length > 0
        ? { choices: end.choices, pick: skirmishPick }
        : null,
    endLabel: end.button,
    aftermath:
      life.aftermath && life.day === 0
        ? {
            title: aftermathTitle(life.aftermath),
            text: aftermathDetail(life.aftermath),
          }
        : null,
    canAgain: standalone,
  };
}
