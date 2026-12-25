import {
  createCampaign,
  endWeek,
  lifeAction,
  nextCycle,
  resolveSkin,
  restartBattle,
  startSkin,
  syncBattle,
  type Campaign,
  type CampaignEvent,
  type CampaignStep,
} from "../sim/campaign";
import type { CarriedReservoir } from "../sim/life/loadout";
import type { EventId, LifeState, LifeStep } from "../sim/life/types";
import {
  appendEntry,
  createSessionLog,
  exportSessionLog,
  logStep,
  type SessionEntry,
  type SessionLog,
} from "../sim/sessionLog";
import type { BattleState, Coord, Order, ChargeOrder } from "../sim/types";
import { PARAMS } from "../sim/params";
import { dosesForMed } from "./campaignModel";
import type { ArcId, VariantId } from "./arcs";
import type { SkirmishPick } from "./lifeWeek";
import type { SavedRun } from "./savedRun";
import type { WeekView } from "./weekView";
import { difficultyOf, type DifficultyId } from "../sim/difficulty";
import { resumeTarget, type ResumeTarget } from "./arcModel";

/** Facilitator switches, shared by every screen of a page session. */
export const settings = { brought: true, probe: false };

export interface RunOptions {
  readonly seed: number;
  /** Which arc and CGD variant this run belongs to (best scores key on them); default summer, xl. */
  readonly arc?: ArcId;
  readonly variant?: VariantId;
  /** Omitted = standard. Only the campaign arc offers a harder summer. */
  readonly difficulty?: DifficultyId;
  readonly reservoirs?: readonly CarriedReservoir[];
  /** Debug start: the first week's med level, 0..1. */
  readonly med?: number;
  readonly energy?: number;
  /** Debug start: which week's hand the first life deals (?week=2), default 1. */
  readonly week?: number;
  /** Debug start: the goal target (?goal=N), in place of PARAMS.life.goalTarget. */
  readonly goalTarget?: number;
  /** Debug start: the first week's life event (?event=), null for none; omitted draws by seed. */
  readonly event?: EventId | null;
  /** ?mode=life: the calendar on its own, its battle a separate debug screen. */
  readonly standalone?: boolean;
  readonly now?: () => number;
}

export interface TurnInfo {
  readonly turn: number;
  readonly orders: readonly Order[];
  readonly chargeOrder: ChargeOrder | null;
  readonly planningMs: number;
  readonly playbackMs: number;
  /** The turn's playback was skipped (Skip, or reduced motion). */
  readonly skipped: boolean;
  readonly replays: number;
  readonly speed: number;
  /** Played by Skip ahead (#101) rather than Play Turn: replay it with resolveSkippedTurn. */
  readonly skippedAhead?: boolean;
}

/** A battle's placement, as the session log records it. */
export interface PlacementInfo {
  readonly swarms: readonly Coord[];
  readonly planningMs: number;
}

/**
 * The campaign and its session log, held together so every step is logged as it is taken. The
 * Campaign is the one source of truth: screens read it and hand steps back through here.
 */
export interface Run {
  readonly standalone: boolean;
  readonly seed: number;
  readonly arc: ArcId;
  readonly variant: VariantId;
  readonly difficulty: DifficultyId;
  campaign(): Campaign;
  /** Events of the latest step (a fresh week's opening symptoms, for one). */
  lastEvents(): readonly CampaignEvent[];
  log(): SessionLog;
  /** Milliseconds since the run began; a rebuilt run counts on from its saved time. */
  elapsed(): number;
  life(step: (l: LifeState) => LifeStep): CampaignStep;
  endWeek(): CampaignStep;
  /** Hands back the battle the controller resolved. */
  finishBattle(battle: BattleState): CampaignStep;
  next(): CampaignStep;
  /** Where the week-end card sends a skirmish; kept for the rest of the run. */
  skirmishPick(): SkirmishPick;
  setSkirmishPick(pick: SkirmishPick): void;
  /** How the week screen last showed the current week; null when it has not shown it yet. */
  weekView(): WeekView | null;
  /** Keeps the week screen's view, for the current week only. */
  setWeekView(view: Omit<WeekView, "cycle">): void;
  /** Commits the week to its skin skirmish; the campaign decides the board, tier and seed. */
  startSkin(): CampaignStep;
  /** Hands back the skin skirmish played, as a skirmish outcome. */
  resolveSkin(grade: "cleared" | "notCleared", moves: number): CampaignStep;
  /**
   * Records a Continue on the held run. A fight left mid-play (skin game, lung skirmish or full
   * battle) starts over, so the log closes the abandoned game and opens the new one.
   */
  resume(target: ResumeTarget): void;
  /**
   * Starts the fight in play over from turn 1 (the game menu's Start this fight over). The log
   * notes the reset, then closes the abandoned game and opens the new one, as a Continue does.
   */
  restartFight(wasTurn: number): void;
  turn(info: TurnInfo): void;
  /** Logs where the swarms were placed, when Play starts turn 1 of a battle with placement. */
  placement(info: PlacementInfo): void;
  probe(turn: number, note: string): void;
  ui(action: string, detail: string): void;
  exportJson(): string;
  /** Calls `listener` after each change to the run, in place of any earlier listener; null stops. */
  onChange(listener: (() => void) | null): void;
}

/** What a run starts from: a new campaign's first step, or a saved one as it was left. */
interface RunStart extends Omit<SavedRun, "version" | "seed" | "difficulty"> {
  readonly standalone: boolean;
  readonly events: readonly CampaignEvent[];
}

/** A new run, from week 1 (or the debug start the options ask for). */
export function createRun(opts: RunOptions): Run {
  const variant = opts.variant ?? "xl";
  const first = createCampaign({
    seed: opts.seed,
    residualKillChance: PARAMS.residualByVariant[variant],
    reservoirs: opts.reservoirs,
    energy: opts.energy,
    goalTarget: opts.goalTarget,
    event: opts.event,
    difficulty: opts.difficulty,
    week: opts.week,
    doses: opts.med === undefined ? undefined : dosesForMed(opts.med),
  });
  const { seed, cycles } = first.state;
  return startRun(
    {
      standalone: opts.standalone ?? false,
      arc: opts.arc ?? "summer",
      variant,
      campaign: first.state,
      events: first.events,
      log: logStep(
        createSessionLog(seed, cycles, 0, difficultyOf(first.state)),
        first,
        0,
      ),
      skirmishPick: "lung",
      weekView: null,
      elapsed: 0,
    },
    opts.now,
  );
}

/**
 * A saved run (savedRun.ts), working again: same campaign and log, its clock carrying on from the
 * saved time. The latest step's events are not saved, so `lastEvents` is empty until the next step.
 */
export const rebuildRun = (saved: SavedRun, now?: () => number): Run =>
  startRun({ ...saved, standalone: false, events: [] }, now);

function startRun(
  start: RunStart,
  now: () => number = () => performance.now(),
): Run {
  const t0 = now();
  const elapsed = () => start.elapsed + Math.max(0, Math.round(now() - t0));
  let { campaign, events, log } = start;
  let changed: (() => void) | null = null;
  const add = (e: SessionEntry) => {
    log = appendEntry(log, e);
    changed?.();
  };
  const take = (step: CampaignStep): CampaignStep => {
    campaign = step.state;
    events = step.events;
    log = logStep(log, step, elapsed());
    changed?.();
    return step;
  };
  let pick = start.skirmishPick;
  let view = start.weekView;
  return {
    standalone: start.standalone,
    seed: campaign.seed,
    arc: start.arc,
    variant: start.variant,
    difficulty: difficultyOf(campaign),
    campaign: () => campaign,
    lastEvents: () => events,
    log: () => log,
    elapsed,
    life: (step) => take(lifeAction(campaign, step)),
    endWeek: () => take(endWeek(campaign)),
    finishBattle: (battle) => take(syncBattle(campaign, battle)),
    next: () => take(nextCycle(campaign)),
    skirmishPick: () => pick,
    setSkirmishPick(p) {
      pick = p;
      changed?.();
    },
    weekView: () => (view?.cycle === campaign.cycle ? view : null),
    setWeekView(v) {
      const next = { ...v, cycle: campaign.cycle };
      // The screen hands its view back on every draw, mostly the same one.
      if (JSON.stringify(next) === JSON.stringify(view)) return;
      view = next;
      changed?.();
    },
    startSkin: () => take(startSkin(campaign)),
    resolveSkin: (grade, moves) => take(resolveSkin(campaign, grade, moves)),
    resume(target) {
      if (target !== resumeTarget(campaign))
        throw new Error(
          `cannot continue to ${target} from ${campaign.mode} mode`,
        );
      // Only a fight still in play starts over; a finished one is shown as it ended.
      const restart =
        campaign.mode === "skin" || campaign.mode === "battle"
          ? restartBattle(campaign)
          : null;
      add({ t: elapsed(), type: "ui", action: "continue", detail: target });
      if (restart) take(restart);
    },
    restartFight(wasTurn) {
      if (campaign.mode !== "battle")
        throw new Error(`no fight in play (${campaign.mode} mode)`);
      const restart = restartBattle(campaign);
      add({
        t: elapsed(),
        type: "ui",
        action: "reset",
        detail: `fight restarted from turn 1 (was turn ${wasTurn})`,
      });
      take(restart);
    },
    turn(info) {
      add({ t: elapsed(), cycle: campaign.cycle, type: "turn", ...info });
    },
    placement(info) {
      add({ t: elapsed(), cycle: campaign.cycle, type: "placement", ...info });
    },
    probe(turn, note) {
      add({
        t: elapsed(),
        cycle: campaign.cycle,
        type: "probe",
        turn,
        correct: null,
        note,
      });
    },
    ui(action, detail) {
      add({ t: elapsed(), type: "ui", action, detail });
    },
    exportJson: () => exportSessionLog(log),
    onChange(listener) {
      changed = listener;
    },
  };
}
