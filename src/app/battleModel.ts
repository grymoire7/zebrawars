import { stallChance } from "../sim/battle/intents";
import { PARAMS } from "../sim/params";
import type { MedCharges } from "../sim/types";
import type { StatusCell, StatusModel } from "../ui/statusStrip";
import {
  chargesText,
  MED_LABEL,
  MED_STATE,
  medDoses,
  medStateWord,
} from "./lifeOdds";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";

// Pure builder for the battle screen's status strip (B1a design, section 2.3).

export interface BattleStatusInput {
  /** Tissue health now (live while a turn plays). */
  readonly tissue: number;
  /** Tissue the next inflammation tick will cost (the worst case). */
  readonly damage: number;
  /** What it costs if every kill roll kills (#82); defaults to `damage`. */
  readonly leastDamage?: number;
  /** Medication level, 0..1. */
  readonly medLevel: number;
  readonly charges: MedCharges;
  /** The week's Choices so far, or null in a standalone battle (no Score cell). */
  readonly choices: number | null;
  /** Arc 1, part A: no one knew about CGD yet, so the Medication cell reads "none". */
  readonly noMedication?: boolean;
}

/** The battle strip's words, by cell: label, state words and the explain line's pieces. */
export const BATTLE_STATUS_COPY = {
  tissue: {
    label: "Tissue",
    healthy: "healthy",
    strained: "strained",
    backupComing: "backup coming",
    explain: (max: number, perPoint: number): string =>
      `Tissue health out of ${max}. Heat and loose germs wear it down. Each point kept adds ${perPoint} to the ${OUTCOME_SCORE_LABEL}. The notch marks where backup is called.`,
  },
  inflammation: {
    label: "Inflammation",
    state: { calm: "calm", warm: "warm", hot: "hot" },
    none: "none",
    nextTurn: (damage: number, least = damage): string =>
      least >= damage
        ? `-${damage} next turn`
        : least === 0
          ? `up to -${damage} next turn`
          : `-${least} to -${damage} next turn`,
    explain:
      "Heat from crowding, loads and germs. Hot tiles cost tissue every turn.",
    costs: (damage: number, least = damage): string =>
      least >= damage
        ? ` Next turn it costs ${damage} tissue.`
        : ` Next turn it costs ${least === 0 ? "up to" : `${least} to`} ${damage} tissue, less if a swallowed germ dies.`,
  },
  medication: {
    noMedicine: "No one knew about CGD yet, so there was no daily medicine.",
    hold: (pct: number): string =>
      `Each germ has a ${pct}% chance of being held back each turn.`,
    nothingHolds: "Nothing holds the germs back.",
    charges: (n: number, list: string): string =>
      `Charges come from doses taken: ${n} ${n === 1 ? "charge" : "charges"} (${list}).`,
  },
  score: {
    state: `${OUTCOME_SCORE_LABEL} next`,
    explain: `Your ${CHOICES_SCORE_LABEL} for this week. The ${OUTCOME_SCORE_LABEL} is added when the fight ends.`,
  },
} as const;

const C = BATTLE_STATUS_COPY;

export function tissueState(tissue: number): string {
  if (tissue <= PARAMS.outcome.backupTissueHealth) return C.tissue.backupComing;
  return tissue >= PARAMS.maxTissueHealth * 0.8
    ? C.tissue.healthy
    : C.tissue.strained;
}

export function inflammationState(damage: number): "calm" | "warm" | "hot" {
  return damage <= 0 ? "calm" : damage < 3 ? "warm" : "hot";
}

const medHold = (level: number) =>
  level > 0
    ? C.medication.hold(Math.round(stallChance(level) * 100))
    : C.medication.nothingHolds;

const chargeCount = (c: MedCharges) =>
  c.antibacterial + c.antifungal + c.strong;

export function battleStatusModel(i: BattleStatusInput): StatusModel {
  const max = PARAMS.maxTissueHealth;
  const tissue = Math.max(0, i.tissue);
  const loss = Math.min(tissue, Math.max(0, i.damage));
  const heat = inflammationState(i.damage);
  const least = Math.min(i.damage, i.leastDamage ?? i.damage);
  const window = PARAMS.life.meds.window;
  const doses = medDoses(i.medLevel);
  const n = chargeCount(i.charges);

  const medication: StatusCell = i.noMedication
    ? {
        id: "medication",
        label: MED_LABEL.label,
        value: MED_STATE.none,
        state: MED_STATE.none,
        showState: false,
        bar: null,
        color: "med",
        explain: C.medication.noMedicine,
      }
    : {
        id: "medication",
        label: MED_LABEL.label,
        value: `${doses}/${window}`,
        state: medStateWord(doses, window),
        showState: doses < window,
        bar: { kind: "segments", count: window, solid: doses, ghost: doses },
        color: "med",
        explain: `${medHold(i.medLevel)} ${C.medication.charges(n, chargesText(i.charges))}`,
      };

  const cells: StatusCell[] = [
    {
      id: "tissue",
      label: C.tissue.label,
      value: `${tissue}/${max}`,
      state: tissueState(tissue),
      showState: tissue < max * 0.8,
      bar: {
        kind: "fill",
        solid: (tissue - loss) / max,
        ghost: tissue / max,
        notch: PARAMS.outcome.backupTissueHealth / max,
      },
      color: "tissue",
      explain: C.tissue.explain(max, PARAMS.score.perTissue),
    },
    {
      id: "inflammation",
      label: C.inflammation.label,
      value:
        heat === "calm"
          ? C.inflammation.none
          : C.inflammation.nextTurn(i.damage, least),
      state: C.inflammation.state[heat],
      showState: heat !== "calm",
      bar: {
        kind: "segments",
        count: 3,
        solid: Math.min(3, Math.max(0, least)),
        ghost: Math.min(3, Math.max(0, i.damage)),
      },
      color: "heat",
      explain:
        C.inflammation.explain +
        (i.damage > 0 ? C.inflammation.costs(i.damage, least) : ""),
    },
    medication,
  ];
  if (i.choices !== null) {
    cells.push({
      id: "score",
      label: CHOICES_SCORE_LABEL,
      value: `${i.choices}`,
      state: C.score.state,
      showState: false,
      bar: null,
      color: "goal",
      explain: C.score.explain,
    });
  }
  return { cells };
}
