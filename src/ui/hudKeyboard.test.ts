// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHARGE_TEXT,
  createHud,
  PLAY_KEY,
  PLAY_TURN_LABEL,
  playTitle,
  WALL_OFF_LABEL,
  type Hud,
  type HudModel,
} from "./hud";

// The battle bar and side panel for a keyboard player: controls that survive an update (a rebuilt
// one would drop focus to the page body, and the next Enter would play the turn), and key names.

const model: HudModel = {
  turn: 2,
  over: false,
  maxTurns: 6,
  next: { text: "", aria: "" },
  kind: "full",
  canEndTurn: true,
  canSkipAhead: false,
  orders: ["s1", "s2"].map((swarmId) => ({
    swarmId,
    label: "no order",
    ready: false,
    idle: true,
    busy: false,
    selected: false,
  })),
  charges: [
    { charge: "antifungal", label: "Kill mold", count: 1, selected: false },
  ],
  noTargets: false,
  chargeOrder: null,
  chargeOrderCard: null,
  holding: 2,
  hint: "",
  info: null,
  key: {
    heatLevels: [],
    forecast: false,
    glow: false,
    charges: true,
    kinds: [],
    incoming: false,
    incomingBlocked: false,
  },
  odds: [],
  problems: [],
  wall: null,
  forecast: null,
  playback: { playing: false, speed: 1, canReplay: false, turn: 2 },
};

let hud: Hud;
let root: HTMLElement;
const button = (text: string) =>
  [...root.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(text),
  )!;

beforeEach(() => {
  root = document.createElement("div");
  const [scroll, bar, dock] = [0, 1, 2].map(() =>
    document.createElement("div"),
  );
  root.append(scroll, bar, dock);
  document.body.append(root);
  const none = vi.fn();
  hud = createHud(
    { scroll, bar, dock },
    {
      onEndTurn: none,
      onSkipAhead: none,
      onSkip: none,
      onReplay: none,
      onSpeed: none,
      onSelect: none,
      onWallOff: none,
      onPickCharge: none,
      onClearChargeOrder: none,
      onHelp: none,
    },
  );
  hud.update(model);
});
afterEach(() => root.remove());

describe("the HUD for a keyboard player", () => {
  it("keeps focus on a charge button and shows its new state", () => {
    const b = button("Kill mold");
    b.focus();
    hud.update({
      ...model,
      charges: [{ ...model.charges[0]!, selected: true }],
    });
    expect(document.activeElement).toBe(b);
    expect(b.textContent).toBe(CHARGE_TEXT.putBack("Kill mold"));
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps focus on a swarm's order row, also when the charge row joins it", () => {
    const b = button("Swarm 2");
    b.focus();
    hud.update({
      ...model,
      orders: [
        model.orders[0]!,
        { ...model.orders[1]!, label: "move", ready: true, selected: true },
      ],
      chargeOrder: { charge: "antifungal", detail: "-> x", problem: null },
    });
    expect(document.activeElement).toBe(b);
    expect(b.textContent).toContain("move");
    expect(b.getAttribute("aria-pressed")).toBe("true");
    expect(root.textContent).toContain("-> x");
    hud.update(model);
    expect(document.activeElement).toBe(b);
    expect(root.textContent).not.toContain("-> x");
  });

  it("names P on the main button, while placing too", () => {
    const play = button(PLAY_TURN_LABEL);
    expect(play.getAttribute("aria-keyshortcuts")).toBe(PLAY_KEY);
    expect(play.title).toBe(playTitle(false));
    hud.update({ ...model, placing: true });
    expect(play.title).toBe(playTitle(true));
    for (const t of [playTitle(false), playTitle(true)])
      expect(t).toContain(`(${PLAY_KEY})`);
  });

  it("names no key on Wall off", () => {
    hud.update({
      ...model,
      wall: { swarmId: "s1", queued: false, reason: null, lines: [] },
    });
    expect(button(WALL_OFF_LABEL).textContent).toBe(WALL_OFF_LABEL);
    expect(WALL_OFF_LABEL).not.toContain("(");
  });
});
