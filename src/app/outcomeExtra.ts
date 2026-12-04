import { weekEndPreview, type Campaign } from "../sim/campaign";
import { weekScore } from "../sim/score";
import type { OutcomeExtra } from "../ui/outcome";
import { luckLine, medDoses, stillHardLine, weekOdds } from "./lifeOdds";
import { thisWeekRows } from "./summaryModel";

/** What the outcome card adds for a finished campaign week; shared by the lung and skin screens. */
export function outcomeExtraFor(c: Campaign): OutcomeExtra {
  const carry = weekEndPreview(c);
  return {
    nextLabel: c.cycle >= c.cycles ? "Finish" : `Start week ${c.life.week + 1}`,
    kept: carry.kept.length,
    dropped: carry.dropped.length,
    energyNext: carry.energy.next,
    lastWeek: c.cycle >= c.cycles,
    ...weekActivityLines(c, carry.kept.length),
  };
}

/** The luck line, the "still hard" line and the "This week" block for a finished campaign week. */
function weekActivityLines(
  c: Campaign,
  kept: number,
): Pick<OutcomeExtra, "luck" | "stillHard" | "week"> {
  const { result, life } = c;
  if (!result) return {};
  const odds = weekOdds(life);
  const reasons = result.kind === "quiet" ? [] : result.reasons;
  const exposed = reasons.includes("exposure");
  return {
    luck: luckLine(odds, exposed, {
      active: reasons.includes("reservoir"),
      doctorFound: reasons.includes("doctor"),
    }),
    stillHard:
      result.kind === "battle"
        ? (stillHardLine(
            result.outcome.grade,
            result.battleKind,
            odds,
            medDoses(life.medLevel),
          ) ?? undefined)
        : undefined,
    week: thisWeekRows(
      life,
      result,
      odds,
      exposed,
      weekScore(life, result, kept),
    ),
  };
}
