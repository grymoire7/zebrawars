import { version } from "../../package.json";
import { battleFromLoadout } from "../sim/battle/setup";
import {
  campaignSummary,
  type Campaign,
  type CampaignMode,
} from "../sim/campaign";
import { difficultyOf, type DifficultyId } from "../sim/difficulty";
import { activityDef } from "../sim/life/activities";
import { createLife } from "../sim/life/calendar";
import type { LifeState } from "../sim/life/types";
import { PARAMS } from "../sim/params";
import { readSessionLog, type SessionLog } from "../sim/sessionLog";
import { boardById } from "../sim/skin/boards";
import { SKIN_TIERS } from "../sim/skin/bots";
import { validateBattle, validateCampaign } from "../sim/validate";
import { ARCS, VARIANTS, type ArcId, type VariantId } from "./arcs";
import type { SkirmishPick } from "./lifeWeek";
import type { Run } from "./run";
import { readWeekView, type WeekView } from "./weekView";

// A held summer as plain data, and the reader that takes it back from stored text. `rebuildRun`
// (run.ts) makes a working Run of it. Nothing here touches storage.

export interface SavedRun {
  /** The build that saved it. Any other build drops the save: its rules or state may differ. */
  readonly version: string;
  readonly seed: number;
  readonly arc: ArcId;
  readonly variant: VariantId;
  readonly difficulty: DifficultyId;
  readonly skirmishPick: SkirmishPick;
  /** The week screen as it was left; null before it shows, or when what was saved is broken. */
  readonly weekView: WeekView | null;
  /** Milliseconds played so far; the rebuilt run counts on from here. */
  readonly elapsed: number;
  readonly campaign: Campaign;
  readonly log: SessionLog;
}

export const savedRunOf = (run: Run): SavedRun => ({
  version,
  seed: run.seed,
  arc: run.arc,
  variant: run.variant,
  difficulty: run.difficulty,
  skirmishPick: run.skirmishPick(),
  weekView: run.weekView(),
  elapsed: run.elapsed(),
  campaign: run.campaign(),
  log: run.log(),
});

// Keyed by the id, so adding one to its type without listing it here does not compile.
const PICKS: Record<SkirmishPick, true> = { lung: true, skin: true };
const MODES: Record<CampaignMode, true> = {
  life: true,
  skin: true,
  battle: true,
  outcome: true,
  done: true,
};

/** Whether the save holds together. May throw on a badly broken one; readSavedRun catches that. */
function isSound(s: SavedRun): boolean {
  const c = s.campaign;
  return (
    // Only a campaign arc is ever held.
    ARCS.some((a) => a.id === s.arc && a.play.kind === "campaign") &&
    VARIANTS.some((v) => v.id === s.variant) &&
    Object.hasOwn(PICKS, s.skirmishPick) &&
    c.schema === 1 &&
    Number.isFinite(s.seed) &&
    c.seed === s.seed &&
    difficultyOf(c) === s.difficulty &&
    c.residualKillChance === PARAMS.residualByVariant[s.variant] &&
    Number.isInteger(c.cycles) &&
    Object.hasOwn(MODES, c.mode) &&
    lifeIsWhole(c.life) &&
    validateCampaign(c).length === 0 &&
    fightCanStart(c) &&
    Number.isFinite(campaignSummary(c).score.total) &&
    logFits(s.log, s.elapsed)
  );
}

/** Every key a fresh week has is there with its kind of value, and the plan's activities exist. */
function lifeIsWhole(life: LifeState): boolean {
  return (
    hasShapeOf(life, createLife({ seed: 1, event: null })) &&
    // activityDef throws on an activity it does not know.
    life.plan.flat().every((p) => activityDef(p.activity))
  );
}

/** Whether `value` has every key of `model`, each the same type. A null in the model allows any value. */
function hasShapeOf(value: unknown, model: unknown): boolean {
  if (model === null) return value !== undefined;
  if (Array.isArray(model)) return Array.isArray(value);
  if (typeof model !== "object") return typeof value === typeof model;
  return (
    typeof value === "object" &&
    value !== null &&
    Object.entries(model).every(([key, m]) =>
      hasShapeOf((value as Record<string, unknown>)[key], m),
    )
  );
}

/** Continue starts a waiting fight over, so what it starts from must build one. */
function fightCanStart(c: Campaign): boolean {
  if (c.mode === "skin")
    return (
      c.skin !== null &&
      // boardById throws on a board it does not know.
      boardById(c.skin.boardId) !== null &&
      SKIN_TIERS.includes(c.skin.tier) &&
      Number.isFinite(c.skin.seed)
    );
  if (c.mode === "battle")
    return (
      c.loadout !== null &&
      Number.isFinite(c.loadout.load) &&
      validateBattle(battleFromLoadout(c.loadout)).length === 0
    );
  return true;
}

/** The log runs forward and ends by `elapsed`; otherwise the rebuilt run could not add to it. */
function logFits(log: SessionLog, elapsed: number): boolean {
  const times = [...log.entries.map((e) => e.t), elapsed];
  return (
    log.entries[0]?.type === "session" &&
    times.every((t, i) => Number.isFinite(t) && t >= (times[i - 1] ?? 0))
  );
}

/**
 * The save held in `text`, or null when there is none, another build wrote it, or it is broken.
 * Never throws.
 */
export function readSavedRun(text: string | null): SavedRun | null {
  if (!text) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return null;
    const saved = data as SavedRun;
    if (saved.version !== version) return null;
    const read = {
      ...saved,
      log: readSessionLog(saved.log),
      // Only how the week looked: a broken one goes without taking the summer with it.
      weekView: readWeekView(saved.weekView),
    };
    return isSound(read) ? read : null;
  } catch {
    return null;
  }
}
