import type { BattleKind } from "../sim/types";
import { turnText } from "../app/arrivalModel";
import { MED_LABEL } from "../app/lifeOdds";
import { createInfoTips } from "./infoTip";
import { swarmName } from "../sim/names";
import { germKeyText } from "../sim/germNames";
import { GERM_KINDS, type GermKindDef, type GermKindId } from "../sim/germs";
import { icon, type IconName } from "./icons";
import { italicNodes, setItalicText } from "./italics";
import { setSpokenText } from "./spoken";
import {
  bigGermKeyText,
  FLAME_KEY_TEXT,
  MAYBE_FLAME_KEY_TEXT,
  UNPLACED_LABEL,
  WALLS_OFF_TAG,
} from "../app/info";
import {
  PLACE_LABEL,
  PLACEMENT_PROMPT,
  PLACEMENT_PROMPT_KEYS,
  ENTERED_AT_VESSELS_KEY_TEXT,
  placementKeyText,
  VESSEL_KEY_TEXT,
} from "../app/placementModel";
export interface HudOrder {
  readonly swarmId: string;
  /** Status chip text: "no order", "move", "engulf", "wall off", "busy", "not placed", "placed". */
  readonly label: string;
  /** The swarm is set for Play: it has an order, or while placing it is on a vessel. */
  readonly ready: boolean;
  readonly idle: boolean;
  /** The swarm cannot take an order this turn (digesting or walling off, #102). */
  readonly busy: boolean;
  readonly selected: boolean;
}

export interface HudCharge {
  readonly charge: string;
  readonly label: string;
  readonly count: number;
  readonly selected: boolean;
}

/** The queued charge order, shown beside the swarm orders. */
export interface HudChargeOrder {
  readonly charge: string;
  /** e.g. "-> Streptococcus at 3,4". */
  readonly detail: string;
  /** Why it would be refused, or null. */
  readonly problem: string | null;
}

export interface HudChargeOrderCard {
  readonly title: string;
  readonly text: string;
  readonly pending: boolean;
  readonly valid: boolean;
}

export interface HudInfo {
  readonly title: string;
  readonly sub: string;
  readonly lines: readonly string[];
}

export interface HudKey {
  /** Heat levels on the board right now (1..3). */
  readonly heatLevels: readonly number[];
  /** Some tile will heat up next turn (the flame glow). */
  readonly forecast: boolean;
  /** Some tile heats up only if a swallowed germ survives (the faint flame glow, #82). */
  readonly forecastMaybe?: boolean;
  /** Medication glow above zero: germs can be held back. */
  readonly glow: boolean;
  /** At least one charge is left. */
  readonly charges: boolean;
  /** Germ kinds on the board right now (hidden ones left out), for the shape and rim key. */
  readonly kinds: readonly GermKindId[];
  /** An incoming-germ ring is on the board. */
  readonly incoming: boolean;
  /** A swarm is standing on a door with a group due. */
  readonly incomingBlocked: boolean;
  /** The vessels are highlighted (the swarms are being placed). */
  readonly vessels?: boolean;
  /** The battle settings' move range when placement is on (#87); omitted or null = off. */
  readonly placementMoveRange?: number | null;
  /** The battle settings' big germ size when big germs are on (#92); omitted or null = off. */
  readonly bigGermSize?: number | null;
  /** The battle settings' fight heat (#93), for the big-germ line; omitted = 0. */
  readonly fightHeat?: number;
  /** A swarm's load label says "walls off" (#112): the body walls its load off this turn. */
  readonly wallsOff?: boolean;
}

export interface HudOdds {
  readonly title: string;
  readonly germ: string;
  readonly text: string;
  readonly killChance: number;
  readonly pending: boolean;
  readonly valid: boolean;
}

export interface HudPlayback {
  readonly playing: boolean;
  readonly speed: 1 | 2;
  readonly canReplay: boolean;
  /** Turn being played (the pre-turn number). */
  readonly turn: number;
}

export interface HudWall {
  readonly swarmId: string;
  readonly queued: boolean;
  /** Why it cannot be done, or null. */
  readonly reason: string | null;
  readonly lines: readonly string[];
}

export interface HudModel {
  readonly turn: number;
  readonly over: boolean;
  readonly maxTurns: number;
  /** "Next: 1 Staph, turn 3" (terse) and its full-sentence aria text. */
  readonly next: { readonly text: string; readonly aria: string };
  /** A skirmish is labelled in the turn line. */
  readonly kind: BattleKind;
  readonly canEndTurn: boolean;
  /** No turn ahead has anything to decide (#101): Skip ahead shows beside Play Turn. */
  readonly canSkipAhead: boolean;
  readonly orders: readonly HudOrder[];
  readonly charges: readonly HudCharge[];
  /** The picked charge has nothing to hit right now. */
  readonly noTargets: boolean;
  readonly chargeOrder: HudChargeOrder | null;
  readonly chargeOrderCard: HudChargeOrderCard | null;
  /** Swarms that will hold because they have no order. */
  readonly holding: number;
  readonly hint: string;
  readonly info: HudInfo | null;
  readonly key: HudKey;
  readonly odds: readonly HudOdds[];
  readonly problems: readonly string[];
  readonly wall: HudWall | null;
  /** The inflammation forecast line (forecastLine), or null. */
  readonly forecast: string | null;
  readonly playback: HudPlayback;
  /** The control the coach bubble points at (Play Turn, Wall off or a charge), outlined and pulsing. */
  readonly coachTarget?: string | null;
  /** The swarms are being placed before turn 1 (#89): the bar asks for vessels and Place. */
  readonly placing?: boolean;
  /** The last placement change or what the last turn did, spoken to screen readers ("" for none). */
  readonly announcement?: string;
  /** The last input was a key: the prompts say "Choose" instead of "Tap". */
  readonly byKey?: boolean;
}

export interface Hud {
  update(model: HudModel): void;
  /** Cheap per-frame update while a turn plays: progress 0..1. */
  setLive(progress: number): void;
}

export interface HudHandlers {
  onEndTurn(): void;
  onSkipAhead(): void;
  onSkip(): void;
  onReplay(): void;
  onSpeed(speed: 1 | 2): void;
  /** Absent in arc play, where the menu has Start this fight over; the debug battle keeps Reset. */
  onReset?(): void;
  onSelect(swarmId: string): void;
  onWallOff(): void;
  onPickCharge(charge: string): void;
  onClearChargeOrder(): void;
  onHelp(): void;
}

/** Side-panel regions: a scrolling column and a pinned control bar. */
export interface HudMounts {
  readonly scroll: HTMLElement;
  readonly bar: HTMLElement;
  /** The battle bar docked under the board. */
  readonly dock: HTMLElement;
}

/** The raised box every side-panel section sits in (styles.css, "Battle side panel"). */
const PANEL = "zw-hud-panel";

/** Battle charge copy: the label on the queued-charge row and its clear button. */
export const CHARGE_ROW_LABEL = "Charge";
export const CLEAR_CHARGE_LABEL = "Clear the charge";
export const chargeSetText = (charge: string): string =>
  `Charge set: ${charge}. Take it back`;
/** Colour name for each germ in the on-screen key; matches the palette tokens. */
export const GERM_COLOR_WORD: Record<GermKindId, string> = {
  strep: "Orange",
  staph: "Teal",
  aspergillus: "Violet",
  burkholderia: "Rose",
};

/** The button that plays the turns with nothing to decide at once (#101). */
export const SKIP_AHEAD_LABEL = "Skip ahead (S)";
export const SKIP_AHEAD_TITLE =
  "No germ is on the board and nothing arrives this turn: play the waiting turns at once, every swarm holding";

/** Plays the last turn's animation again; it does not play the turn again. The outcome card shares it. */
export const SHOW_LAST_TURN_LABEL = "Show last turn";

/** The main button's label once the fight is on (PLACE_LABEL while the swarms are placed). */
export const PLAY_TURN_LABEL = "Play Turn";
/**
 * The main button's label: PLACE_LABEL while the swarms are placed, then Play Turn with the turn
 * count ("Play Turn 2 of 6"), so the turns left show in the battle bar as well as the side panel
 * (#98 playtest). Plain Play Turn once the fight is over: there is no turn left to name.
 */
export const endTurnLabel = (m: {
  readonly placing: boolean;
  readonly over: boolean;
  readonly turn: number;
  readonly maxTurns: number;
}): string =>
  m.placing
    ? PLACE_LABEL
    : m.over
      ? PLAY_TURN_LABEL
      : `${PLAY_TURN_LABEL} ${Math.min(m.turn, m.maxTurns)} of ${m.maxTurns}`;
/** The key that does what the main button does (#135), and the button's tooltip, which names it. */
export const PLAY_KEY = "P";
export const playTitle = (placing: boolean): string =>
  `${placing ? PLACE_LABEL : PLAY_TURN_LABEL} (${PLAY_KEY})`;
export const WALL_OFF_LABEL = "Wall off";
export const CANCEL_WALL_OFF_LABEL = "Cancel wall off";
/** The side panel's swarm list heading, while placing and once the fight is on. */
export const swarmsPlacedHeading = (placed: number, total: number): string =>
  `Swarms placed: ${placed} of ${total}`;
export const swarmOrdersHeading = (ordered: number, total: number): string =>
  `Swarm orders: ${ordered} of ${total}`;
/** The Key's heading over the swarm and vessel lines. */
export const KEY_SWARMS_HEADING = "Your swarms";

/** The Key's line for the swarm picture, in every fight. */
export const SWARM_KEY_TEXT =
  "Pale cluster: a neutrophil swarm, a team of your germ-fighting cells";

/** A row of the Key under "Your swarms": its text, after a picture or with none. */
export interface SwarmKeyRow {
  readonly icon: IconName | null;
  readonly text: string;
}

/** The Key's line for the load label's "walls off" tag (#112). */
export const WALLS_OFF_KEY_TEXT = `"${WALLS_OFF_TAG}" on a load: unless its germ is finished this turn, your body seals it in a granuloma`;

/**
 * The Key's rows under "Your swarms". What a swarm is, in every fight (#118). With placement on
 * (#90): while the swarms are placed, the vessel picture and how to place them; once the fight is
 * on, where they came in. Then, while a swarm's load label says "walls off", what that means
 * (#112).
 */
export function swarmKeyRows(
  k: Pick<HudKey, "vessels" | "placementMoveRange" | "wallsOff">,
): SwarmKeyRow[] {
  const range = k.placementMoveRange ?? null;
  const rows: SwarmKeyRow[] = [{ icon: "swarm", text: SWARM_KEY_TEXT }];
  if (range !== null && k.vessels)
    rows.push(
      { icon: "vessel", text: VESSEL_KEY_TEXT },
      { icon: null, text: placementKeyText(range) },
    );
  else if (range !== null)
    rows.push({ icon: null, text: ENTERED_AT_VESSELS_KEY_TEXT });
  if (k.wallsOff) rows.push({ icon: null, text: WALLS_OFF_KEY_TEXT });
  return rows;
}

/** The battle bar's prompt when the selected swarm is busy (#102); Play Turn's hint says why. */
/**
 * The charge kinds the bar keeps a place for (kind to button label): every one this fight has
 * offered, a spent one staying in its place, disabled. Nothing is spent before turn 1 plays, so on
 * turn 1 (placement included) only what is offered now counts: a fight started over forgets the
 * last one's.
 */
export function offeredCharges(
  before: ReadonlyMap<string, string>,
  charges: readonly { readonly charge: string; readonly label: string }[],
  turn: number,
): Map<string, string> {
  const next = new Map(turn === 1 ? [] : before);
  for (const c of charges) next.set(c.charge, c.label);
  return next;
}

export const BUSY_PROMPT = "This swarm takes no order this turn.";

const dockPrompts = (verb: "Tap" | "Choose", place: string) => ({
  charge: `${verb} a green diamond on the board.`,
  order: `${verb} a tile to move, or a germ to engulf.`,
  pick: `${verb} a swarm to give it an order.`,
  place,
});
/** The prompts that ask for a tile, by what the player last used. */
const DOCK_PROMPT = {
  pointer: dockPrompts("Tap", PLACEMENT_PROMPT),
  key: dockPrompts("Choose", PLACEMENT_PROMPT_KEYS),
} as const;

/** What a charge's button says while it can be picked, put back or is spent, and its tooltip. */
export const CHARGE_TEXT = {
  ready: (label: string, count: number) => `${label} x${count}`,
  putBack: (label: string) => `Put back ${label}`,
  used: (label: string) => `${label} used`,
  title: "Use this charge on a germ or a carried load",
} as const;

/** What the battle bar's prompt says for this model: the instruction for the current step. */
export function dockPrompt(
  m: Pick<
    HudModel,
    "playback" | "charges" | "noTargets" | "wall" | "over" | "orders"
  > &
    Pick<HudModel, "placing" | "byKey">,
): string {
  const w = m.wall;
  const say = DOCK_PROMPT[m.byKey ? "key" : "pointer"];
  const wallBlocked = w && !w.queued && w.reason !== null ? w.reason : "";
  if (m.playback.playing) return "Watch the turn play out.";
  if (m.charges.some((c) => c.selected))
    return m.noTargets ? "Nothing this charge can hit right now." : say.charge;
  if (wallBlocked) return `Cannot wall off: ${wallBlocked}.`;
  if (m.over) return "";
  if (m.placing) return say.place;
  const selected = m.orders.find((o) => o.selected);
  if (selected?.busy) return BUSY_PROMPT;
  return selected ? say.order : say.pick;
}

/** Order labels whose chip has a muted rim instead of the order colour. */
const IDLE_LABELS: ReadonlySet<string> = new Set([
  "no order",
  "busy",
  UNPLACED_LABEL,
]);

/** The colour token for each glyph in the key ("zw-key-glyph--<ink>" in styles.css). */
type GlyphInk =
  | "spread"
  | "spore"
  | "grow"
  | "warn"
  | "stall"
  | "incoming"
  | "badge"
  | "white"
  | "med";

/** Makes `kids` the children of `parent`, leaving those already in place alone, so they keep focus. */
function setChildren(parent: HTMLElement, kids: readonly HTMLElement[]) {
  for (const c of [...parent.children])
    if (!kids.includes(c as HTMLElement)) c.remove();
  kids.forEach((k, i) => {
    const there = parent.children[i];
    if (there !== k) parent.insertBefore(k, there ?? null);
  });
}

/** Arc 1 teaches less: no wall off button, and the Key starts collapsed. */
export interface HudOptions {
  readonly tutorial?: boolean;
}

export function createHud(
  mounts: HudMounts,
  handlers: HudHandlers,
  options: HudOptions = {},
): Hud {
  const { scroll, dock } = mounts;
  // Styles are classes in src/theme/styles.css ("Battle bar" and "Battle side panel").
  const el = (tag: string, className = "", text = "") => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text) setItalicText(e, text);
    return e;
  };
  const button = (text: string, onClick: () => void, className = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `zw-btn zw-hud-btn ${className}`.trim();
    setItalicText(b, text);
    b.addEventListener("click", onClick);
    return b;
  };
  const line = (text: string, className = "") => el("div", className, text);
  const tip = createInfoTips();

  // Turn summary, with the How to play button (tissue lives in the status strip).
  const stats = el("div", `${PANEL} zw-hud-stats`);
  const turn = el("span", "zw-hud-turn");
  const next = el("span", "zw-hud-next");
  const turnBox = el("div", "zw-hud-turnbox");
  turnBox.append(turn, " ", next);
  const help = button("?", handlers.onHelp, "zw-hud-help");
  help.setAttribute("aria-label", "How to play");
  help.title = "How to play";
  const progress = el("div", "zw-hud-progress");
  stats.append(turnBox, help, progress);

  // Orders: a mirror of the board for screen readers and keyboard users; closed by default.
  const ordersBox = el("details", PANEL) as HTMLDetailsElement;
  const ordersHead = el("summary", "zw-hud-summary");
  const ordersList = el("div", "zw-hud-orders");
  ordersBox.append(ordersHead, ordersList);

  const problems = el("div", `${PANEL} zw-hud-problems`);
  problems.setAttribute("role", "alert");

  const infoBox = el("div", `${PANEL} zw-hud-card`);
  const preview = el("div", "zw-hud-preview");

  // Key: heat patterns (only those on the board) and the telegraph marks.
  const key = el("details", PANEL) as HTMLDetailsElement;
  key.open =
    !options.tutorial && window.matchMedia("(min-width: 900px)").matches;
  const keySummary = el("summary", "zw-hud-summary", "Key");
  const keyBody = el("div", "zw-key-body");
  key.append(keySummary, keyBody);

  scroll.append(stats, ordersBox, problems, infoBox, preview, key);

  // Pinned controls.
  const prompt = el("div", "zw-hud-prompt");
  prompt.setAttribute("role", "status");
  prompt.setAttribute("aria-live", "polite");
  const chipRow = el("div", "zw-hud-chips");
  /** Charge kinds this fight has offered (offeredCharges). */
  let seen = new Map<string, string>();
  const endTurn = button("", handlers.onEndTurn, "zw-btn--go zw-endturn");
  const endLabel = el("span", "zw-endturn-label", PLAY_TURN_LABEL);
  const endHint = el("span", "zw-endturn-hint");
  endTurn.append(endLabel, endHint);
  endTurn.setAttribute("aria-keyshortcuts", PLAY_KEY);
  const row = el("div", "zw-dockrow");
  const skipAhead = button(
    SKIP_AHEAD_LABEL,
    handlers.onSkipAhead,
    "zw-dock-flex1 zw-dock-shrink",
  );
  skipAhead.title = SKIP_AHEAD_TITLE;
  const wallOff = button(
    WALL_OFF_LABEL,
    handlers.onWallOff,
    "zw-b-wall zw-dock-flex1 zw-dock-shrink",
  );
  const speedButton = (speed: 1 | 2) =>
    button(
      `${speed}x`,
      () => handlers.onSpeed(speed),
      "zw-dock-flex1 zw-dock-speed",
    );
  const x1 = speedButton(1);
  const x2 = speedButton(2);
  const skip = button("Skip", handlers.onSkip, "zw-dock-flex3");
  skip.title = "Skip to the end of the turn (Enter or Space)";
  const replay = button(
    SHOW_LAST_TURN_LABEL,
    handlers.onReplay,
    "zw-dock-flex1 zw-dock-shrink",
  );
  const onReset = handlers.onReset;
  const reset = onReset ? button("Reset", onReset, "zw-dock-flex1") : null;
  // Skip sits on the far left, away from Play Turn, so a double tap on Play Turn cannot skip the animation.
  row.append(skip, chipRow, replay, x1, x2, endTurn);
  if (!options.tutorial) row.insertBefore(wallOff, endTurn);
  // Not in the tutorial: its coach walks each turn, and one press could run out the clock.
  if (!options.tutorial) row.insertBefore(skipAhead, endTurn);
  if (reset) row.append(reset);
  // Placement changes and what each turn did, spoken: both happen on the board, out of a reader's sight.
  const spoken = el("div", "zw-sr-only");
  spoken.setAttribute("role", "status");
  spoken.setAttribute("aria-live", "polite");
  dock.append(prompt, row, spoken);

  /** A heat swatch: level 1 to 3 picks its pattern (zw-key-heat-N). */
  const swatch = (level: number) => {
    const sw = el("span", `zw-key-swatch zw-key-heat-${level}`);
    sw.setAttribute("aria-hidden", "true");
    return sw;
  };
  const glyph = (text: string, ink: GlyphInk) => {
    const g = el("span", `zw-key-glyph zw-key-glyph--${ink}`, text);
    g.setAttribute("aria-hidden", "true");
    return g;
  };
  const keyRow = (mark: Element, text: string) => {
    const r = el("div", "zw-key-row");
    r.append(mark, ...italicNodes(text));
    return r;
  };
  const HEAT_TEXT: Record<number, string> = {
    1: "Warm: costs a little tissue",
    2: "Inflamed: swarms here move 1 less",
    3: "Very inflamed: swarms here move 1 less",
  };
  const chipSwatch = (maybe = false) => {
    const c = el(
      "span",
      maybe ? "zw-key-flame zw-key-flame--maybe" : "zw-key-flame",
      "▲",
    );
    c.setAttribute("aria-hidden", "true");
    return c;
  };
  const keyTip = tip(
    "battle-key",
    "Engulfing kills a round germ with no shell. A pale ring is a shell: engulfing it loads your swarm instead. A charge kills what it hits outright, no dice. A stronger green glow holds more germs back. A swarm that starts on an inflamed tile moves 1 less.",
    "the key",
  );
  const keyTipRow = el("div", "zw-key-tiprow");
  keyTipRow.append(el("span", "", "Good to know"), keyTip.button);
  let keyText = "";
  const updateKey = (k: HudKey) => {
    const sig = `${k.heatLevels.join()}|${k.forecast}|${k.forecastMaybe ?? false}|${k.glow}|${k.charges}|${k.kinds.join()}|${k.incoming}|${k.incomingBlocked}|${k.vessels ?? false}|${k.placementMoveRange ?? ""}|${k.bigGermSize ?? ""}|${k.fightHeat ?? 0}|${k.wallsOff ?? false}`;
    if (sig === keyText) return;
    keyText = sig;
    const heat = [
      ...k.heatLevels.map((l) => keyRow(swatch(l), HEAT_TEXT[l]!)),
      ...(k.forecast ? [keyRow(chipSwatch(), FLAME_KEY_TEXT)] : []),
      ...(k.forecastMaybe
        ? [keyRow(chipSwatch(true), MAYBE_FLAME_KEY_TEXT)]
        : []),
    ];
    const germRows = k.kinds.map((id) => {
      const def = GERM_KINDS[id];
      const rod = (def as GermKindDef).look === "rod";
      const sealed = def.wall === "sealed";
      return keyRow(
        icon(id),
        `${GERM_COLOR_WORD[id]} ${def.shape === "mold" ? "spiky dots" : rod ? "rod-shaped dots" : "round dots"}` +
          (sealed ? " with a ring" : "") +
          `: ${germKeyText(id)}`,
      );
    });
    keyBody.replaceChildren(
      keyTipRow,
      keyTip.note,
      ...(germRows.length > 0
        ? [line("Germs", "zw-hud-strong"), ...germRows]
        : []),
      ...(k.bigGermSize
        ? [
            keyRow(
              glyph(String(k.bigGermSize), "badge"),
              bigGermKeyText(k.bigGermSize, k.fightHeat ?? 0),
            ),
          ]
        : []),
      line(KEY_SWARMS_HEADING, "zw-hud-strong zw-hud-gap"),
      ...swarmKeyRows(k).map((r) =>
        r.icon ? keyRow(icon(r.icon), r.text) : line(r.text),
      ),
      line("What germs will do next turn", "zw-hud-strong zw-hud-gap"),
      keyRow(glyph("→", "spread"), "Yellow arrow: spread"),
      keyRow(glyph("···", "spore"), "Blue dotted arc: spore"),
      keyRow(glyph("◯", "grow"), "Faint outline: the germ grows"),
      keyRow(glyph("✕", "warn"), "Red: blocked by your swarm"),
      ...(k.glow
        ? [
            keyRow(
              glyph("❚❚", "stall"),
              "Green pause sign: held back by medication",
            ),
          ]
        : []),
      ...(k.incoming
        ? [
            keyRow(
              glyph("◎", "incoming"),
              "Thick ring with a germ and its size: a germ arrives at this door",
            ),
          ]
        : []),
      ...(k.incomingBlocked
        ? [
            keyRow(
              glyph("✕", "warn"),
              "Dashed ring with a cross: your swarm is on the door",
            ),
          ]
        : []),
      keyRow(glyph("3", "white"), "Number on a germ: its size"),
      ...(k.glow || k.charges
        ? [
            line(MED_LABEL.label, "zw-hud-strong zw-hud-gap"),
            ...(k.glow
              ? [
                  keyRow(
                    glyph("~", "med"),
                    "Green glow on the board edge: medication glow",
                  ),
                ]
              : []),
            ...(k.charges
              ? [
                  keyRow(
                    glyph("◇", "med"),
                    "Green diamond: a charge can hit this",
                  ),
                ]
              : []),
          ]
        : []),
      ...(heat.length > 0
        ? [line("Heat", "zw-hud-strong zw-hud-gap"), ...heat]
        : []),
    );
  };

  const chip = (label: string, ready: boolean) => {
    const c = el("span", "zw-hud-chip", label);
    c.classList.toggle("zw-hud-chip--idle", IDLE_LABELS.has(label));
    c.classList.toggle("zw-hud-chip--set", ready);
    return c;
  };

  // The rows and charge buttons are made once and updated in place: a new button would drop focus
  // to the page body, and the next Enter there plays the turn (#135).
  const orderRows = new Map<string, ReturnType<typeof makeOrderRow>>();
  const makeOrderRow = (swarmId: string) => {
    const root = el("div", "zw-hud-orderrow");
    const pick = el("button", "zw-btn zw-hud-pick") as HTMLButtonElement;
    pick.type = "button";
    pick.append(el("strong", "", swarmName(swarmId)));
    pick.addEventListener("click", () => handlers.onSelect(swarmId));
    root.append(pick);
    let status: HTMLElement | null = null;
    let shown = "";
    return {
      root,
      update(o: HudOrder) {
        root.classList.toggle("zw-hud-orderrow--picked", o.selected);
        pick.setAttribute("aria-pressed", String(o.selected));
        const now = `${o.label}|${o.ready}`;
        if (now === shown) return;
        shown = now;
        status?.remove();
        status = chip(o.label, o.ready);
        pick.append(status);
      },
    };
  };
  const orderRow = (o: HudOrder) => {
    let r = orderRows.get(o.swarmId);
    if (!r) orderRows.set(o.swarmId, (r = makeOrderRow(o.swarmId)));
    r.update(o);
    return r.root;
  };

  const chargeButtons = new Map<string, ReturnType<typeof makeChargeButton>>();
  const makeChargeButton = (charge: string) => {
    const b = button(
      "",
      () => handlers.onPickCharge(charge),
      "zw-b-med zw-dock-flex1 zw-dock-shrink",
    );
    b.dataset.key = `charge-${charge}`;
    b.title = CHARGE_TEXT.title;
    let shown = "";
    return {
      root: b,
      /** `c` is null once the charge is spent. */
      update(label: string, c: HudCharge | null, pulse: boolean) {
        const text = !c
          ? CHARGE_TEXT.used(label)
          : c.selected
            ? CHARGE_TEXT.putBack(label)
            : CHARGE_TEXT.ready(label, c.count);
        if (text !== shown) setItalicText(b, (shown = text));
        b.classList.toggle("zw-picked", !!c?.selected);
        b.classList.toggle("zw-coach-pulse", pulse);
        b.disabled = !c;
        b.setAttribute("aria-pressed", String(c?.selected ?? false));
      },
    };
  };
  const chargeButton = (
    charge: string,
    label: string,
    c: HudCharge | null,
    pulse: boolean,
  ) => {
    let b = chargeButtons.get(charge);
    if (!b) chargeButtons.set(charge, (b = makeChargeButton(charge)));
    b.update(label, c, pulse);
    return b.root;
  };
  const clearCharge = button(
    "",
    handlers.onClearChargeOrder,
    "zw-b-med zw-picked zw-dock-flex2 zw-dock-shrink",
  );
  clearCharge.dataset.key = "dose-clear";
  let clearChargeText = "";

  const chargeRow = el("div", "zw-hud-orderrow");
  const chargeRowInfo = el("div", "zw-hud-orderinfo");
  const chargeRowClear = button("Clear", handlers.onClearChargeOrder);
  chargeRowClear.setAttribute("aria-label", CLEAR_CHARGE_LABEL);
  chargeRow.append(chargeRowInfo, chargeRowClear);
  const chargeOrderRow = (sp: HudChargeOrder) => {
    const charge = el("span", "zw-hud-chip zw-hud-chip--med", sp.charge);
    charge.classList.toggle("zw-hud-chip--problem", !!sp.problem);
    chargeRowInfo.replaceChildren(
      el("strong", "", CHARGE_ROW_LABEL),
      charge,
      el("span", "zw-hud-mono", sp.detail),
    );
    return chargeRow;
  };

  /** A preview card: a solid rim in `rim`'s colour while its order is set, dashed before. */
  const previewCard = (rim: "order" | "med", set: boolean) =>
    el(
      "div",
      `${PANEL} zw-hud-card ${set ? `zw-hud-card--${rim}` : "zw-hud-card--dashed"}`,
    );
  /** A card's sentence, in the warning colour when the order would be refused. */
  const cardText = (text: string, valid: boolean) =>
    line(text, valid ? "" : "zw-hud-warn");

  const chargeOrderCardEl = (c: HudChargeOrderCard) => {
    const card = previewCard("med", c.pending);
    card.append(line(c.title, "zw-hud-strong"), cardText(c.text, c.valid));
    return card;
  };

  const oddsCard = (o: HudOdds) => {
    const card = previewCard("order", o.pending);
    card.title = o.germ;
    const pct = Math.round(o.killChance * 100);
    const meter = el("div", "zw-hud-meter");
    meter.setAttribute("role", "img");
    meter.setAttribute("aria-label", `Kill chance ${pct}%`);
    const track = el("div", "zw-hud-track");
    const fill = el("div", "zw-hud-fill");
    fill.style.setProperty("--pct", `${pct}%`);
    track.append(fill);
    meter.append(track, el("span", "", `kill ${pct}%`));
    card.append(
      line(`Engulf ${o.title}`, "zw-hud-strong"),
      line(o.germ, "zw-hud-sub"),
      cardText(o.text, o.valid),
      meter,
    );
    return card;
  };

  return {
    update(m) {
      const pb = m.playback;
      if (pb.playing) {
        setItalicText(turn, `Playing turn ${pb.turn}`);
        turn.classList.add("zw-hud-turn--live");
        next.style.display = "none";
      } else {
        if (m.over)
          setItalicText(
            turn,
            `${m.kind === "skirmish" ? "Skirmish over" : "Finished"} after ${Math.min(m.turn - 1, m.maxTurns)} turns`,
          );
        else {
          const line = turnText(m);
          setSpokenText(turn, line.text, line.aria);
        }
        turn.classList.remove("zw-hud-turn--live");
        next.style.display = m.over ? "none" : "";
        setSpokenText(next, m.next.text, m.next.aria);
        progress.style.width = "0";
      }

      ordersBox.style.display = pb.playing ? "none" : "";
      const placing = m.placing ?? false;
      const ready = m.orders.filter((o) => o.ready).length;
      setItalicText(
        ordersHead,
        placing
          ? swarmsPlacedHeading(ready, m.orders.length)
          : swarmOrdersHeading(ready, m.orders.length),
      );
      setChildren(ordersList, [
        ...m.orders.map(orderRow),
        ...(m.chargeOrder ? [chargeOrderRow(m.chargeOrder)] : []),
      ]);
      const say = m.announcement ?? "";
      if (spoken.textContent !== say) setItalicText(spoken, say);

      // While a turn plays the bar shows no charges and the turn is the one playing: keep them.
      if (!pb.playing) seen = offeredCharges(seen, m.charges, m.turn);
      const chips: HTMLElement[] = [];
      if (pb.playing) {
        // The speed and skip buttons take the bar while a turn plays.
      } else if (m.chargeOrder) {
        const text = chargeSetText(m.chargeOrder.charge);
        if (text !== clearChargeText)
          setItalicText(clearCharge, (clearChargeText = text));
        chips.push(clearCharge);
      } else {
        for (const [charge, label] of seen) {
          const c = m.charges.find((x) => x.charge === charge) ?? null;
          chips.push(chargeButton(charge, label, c, m.coachTarget === charge));
        }
      }
      setChildren(chipRow, chips);
      const w = m.wall;
      const picked = m.charges.some((c) => c.selected);
      const promptText = dockPrompt(m);
      if (prompt.textContent !== promptText) setItalicText(prompt, promptText);
      prompt.classList.toggle("zw-hud-prompt--warn", picked && m.noTargets);
      prompt.classList.toggle(
        "zw-hud-prompt--wrap",
        Object.values(DOCK_PROMPT).some((say) => say.place === promptText),
      );
      problems.style.display = m.problems.length > 0 ? "" : "none";
      problems.replaceChildren(...m.problems.map((t) => line(t)));

      const i = m.info;
      infoBox.style.display = i ? "" : "none";
      infoBox.replaceChildren(
        ...(i
          ? [
              line(i.title, "zw-hud-infotitle"),
              line(i.sub, "zw-hud-sub zw-hud-sub--info"),
              ...i.lines.map((t) => line(t)),
            ]
          : []),
      );

      const f = m.forecast;
      const cards: HTMLElement[] = [
        ...(m.chargeOrderCard ? [chargeOrderCardEl(m.chargeOrderCard)] : []),
        ...m.odds.map(oddsCard),
      ];
      if (w) {
        const c = previewCard("order", w.queued);
        c.append(
          line(`Wall off ${swarmName(w.swarmId)}`, "zw-hud-strong"),
          ...w.lines.map((t) => line(t)),
          ...(w.reason ? [line(`Cannot: ${w.reason}.`, "zw-hud-warn")] : []),
        );
        cards.push(c);
      }
      if (f) cards.push(line(f, `${PANEL} zw-hud-forecast`));
      preview.style.display = cards.length > 0 ? "" : "none";
      preview.replaceChildren(...cards);

      updateKey(m.key);

      wallOff.style.display = w && !pb.playing ? "" : "none";
      setItalicText(
        wallOff,
        w?.queued ? CANCEL_WALL_OFF_LABEL : WALL_OFF_LABEL,
      );
      wallOff.disabled = !w || (!w.queued && w.reason !== null);
      wallOff.classList.toggle("zw-coach-pulse", m.coachTarget === "wallOff");
      endTurn.disabled = !m.canEndTurn;
      endTurn.title = playTitle(placing);
      if (skipAhead) {
        skipAhead.style.display = m.canSkipAhead && !pb.playing ? "" : "none";
      }
      const endText = endTurnLabel({
        placing,
        over: m.over,
        turn: m.turn,
        maxTurns: m.maxTurns,
      });
      if (endLabel.textContent !== endText) setItalicText(endLabel, endText);
      endTurn.classList.toggle("zw-coach-pulse", m.coachTarget === "endTurn");
      endTurn.style.display = pb.playing ? "none" : "";
      setItalicText(endHint, m.hint);
      endHint.style.display = m.hint ? "" : "none";
      for (const [b, s] of [
        [x1, 1],
        [x2, 2],
      ] as const) {
        b.style.display = pb.playing ? "" : "none";
        b.setAttribute("aria-pressed", String(pb.speed === s));
      }
      skip.style.display = pb.playing ? "" : "none";
      replay.style.display = pb.playing ? "none" : "";
      replay.disabled = !pb.canReplay;
      if (reset) reset.disabled = pb.playing;
    },
    setLive(p) {
      progress.style.width = `${Math.round(p * 100)}%`;
    },
  };
}
