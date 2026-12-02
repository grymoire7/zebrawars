import type { DifficultyId } from "../sim/difficulty";
import { PARAMS } from "../sim/params";
import type { ArcId, VariantId } from "./arcs";
import { parseDifficulty, parseEvent } from "./arcModel";
import { parseGoal, parseReservoirs } from "./campaignModel";
import type { RunOptions } from "./run";

const urlVariant = (q: URLSearchParams): VariantId =>
  q.get("variant") === "ar" ? "ar" : "xl";

/** What a run starts with: the URL's debug parameters, with the caller's own choices beating them. */
export function runOptionsFromQuery(
  q: URLSearchParams,
  o: {
    seed?: number;
    variant?: VariantId;
    arc?: ArcId;
    difficulty?: DifficultyId;
    standalone: boolean;
  },
): RunOptions {
  const raw = q.get("seed");
  const fromUrl =
    raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : null;
  const med = q.has("med") ? Number(q.get("med")) : NaN;
  const week = Number(q.get("week"));
  return {
    event: parseEvent(q.get("event")),
    week: Number.isInteger(week) && week >= 1 ? week : undefined,
    seed: o.seed ?? fromUrl ?? PARAMS.defaultSeed,
    reservoirs: parseReservoirs(q.get("reservoirs")),
    med: Number.isFinite(med) ? Math.min(1, Math.max(0, med)) : undefined,
    goalTarget: parseGoal(q.get("goal")),
    variant: o.variant ?? urlVariant(q),
    arc: o.arc,
    difficulty: o.difficulty ?? parseDifficulty(q.get("difficulty")),
    standalone: o.standalone,
  };
}
