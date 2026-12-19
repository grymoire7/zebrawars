import { describe, expect, it } from "vitest";
import { PARAMS } from "../sim/params";
import { chargesText, MED_LABEL, MED_STATE } from "./lifeOdds";
import { CHOICES_SCORE_LABEL } from "./scoreLabels";
import {
  BATTLE_STATUS_COPY as COPY,
  battleStatusModel,
  inflammationState,
  tissueState,
  type BattleStatusInput,
} from "./battleModel";

const base: BattleStatusInput = {
  tissue: 18,
  damage: 0,
  medLevel: 1,
  charges: { antibacterial: 1, antifungal: 2, strong: 0 },
  choices: 215,
};
const cell = (i: BattleStatusInput, id: string) =>
  battleStatusModel(i).cells.find((c) => c.id === id)!;

describe("tissueState", () => {
  it("names the three bands", () => {
    expect(tissueState(20)).toBe(COPY.tissue.healthy);
    expect(tissueState(16)).toBe(COPY.tissue.healthy);
    expect(tissueState(15)).toBe(COPY.tissue.strained);
    expect(tissueState(11)).toBe(COPY.tissue.strained);
    expect(tissueState(PARAMS.outcome.backupTissueHealth)).toBe(
      COPY.tissue.backupComing,
    );
    expect(tissueState(0)).toBe(COPY.tissue.backupComing);
  });
});

describe("inflammationState", () => {
  it("is calm at 0, warm at 1-2, hot at 3+", () => {
    expect(inflammationState(0)).toBe("calm");
    expect(inflammationState(1)).toBe("warm");
    expect(inflammationState(2)).toBe("warm");
    expect(inflammationState(3)).toBe("hot");
    expect(inflammationState(5)).toBe("hot");
  });
});

describe("battleStatusModel", () => {
  it("has Tissue, Inflammation, Medication and Choices score in order", () => {
    expect(battleStatusModel(base).cells.map((c) => c.label)).toEqual([
      COPY.tissue.label,
      COPY.inflammation.label,
      MED_LABEL.label,
      CHOICES_SCORE_LABEL,
    ]);
  });

  it("reads tissue as health out of the maximum with a state word", () => {
    const t = cell(base, "tissue");
    expect(t.value).toBe("18/20");
    expect(t.state).toBe(COPY.tissue.healthy);
  });

  it("ghosts the next tick's loss on the tissue bar", () => {
    const t = cell({ ...base, damage: 2 }, "tissue");
    expect(t.bar).toMatchObject({ kind: "fill", solid: 0.8, ghost: 0.9 });
  });

  it("words the inflammation forecast", () => {
    const calm = cell(base, "inflammation");
    expect(calm.state).toBe(COPY.inflammation.state.calm);
    expect(calm.value).toBe(COPY.inflammation.none);
    const warm = cell({ ...base, damage: 1 }, "inflammation");
    expect(warm.state).toBe(COPY.inflammation.state.warm);
    expect(warm.value).toBe(COPY.inflammation.nextTurn(1));
    expect(cell({ ...base, damage: 4 }, "inflammation").state).toBe(
      COPY.inflammation.state.hot,
    );
  });

  it("gives a range when some heat hangs on a kill roll (#82)", () => {
    const c = cell({ ...base, damage: 2, leastDamage: 1 }, "inflammation");
    expect(c.value).toBe(COPY.inflammation.nextTurn(2, 1));
    expect(c.value).not.toBe(COPY.inflammation.nextTurn(2));
    expect(c.bar).toMatchObject({ kind: "segments", solid: 1, ghost: 2 });
    expect(c.explain).toContain(COPY.inflammation.costs(2, 1));
  });

  it("never says it costs 0 when a kill could clear all the heat", () => {
    expect(COPY.inflammation.nextTurn(2, 0)).not.toContain("-0");
    expect(COPY.inflammation.costs(2, 0)).not.toContain(" 0 ");
  });

  it("counts doses and charges", () => {
    const m = cell(base, "medication");
    expect(m.value).toBe("3/3");
    expect(m.explain).toContain(
      COPY.medication.charges(3, chargesText(base.charges)),
    );
    expect(m.state).toBe(MED_STATE.full);
    const low = cell(
      {
        ...base,
        medLevel: 1 / 3,
        charges: { antibacterial: 0, antifungal: 1, strong: 0 },
      },
      "medication",
    );
    expect(low.value).toBe("1/3");
    expect(low.explain).toContain(
      COPY.medication.charges(
        1,
        chargesText({ antibacterial: 0, antifungal: 1, strong: 0 }),
      ),
    );
    expect(COPY.medication.charges(1, "")).toMatch(/1 charge \(/);
    expect(low.state).toBe(MED_STATE.low);
    expect(cell({ ...base, medLevel: 0 }, "medication").state).toBe(
      MED_STATE.none,
    );
  });

  it("shows the score, and drops the cell in a standalone battle", () => {
    const s = cell(base, "score");
    expect(s.value).toBe("215");
    expect(s.state).toBe(COPY.score.state);
    expect(
      battleStatusModel({ ...base, choices: null }).cells.map((c) => c.id),
    ).toEqual(["tissue", "inflammation", "medication"]);
  });

  it("gives every cell a label, value, state word and explanation", () => {
    for (const c of battleStatusModel(base).cells) {
      expect(c.label && c.value && c.state && c.explain).toBeTruthy();
    }
  });
});
