import { versionsOf } from "../sim/life/activities";
import type { ActivityId, OfferedActivityId } from "../sim/life/types";
import type { StopBanner } from "./lifeWeek";

/**
 * What the week screen shows that the campaign does not hold, kept on the Run so Continue finds
 * the week as it was, after a reload too. A picked activity or slot is not kept (a pick is easy
 * to redo).
 */
export interface WeekView {
  /** The campaign week it shows; it is never applied to another. */
  readonly cycle: number;
  readonly beats: readonly {
    readonly day: string;
    readonly lines: readonly string[];
  }[];
  readonly banner: StopBanner | null;
  readonly bookNote: string;
  /** The version the player chose of each activity with "Try instead". */
  readonly chosen: readonly (readonly [OfferedActivityId, ActivityId])[];
}

const areStrings = (v: unknown): boolean =>
  Array.isArray(v) && v.every((s) => typeof s === "string");

/** The view in saved data, or null when it is missing or broken. Never throws. */
export function readWeekView(data: unknown): WeekView | null {
  try {
    const v = data as WeekView;
    const b = v.banner;
    const whole =
      Number.isInteger(v.cycle) &&
      v.beats.every((x) => typeof x.day === "string" && areStrings(x.lines)) &&
      (b === null ||
        (b.kind === "symptom" &&
          Number.isInteger(b.day) &&
          areStrings(b.symptoms) &&
          typeof b.text === "string")) &&
      typeof v.bookNote === "string" &&
      // versionsOf throws on an activity it does not know.
      v.chosen.every(([base, version]) => versionsOf(base).includes(version));
    return whole ? v : null;
  } catch {
    return null;
  }
}
