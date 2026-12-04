import type { GermKindId } from "../germs";
import { PARAMS } from "../params";
import { chargesFor } from "../battle/setup";
import type { MedCharges } from "../types";
import { activityDef, exposureKind } from "./activities";
import { medForecast, weekOver, type DoseRisk } from "./calendar";
import type { ActivityId, LifeState } from "./types";

export interface ActivityPreview {
  readonly activity: ActivityId;
  readonly label: string;
  readonly people: string;
  readonly blurb: string;
  readonly points: number;
  readonly energy: number;
  /** The main kind; `kinds` lists each germ it brings (the lake brings strep and staph). */
  readonly kind: GermKindId;
  readonly kinds: readonly GermKindId[];
  /** Odds the exposure lands, as rolled. */
  readonly chance: number;
  /** Size and number of germs if it lands. */
  readonly size: number;
  readonly count: number;
  /** chance * count: germs expected on average (the inset's particle density). */
  readonly expectedGerms: number;
  /** The other version of the same offered activity, if any. */
  readonly otherVersion: ActivityId | null;
  readonly smarter: boolean;
  /** A late-night activity: the chance that evening's meds slip; an overnight activity: that they are left behind. Null otherwise. */
  readonly doseRisk: { readonly chance: number; readonly text: string } | null;
}

/** Everything an activity's face and hover need, before committing to it. */
export function activityPreview(
  _life: LifeState,
  activity: ActivityId,
): ActivityPreview {
  const d = activityDef(activity);
  const base = activityDef(d.base);
  const other = d.id === d.base ? (d.smarter ?? null) : d.base;
  return {
    activity,
    label: d.label,
    people: d.people,
    blurb: d.blurb,
    points: d.points,
    energy: d.energy,
    kind: d.exposure.kind,
    kinds: Array.from({ length: d.exposure.count }, (_, i) =>
      exposureKind(activity, i),
    ),
    chance: d.exposure.chance,
    size: d.exposure.size,
    count: d.exposure.count,
    expectedGerms: d.exposure.chance * d.exposure.count,
    otherVersion: other,
    smarter: d.id !== base.id,
    doseRisk: d.lateNight
      ? {
          chance: PARAMS.life.meds.slip.lateNight,
          text: `late night: ${Math.round(PARAMS.life.meds.slip.lateNight * 100)}% the meds slip`,
        }
      : d.overnight
        ? {
            chance: PARAMS.life.meds.slip.sleepover,
            text: `${Math.round(PARAMS.life.meds.slip.sleepover * 100)}% the meds get left at home`,
          }
        : null,
  };
}

export interface WeekPreview {
  /** Placed activities still to play, in play order, with their odds. */
  readonly pending: readonly {
    readonly day: number;
    readonly slot: number;
    readonly preview: ActivityPreview;
  }[];
  /** Germs already in from days that ended. */
  readonly exposed: number;
  /** Chance at least one more exposure lands. */
  readonly chanceAnyExposure: number;
  /**
   * Chance the week ends in a full battle rather than a skirmish, from what the player can know:
   * exposures that happened or are still to roll, a reservoir that turned active, or a doctor visit that found one.
   * Hidden reservoirs that have not turned active are left out, so the number never gives them away.
   */
  readonly chanceBattle: number;
  readonly expectedGerms: Readonly<Record<GermKindId, number>>;
  readonly points: { readonly planned: number; readonly target: number };
  /** Med level at week end if every dose is taken (risks not counted), and its charges. */
  readonly medLevel: number;
  readonly charges: MedCharges;
  /** What could still break a day's dose, with its chance; the outcome is never shown. */
  readonly doseRisks: readonly (DoseRisk & { readonly day: number })[];
}

/** The whole week's odds and consequences as the calendar stands. */
export function exposurePreview(life: LifeState): WeekPreview {
  const pending: WeekPreview["pending"][number][] = [];
  const expected: Record<GermKindId, number> = {
    strep: 0,
    aspergillus: 0,
    staph: 0,
    burkholderia: 0,
  };
  for (const e of life.exposures) expected[e.kind] += 1;
  let none = 1;
  let planned = life.goal.points;
  for (let day = life.day; day < PARAMS.life.days; day++) {
    life.plan[day].forEach((p, slot) => {
      if (p.activity === "rest") return;
      const preview = activityPreview(life, p.activity);
      pending.push({ day, slot, preview });
      none *= 1 - preview.chance;
      for (const k of preview.kinds) expected[k] += preview.chance;
      planned += preview.points;
    });
  }
  const certain =
    life.exposures.length > 0 ||
    life.reservoirs.some((r) => r.active) ||
    life.doctor?.finding === "reservoir";
  const forecast = medForecast(life);
  const medLevel = weekOver(life)
    ? life.medLevel
    : forecast[forecast.length - 1].level;
  const doseRisks = forecast.flatMap((f) =>
    f.risks.map((r) => ({ ...r, day: f.day })),
  );
  return {
    pending,
    exposed: life.exposures.length,
    chanceAnyExposure: 1 - none,
    chanceBattle: certain ? 1 : 1 - none,
    expectedGerms: expected,
    points: { planned, target: life.goal.target },
    medLevel,
    charges: chargesFor(medLevel, life.flags.doctorVisit),
    doseRisks,
  };
}
