import { describe, expect, it } from "vitest";
import { duelBoard, firstBoardFixed } from "../sim/battle/testSupport";
import {
  engulfTargets,
  moveOptions,
  orderProblems,
} from "../sim/battle/orders";
import { inflammationPreview } from "../sim/battle/resolve";
import { telegraph } from "../sim/battle/intents";
import { CHARGE_KINDS } from "../sim/battle/chargeOrder";
import type { BattleState, ChargeOrder, Order } from "../sim/types";
import { chargeOrderCardFor, chargeOrderTarget, oddsFor } from "./controller";
import {
  biteCancelsLine,
  BUSY_HINT,
  forecastLine,
  infoFor,
  pairOddsLine,
  slowedText,
  wallOffLines,
} from "./info";
import { WALL_OFF_IS_THE_BODYS, wallOffPreview } from "../sim/battle/orders";

/** An internal id: a swarm's (s1), a germ's (p2) or a granuloma's (g3). */
const ID = /\b[spg]\d+\b/i;

/** Every string the cards, the charge row and the refusals show for `b` with `orders`. */
function shown(b: BattleState, orders: readonly Order[]): string[] {
  const out: string[] = [];
  const marks = telegraph(b, orders, null);
  const refs = [
    ...b.swarms.map((s) => ({ kind: "swarm" as const, id: s.id })),
    ...b.germs.map((g) => ({ kind: "germ" as const, id: g.id })),
    ...marks
      .filter((m) => m.type === "arrive")
      .map((m) => ({ kind: "arrival" as const, id: m.germId })),
  ];
  for (const ref of refs) {
    const card = infoFor(b, marks, ref, orders);
    if (card) out.push(card.title, card.sub, ...card.lines);
  }
  for (const s of b.swarms) {
    for (const g of b.germs) {
      const from = engulfTargets(b, s.id).find((t) => t.germId === g.id)?.from;
      const o = oddsFor(b, orders, s.id, g.id, from ?? null, false);
      if (o) out.push(o.title, o.germ, o.text);
    }
    const wall = wallOffPreview(b, s.id);
    if (wall) out.push(...wallOffLines(s.id, wall), wall.reason ?? "");
  }
  const charges: ChargeOrder[] = CHARGE_KINDS.flatMap((charge) => [
    ...b.germs.map((g) => ({
      type: "charge" as const,
      charge,
      target: "germ" as const,
      germId: g.id,
    })),
    ...b.swarms.map((s) => ({
      type: "charge" as const,
      charge,
      target: "load" as const,
      swarmId: s.id,
    })),
  ]);
  for (const c of charges) {
    const card = chargeOrderCardFor(b, orders, c, false);
    if (card) out.push(card.title, card.text);
    out.push(chargeOrderTarget(b, c));
  }
  out.push(forecastLine(inflammationPreview(b, orders)) ?? "");
  return out;
}

describe("internal ids in player-facing text", () => {
  const duel = duelBoard(1);
  const loaded: BattleState = {
    ...duel,
    swarms: duel.swarms.map((s) => ({
      ...s,
      load: [{ kind: "aspergillus", size: 2 }],
    })),
    arrivals: duel.swarms.map((s) => ({
      turn: duel.turn,
      kind: "strep" as const,
      size: 1,
      door: s.at,
    })),
  };
  const engulfs = (b: BattleState): Order[] =>
    b.swarms.flatMap((s) =>
      engulfTargets(b, s.id)
        .slice(0, 1)
        .map((t) => ({
          type: "engulf" as const,
          swarmId: s.id,
          germId: t.germId,
          from: t.from,
        })),
    );

  it("never reach the cards, the charge row, the forecast or a refusal", () => {
    for (const b of [duel, loaded, firstBoardFixed(1), firstBoardFixed(2)]) {
      for (const orders of [[], engulfs(b)]) {
        const text = shown(b, orders);
        expect(text.length).toBeGreaterThan(20);
        expect(text.filter((t) => ID.test(t))).toEqual([]);
      }
    }
  });

  it("never reach a refused turn", () => {
    const s = duel.swarms;
    const to = moveOptions(duel, "s1")[0]!.at;
    const problems = orderProblems(duel, [
      { type: "move", swarmId: "s1", to },
      { type: "move", swarmId: "s1", to },
      { type: "move", swarmId: "s2", to: s[2]!.at },
      { type: "wallOff", swarmId: "s3" },
    ]);
    expect(problems.length).toBeGreaterThan(1);
    expect(problems.filter((t) => ID.test(t))).toEqual([]);
    expect(WALL_OFF_IS_THE_BODYS).not.toMatch(ID);
  });

  it("are swarm numbers in the lines about swarms", () => {
    expect(pairOddsLine(["s2", "s3"])).toBe(
      "Pair fight with Swarm 2 and Swarm 3.",
    );
    expect(slowedText(["s1", "s3"], [])).toBe("Slowed: Swarm 1, Swarm 3");
    expect(biteCancelsLine("s2", "spread")).toBe(
      "nothing, Swarm 2 bites it too small to spread",
    );
    expect(BUSY_HINT("s1", "digesting", 1)).toContain("Swarm 1");
  });
});
