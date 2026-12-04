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

const L = PARAMS.life;

/** What the life screen owns that the panel shows: the life state plus the screen's own view state. */
export interface LifePanelInput {
  readonly life: LifeState;
  /** The activity and slot currently picked. */
  readonly pending: Pending;
  /** The last rejected action's message, or "". */
  readonly message: string;
  readonly banner: StopBanner | null;
  readonly bookNote: string;
  readonly beats: { day: string; lines: string[] }[];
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
    `Day ${day + 1} ${slotName(slot).toLowerCase()}`;
  // The picked activity to preview in the Exposure cell: an activity with no slot yet (not rest, and not the doctor visit, which brings nothing in to preview).
  const pickActivity = (): ActivityId | null => {
    const sel = selOf();
    if (!sel || sel === "rest" || pending.slot) return null;
    const v = versionOf(sel);
    return activityDef(v).doctor ? null : v;
  };
  const pickShift = (): string => {
    const v = pickActivity();
    return v ? ` ${exposureShift(life, v).text}` : "";
  };
  const canBookBanner = () =>
    banner?.kind === "symptom" &&
    life.offered.includes("doctor") &&
    !life.doctor &&
    !placed("doctor");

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
              ? `Back to: ${other.label}`
              : `Try instead: ${other.label}`,
            odds: `${oddsText(other.chance, other.kinds)}. ${scoreLine(other.points, other.energy, activityChoices(other.activity).total)}${pv.doseRisk && !other.doseRisk ? (at ? `. ${earlyHomeCardLine(life, at.day)}` : ". No late night, the meds stay on routine") : ""}`,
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
    label: "Rest",
    people: "",
    blurb: "",
    facts: "+1 energy, no exposure",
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
        ? `You saw the doctor (${life.doctor.timing}) and they found something. It goes into the battle out in the open, with strong backup.`
        : `You saw the doctor (${life.doctor.timing}). It was only a virus.`,
    );
  } else if (symptomLines.length > 0) {
    notes.push("Symptoms showed up this week, and you did not see the doctor.");
  }
  const hintBase = pending.slot
    ? `${here(pending.slot.day, pending.slot.slot)} is chosen. Now pick an activity.`
    : sel === "rest"
      ? "Now tap a time slot to clear it for a rest."
      : sel
        ? `Now tap a time slot for ${activityDef(versionOf(sel)).label}.${pickShift()}`
        : "";
  return {
    title: over ? `Week ${life.week} is done` : `Week ${life.week}`,
    over,
    day: over ? null : life.day,
    hint: message ? `Can't do that: ${message}` : hintBase,
    help: "Tap an activity, then a time slot. Or tap a time slot first. Tap a planned activity to take it off.",
    offered: [...offeredTiles, restTile],
    grid,
    beats,
    summary: over
      ? {
          exposed: s.exposed.map((x) => x.text),
          dodged: s.dodged,
          medPct: pct(s.medLevel),
          streak: s.streak,
          goalText: `${s.livingPoints} of ${s.target} living points.`,
          metGoal: s.metGoal,
          notes,
          luck: luckLine(weekOdds(life), due.reasons.includes("exposure"), {
            active: due.reasons.includes("reservoir"),
            doctorFound: due.reasons.includes("doctor"),
          }),
          battle: { due: end.due, line: end.line },
        }
      : null,
    playLabel: life.day === 0 ? "Play the week" : "Play the rest of the week",
    playDayLabel:
      L.days - life.day > 1 ? `Play day ${life.day + 1} only` : null,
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
    endLabel: due.due ? end.button : standalone ? "" : end.button,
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
