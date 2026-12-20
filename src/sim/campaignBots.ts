import { BOTS, playBattle, CHARGE_BOTS } from "./battle/bots";
import {
  createCampaign,
  endWeek,
  lifeAction,
  nextCycle,
  resolveSkin,
  startSkin,
  syncBattle,
  type Campaign,
  type CampaignOptions,
} from "./campaign";
import { doctorPreview } from "./life/body";
import { battleDue } from "./life/loadout";
import {
  advanceDay,
  findPlaced,
  placeActivity,
  placementProblems,
  skipMeds,
  todayDose,
  weekOver,
} from "./life/calendar";
import {
  LIFE_BOTS,
  placeFitting,
  planPlacements,
  type WeekPlan,
} from "./life/bots";
import { activityDef, DOCTOR_ACTIVITY } from "./life/activities";
import type { OfferedActivityId, LifeState } from "./life/types";
import { PARAMS } from "./params";
import { rngFromSeed, rngNext } from "./rng";
import { boardById } from "./skin/boards";
import { playWeekGame, type SkinPlayer, type SkinTier } from "./skin/bots";
import type { SkirmishGame } from "./skirmish";
import type { BattleGrade, BattleOutcome, BattleState } from "./types";

// Headless whole-campaign players for balance checks: a week plan per week, a doctor policy, and
// the thoughtful battle player below for any battle.

export type DoctorPolicy = "early" | "late" | "never";

export interface CampaignPlan extends WeekPlan {
  readonly doctor: DoctorPolicy;
}

export type CampaignBot = (
  roll: () => number,
  life?: LifeState,
) => CampaignPlan;

const withDoctor =
  (bot: string, doctor: DoctorPolicy): CampaignBot =>
  (roll, life) => ({ ...LIFE_BOTS[bot](roll, life), doctor });

const POLICIES: readonly DoctorPolicy[] = ["early", "late", "never"];

export const CAMPAIGN_BOTS: Record<string, CampaignBot> = {
  home: withDoctor("home", "early"),
  /** Every risky activity; sees the doctor, but late. */
  risky: withDoctor("risky", "late"),
  smarter: withDoctor("smarter", "early"),
  /** Coin flips for the activities and meds, and any doctor policy. */
  mixed: (roll, life) => ({
    ...LIFE_BOTS.mixed(roll, life),
    doctor: POLICIES[Math.floor(roll() * POLICIES.length)],
  }),
  /** Smarter activities, every dose skipped (a test bot: a player never chooses this). */
  skipMeds: withDoctor("smarterSkipMeds", "early"),
  /** Smarter versions, but the sleepover meds stay home and game night runs late. */
  forgetful: withDoctor("forgetful", "early"),
  /** The reference best plan by planned Choices, early doctor. */
  planner: withDoctor("planner", "early"),
  riskyDoctorEarly: withDoctor("risky", "early"),
  riskyNoDoctor: withDoctor("risky", "never"),
};

const RANK: Record<BattleGrade, number> = {
  cleared: 2,
  contained: 1,
  neededBackup: 0,
};

/** The better of the careful line and the charge line, charges spent eagerly. */
export function thoughtfulPlay(
  start: BattleState,
  seed: number,
): { outcome: BattleOutcome; final: BattleState } {
  const [a, b] = [BOTS.careful, BOTS.saveForCharge].map((bot) =>
    playBattle(bot, start, seed, CHARGE_BOTS.eager),
  );
  const key = (o: BattleOutcome) => RANK[o.grade] * 100 + o.tissue.health;
  return key(b.outcome) > key(a.outcome) ? b : a;
}

function setLife(c: Campaign, life: LifeState): Campaign {
  return lifeAction(c, () => ({ state: life, events: [] })).state;
}

/**
 * The offered activities (the doctor aside) in the order the doctor displaces them: the cheapest by
 * energy first, then the lowest points, then the lowest landing odds (for the week-1 offered activities: band,
 * game night, sleepover, yard, lake).
 */
function dropOrder(life: LifeState): OfferedActivityId[] {
  const key = (c: OfferedActivityId) => {
    const d = activityDef(c);
    return [d.energy, d.points, d.exposure.chance];
  };
  return life.offered
    .filter((c) => c !== DOCTOR_ACTIVITY)
    .sort((a, b) => {
      const [x, y] = [key(a), key(b)];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    });
}

/**
 * Books the doctor once it is offered: early policy on the first slot in the early window, late on
 * the first slot after it (else the last day). Empty slots first; if the energy will not stretch,
 * the cheapest activity still to play is dropped and it tries again.
 */
function bookDoctor(life: LifeState, policy: DoctorPolicy): LifeState {
  if (policy === "never" || !life.offered.includes("doctor")) return life;
  if (findPlaced(life, "doctor")) return life;
  const until = doctorPreview(life).earlyUntil ?? life.day;
  const last = PARAMS.life.days - 1;
  const from =
    policy === "early"
      ? life.day
      : Math.min(last, Math.max(life.day, until + 1));
  const to = policy === "early" ? Math.min(last, until) : last;
  for (;;) {
    const slots: { day: number; slot: number; empty: boolean }[] = [];
    for (let day = from; day <= to; day++) {
      for (let slot = 0; slot < PARAMS.life.slotsPerDay; slot++)
        slots.push({
          day,
          slot,
          empty: life.plan[day][slot].activity === "rest",
        });
    }
    slots.sort((x, y) => Number(y.empty) - Number(x.empty));
    const ok = slots.find(
      ({ day, slot }) =>
        placementProblems(life, day, slot, "doctor").length === 0,
    );
    if (ok) return placeActivity(life, ok.day, ok.slot, "doctor").state;
    const cheapest = dropOrder(life)
      .map((activity) => findPlaced(life, activity))
      .find((at) => at && at.day >= life.day);
    if (!cheapest) return life;
    life = placeActivity(life, cheapest.day, cheapest.slot, "rest").state;
  }
}

/** Plays out the campaign's current week with `plan`, doctor policy included. */
export function playLifeWeek(c: Campaign, plan: CampaignPlan): Campaign {
  let life = placeFitting(c.life, planPlacements(plan));
  while (!weekOver(life)) {
    life = bookDoctor(life, plan.doctor);
    if (plan.skipMeds && todayDose(life)?.cause !== "friction")
      life = skipMeds(life).state;
    life = advanceDay(life).state;
  }
  return setLife(c, life);
}

/** Which game the week-end card's skirmish pick takes: the lungs (the default) or the skin. */
export type SkirmishPolicy = SkirmishGame;

/**
 * The skin player: the strongest skin bot, as thoughtfulPlay is the strongest lung player. The
 * lookahead player (#85) is stronger still; skirmishLookahead.balance.test.ts runs it report-only
 * (#104).
 */
const SKIN_PLAYER: SkinTier = "ullage";

/**
 * Plays the week's skin skirmish (campaign in life mode, week over, skirmish due) on the board,
 * germ tier and seed the campaign chose, the germ's dice as the skin screen rolls them, and
 * records it.
 */
export function playSkinWeek(
  c: Campaign,
  player: SkinPlayer = SKIN_PLAYER,
): Campaign {
  const started = startSkin(c).state;
  const skin = started.skin;
  if (!skin) throw new Error("startSkin left no skin game");
  const game = playWeekGame(
    boardById(skin.boardId),
    player,
    skin.tier,
    skin.seed,
  );
  return resolveSkin(
    started,
    game.winner === "player" ? "cleared" : "notCleared",
    game.playerMoves,
  ).state;
}

export interface PlayCampaignOptions extends Omit<CampaignOptions, "seed"> {
  /** Omitted = lung, the week-end card's default pick. */
  readonly skirmish?: SkirmishPolicy;
  /** Who plays the skin skirmishes; omitted = SKIN_PLAYER. */
  readonly skinPlayer?: SkinPlayer;
}

/**
 * Plays a whole campaign with `bot`, every battle by thoughtfulPlay and every skin skirmish by
 * playSkinWeek. Options as createCampaign (seed aside), e.g. one week with reservoirs carried in,
 * plus the skirmish policy.
 */
export function playCampaign(
  bot: CampaignBot,
  seed: number,
  { skirmish = "lung", skinPlayer, ...opts }: PlayCampaignOptions = {},
  /** Called with each battle's opening state before it is played (for surveys); never for skin. */
  onBattle?: (start: BattleState) => void,
): Campaign {
  let rng = rngFromSeed(seed * 31 + 7);
  const roll = () => {
    const r = rngNext(rng);
    rng = r.rng;
    return r.value;
  };
  let c = createCampaign({ ...opts, seed }).state;
  while (c.mode !== "done") {
    c = playLifeWeek(c, bot(roll, c.life));
    if (skirmish === "skin" && battleDue(c.life).battleKind === "skirmish") {
      c = nextCycle(playSkinWeek(c, skinPlayer)).state;
      continue;
    }
    c = endWeek(c).state;
    if (c.mode === "battle") {
      onBattle?.(c.battle as BattleState);
      c = syncBattle(
        c,
        thoughtfulPlay(c.battle as BattleState, seed).final,
      ).state;
    }
    c = nextCycle(c).state;
  }
  return c;
}
