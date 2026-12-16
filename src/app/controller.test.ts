import { describe, expect, it } from "vitest";
import { battleSettings } from "../sim/params";
import { battleFromLoadout } from "../sim/battle/setup";
import { firstBoardLoadout, loadScenario } from "../sim/scenarios";
import { engulfTargets } from "../sim/battle/orders";
import type { BattleState } from "../sim/types";
import { DIGEST_AHEAD_LINE } from "./info";
import {
  createController,
  describeEvent,
  moveRangeLine,
  oddsFor,
  chargeOrderCardFor,
  tapTile,
  toggleWallOff,
  type OrderUi,
} from "./controller";

const base = loadScenario("first-board", 1) as BattleState;
const loaded: BattleState = {
  ...base,
  swarms: base.swarms.map((s) =>
    s.id === "s3" ? { ...s, load: [{ kind: "aspergillus", size: 2 }] } : s,
  ),
};
const at = loaded.swarms[2]!.at;

describe("tapping the selected swarm's own tile", () => {
  const sel = (id: string, orders: OrderUi["orders"] = []): OrderUi => ({
    orders,
    selected: id,
    charge: null,
    chargeOrder: null,
  });

  it("clears a queued move, then deselects", () => {
    const s1 = base.swarms[0]!.at;
    let ui = sel("s1", [
      { type: "move", swarmId: "s1", to: { x: s1.x, y: s1.y - 1 } },
    ]);
    ui = tapTile(base, ui, s1);
    expect(ui.orders).toEqual([]);
    expect(ui.selected).toBe("s1");
    ui = tapTile(base, ui, s1);
    expect(ui.selected).toBeNull();
  });

  it("never queues a hold, even for a loaded swarm", () => {
    let ui = sel("s3");
    ui = tapTile(loaded, ui, at);
    expect(ui.orders).toEqual([]);
    expect(ui.selected).toBeNull();
  });

  it("clears a queued wall off too, which the W key sets", () => {
    let ui = toggleWallOff(loaded, sel("s3"), "s3");
    expect(ui.orders.map((o) => o.type)).toEqual(["wallOff"]);
    ui = tapTile(loaded, ui, at);
    expect(ui.orders).toEqual([]);
  });
});

describe("controller", () => {
  it("queues wall off for the selected swarm and previews the heat", () => {
    const c = createController(
      () => loaded,
      () => {},
    );
    c.select("s3");
    expect(c.wallCard()?.queued).toBe(false);
    c.wallOff();
    expect(c.orders().map((o) => o.type)).toEqual(["wallOff"]);
    expect(c.wallCard()?.queued).toBe(true);
    expect(c.forecast()?.rising.some((r) => r.at.x === at.x)).toBe(true);
    c.wallOff();
    expect(c.orders()).toEqual([]);
  });

  it("ends the battle after the last turn and locks ordering", () => {
    const c = createController(
      () => loaded,
      () => {},
      { reducedMotion: true },
    );
    for (let i = 0; i < 12 && !c.over(); i++) c.endTurn();
    expect(c.over()).toBe(true);
    expect(c.outcome()).not.toBeNull();
    expect(c.canEndTurn()).toBe(false);
    c.select("s1");
    expect(c.selected()).toBeNull();
  });
});

describe("charge orders", () => {
  const make = () =>
    createController(
      () => base,
      () => {},
      { reducedMotion: true },
    );

  it("picks a charge, queues a dose on a target tap and replaces it with another", () => {
    const c = make();
    expect(c.charges().map((x) => x.charge)).toEqual([
      "antibacterial",
      "antifungal",
    ]);
    c.pickCharge("antibacterial");
    const p1 = base.germs[0]!.at;
    expect(c.dose().targets).toContainEqual(p1);
    c.tap(p1);
    expect(c.chargeOrder()).toMatchObject({
      charge: "antibacterial",
      germId: "p1",
    });
    expect(c.dose().queued).toEqual(p1);
    c.pickCharge("antibacterial");
    c.tap(base.germs[3]!.at);
    expect(c.chargeOrder()).toMatchObject({
      charge: "antibacterial",
      germId: "p4",
    });
    c.clearChargeOrder();
    expect(c.chargeOrder()).toBeNull();
  });

  it("puts the charge back when the tap is not a target", () => {
    const c = make();
    c.pickCharge("antifungal");
    c.tap(base.swarms[0]!.at);
    expect(c.chargeOrder()).toBeNull();
    expect(c.charges().every((x) => !x.selected)).toBe(true);
    expect(c.selected()).toBe("s1");
  });

  it("resolves the dose with the turn and spends the charge", () => {
    const c = make();
    c.pickCharge("antibacterial");
    c.tap(base.germs[0]!.at);
    c.endTurn();
    expect(c.state().germs.some((p) => p.id === "p1")).toBe(false);
    expect(c.state().meds.charges.antibacterial).toBe(0);
    expect(c.chargeOrder()).toBeNull();
  });

  it("refuses an end turn whose dose is invalid and says why", () => {
    const c = make();
    c.pickCharge("antibacterial");
    c.tap(base.germs[0]!.at);
    c.select("s1");
    c.tap({ x: 1, y: 3 });
    c.tap(base.germs[0]!.at);
    c.endTurn();
    expect(c.problems().some((t) => t.includes("engulfing"))).toBe(true);
    expect(c.state().turn).toBe(1);
  });

  it("describes the card and the log lines", () => {
    const card = chargeOrderCardFor(
      base,
      [],
      {
        type: "charge",
        charge: "antibacterial",
        target: "germ",
        germId: "p1",
      },
      false,
    );
    expect(card?.text).toContain("Kills it, no dice.");
    expect(
      describeEvent({
        type: "ChargeUsed",
        charge: "antifungal",
        target: "germ",
        at: { x: 1, y: 1 },
        germId: "p2",
        swarmId: null,
      }),
    ).toContain("antifungal");
    expect(
      describeEvent({
        type: "Revealed",
        germId: "p5",
        at: { x: 1, y: 1 },
        kind: "strep",
        size: 2,
        swarmId: "s1",
      }),
    ).toContain("revealed");
  });
});

describe("engulf odds with the new rules", () => {
  it("words the move range from 2, less the load", () => {
    // s3 beside the sealed mold p2 (5,2): engulfing it would load s3 and cut its range to 1.
    const b = battleFromLoadout({ ...firstBoardLoadout(1), newRules: true });
    const beside: BattleState = {
      ...b,
      swarms: b.swarms.map((s) =>
        s.id === "s3" ? { ...s, at: { x: 5, y: 3 } } : s,
      ),
    };
    expect(oddsFor(beside, [], "s3", "p2", null, false)?.text).toContain(
      moveRangeLine(2, 1),
    );
  });
});

describe("engulf odds and the digest turn", () => {
  const text = (b: BattleState) => {
    const t = engulfTargets(b, "s1")[0]!;
    return oddsFor(b, [], "s1", t.germId, t.from, false)?.text ?? "";
  };

  it("says a skirmish engulf keeps the swarm busy next turn", () => {
    const skirmish = { ...base, settings: battleSettings("skirmish") };
    expect(text(skirmish)).toContain(DIGEST_AHEAD_LINE);
    expect(text(base)).not.toContain(DIGEST_AHEAD_LINE);
  });
});
