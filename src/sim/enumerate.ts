import { placeActivity, placementProblems } from "./life/calendar";
import { activityDef } from "./life/activities";
import type { ActivityId, OfferedActivityId, LifeState } from "./life/types";
import { PARAMS } from "./params";
import { plannedChoices } from "./score";

/** One legal plan of the offered activities: the week it leaves, its planned Choices, its points and its activities. */
export interface Plan {
  readonly life: LifeState;
  readonly choices: number;
  readonly points: number;
  readonly activities: readonly string[];
}

/**
 * Every legal plan of `offered` from `base` (each activity used at most once, either version, any free
 * slot), scored by plannedChoices. Exhaustive, so keep it to one week's offered activities.
 */
export function enumeratePlans(
  base: LifeState,
  offered: readonly OfferedActivityId[],
): Plan[] {
  const out: Plan[] = [];
  const versions = (activity: ActivityId): ActivityId[] => {
    const def = activityDef(activity);
    return def.smarter ? [activity, def.smarter] : [activity];
  };
  const walk = (i: number, life: LifeState, activities: string[]) => {
    if (i === offered.length) {
      const p = plannedChoices(life);
      out.push({
        life,
        choices: p.total,
        points: p.living / PARAMS.score.perPoint,
        activities,
      });
      return;
    }
    walk(i + 1, life, activities);
    for (const v of versions(offered[i])) {
      for (let day = 0; day < PARAMS.life.days; day++) {
        for (let slot = 0; slot < PARAMS.life.slotsPerDay; slot++) {
          if (placementProblems(life, day, slot, v).length > 0) continue;
          walk(i + 1, placeActivity(life, day, slot, v).state, [
            ...activities,
            `${v}@${day}.${slot}`,
          ]);
        }
      }
    }
  };
  walk(0, base, []);
  return out;
}
