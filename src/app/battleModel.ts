import { stallChance } from "../sim/battle/intents";
import { PARAMS } from "../sim/params";
import type { MedCharges } from "../sim/types";
import type { StatusCell, StatusModel } from "../ui/statusStrip";
import { chargesText, MED_LABEL, medDoses, medStateWord } from "./lifeOdds";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";

// Pure builder for the battle screen's status strip (B1a design, section 2.3).

export interface BattleStatusInput {
  /** Tissue health now (live while a turn plays). */
  readonly tissue: number;
  /** Tissue the next inflammation tick will cost. */
  readonly damage: number;
  /** Medication level, 0..1. */
  readonly medLevel: number;
  readonly charges: MedCharges;
  /** The week's Choices so far, or null in a standalone battle (no Score cell). */
  readonly choices: number | null;
  /** Arc 1, part A: no one knew about CGD yet, so the Medication cell reads "none". */
  readonly noMedication?: boolean;
}

export function tissueState(tissue: number): string {
  if (tissue <= PARAMS.outcome.backupTissueHealth) return "backup coming";
  return tissue >= PARAMS.maxTissueHealth * 0.8 ? "healthy" : "strained";
}

export function inflammationState(damage: number): "calm" | "warm" | "hot" {
  return damage <= 0 ? "calm" : damage < 3 ? "warm" : "hot";
}

const medHold = (level: number) =>
  level > 0
    ? `Each germ has a ${Math.round(stallChance(level) * 100)}% chance of being held back each turn.`
    : "Nothing holds the germs back.";

const chargeCount = (c: MedCharges) =>
  c.antibacterial + c.antifungal + c.strong;

export function battleStatusModel(i: BattleStatusInput): StatusModel {
  const max = PARAMS.maxTissueHealth;
  const tissue = Math.max(0, i.tissue);
  const loss = Math.min(tissue, Math.max(0, i.damage));
  const heat = inflammationState(i.damage);
  const window = PARAMS.life.meds.window;
  const doses = medDoses(i.medLevel);
  const n = chargeCount(i.charges);

  const medication: StatusCell = i.noMedication
    ? {
        id: "medication",
        label: MED_LABEL.label,
        value: "none",
        state: "none",
        showState: false,
        bar: null,
        color: "med",
        explain: "No one knew about CGD yet, so there was no daily medicine.",
      }
    : {
        id: "medication",
        label: MED_LABEL.label,
        value: `${doses}/${window}`,
        state: medStateWord(doses, window),
        showState: doses < window,
        bar: { kind: "segments", count: window, solid: doses, ghost: doses },
        color: "med",
        explain: `${medHold(i.medLevel)} Charges come from doses taken: ${n} ${n === 1 ? "charge" : "charges"} (${chargesText(i.charges)}).`,
      };

  const cells: StatusCell[] = [
    {
      id: "tissue",
      label: "Tissue",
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
      explain: `Tissue health out of ${max}. Heat and loose germs wear it down. Each point kept adds ${PARAMS.score.perTissue} to the ${OUTCOME_SCORE_LABEL}. The notch marks where backup is called.`,
    },
    {
      id: "inflammation",
      label: "Inflammation",
      value: heat === "calm" ? "none" : `-${i.damage} next turn`,
      state: heat,
      showState: heat !== "calm",
      bar: {
        kind: "segments",
        count: 3,
        solid: Math.min(3, Math.max(0, i.damage)),
        ghost: Math.min(3, Math.max(0, i.damage)),
      },
      color: "heat",
      explain:
        "Heat from crowding, loads and germs. Hot tiles cost tissue every turn." +
        (i.damage > 0 ? ` Next turn it costs ${i.damage} tissue.` : ""),
    },
    medication,
  ];
  if (i.choices !== null) {
    cells.push({
      id: "score",
      label: CHOICES_SCORE_LABEL,
      value: `${i.choices}`,
      state: `${OUTCOME_SCORE_LABEL} next`,
      showState: false,
      bar: null,
      color: "goal",
      explain:
        "Your Choices score for this week. The Outcome score is added when the fight ends.",
    });
  }
  return { cells };
}
