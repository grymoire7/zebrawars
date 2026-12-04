import type { HudMounts } from "./hud";
import { activityAccent, activityBadge, activityTint } from "./activityStyle";
import { createInfoTips } from "./infoTip";
import { germKeyText } from "../sim/germNames";
import { GERM_KINDS, type GermKindDef, type GermKindId } from "../sim/germs";
import type { OfferedActivityId } from "../sim/life/types";
import type { SkirmishPick, WeekEndText } from "../app/lifeWeek";
import { GERM_COLOR_WORD as KEY_COLOR } from "./hud";

// The calendar screen's side panel. Views are read-only: the app builds a LifePanelModel from the
// life state and passes handlers back; the panel never touches sim state.

export interface LifeActivityModel {
  readonly base: OfferedActivityId;
  readonly version: string;
  readonly label: string;
  readonly people: string;
  readonly blurb: string;
  /** "+4 living points, -2 energy, +40 score": what this version costs and adds. */
  readonly facts: string;
  readonly odds: string;
  readonly chance: number;
  /** A late-night or overnight card: its risk to the meds, in words. Null otherwise. */
  readonly doseRisk: string | null;
  /** The other version, offered as an easy swap. */
  readonly alt: {
    readonly version: string;
    readonly text: string;
    /** Odds, then the same facts line as the card face. */
    readonly odds: string;
  } | null;
  readonly placedAt: string | null;
  /** The doctor visit's activity card body; replaces the odds, since a visit brings nothing in. */
  readonly doctor: readonly string[] | null;
  readonly selected: boolean;
  readonly played: boolean;
}

export interface LifeSlotModel {
  readonly day: number;
  readonly slot: number;
  readonly name: string;
  readonly activity: {
    readonly version: string;
    readonly label: string;
    readonly points: number;
  } | null;
  readonly played: boolean;
  readonly today: boolean;
  /** Chosen first, waiting for an activity. */
  readonly pending: boolean;
  /** The week's event title when it takes this slot, else null. */
  readonly blocked: string | null;
  /** While an activity is picked: can it go here, and why not. */
  readonly target: { readonly ok: boolean; readonly reason: string } | null;
}

/** The spoken name of a calendar cell: what is in it, then its state and why it cannot take the pick. */
export function slotAriaLabel(s: LifeSlotModel, name: string): string {
  const blocked = s.target !== null && !s.target.ok;
  return (
    `${name}: ${s.activity ? s.activity.label : s.blocked ? `taken by ${s.blocked}` : "rest"}` +
    (s.pending ? ", chosen, now pick an activity" : "") +
    (s.played ? ", played" : "") +
    (blocked && s.target ? `, ${s.target.reason}` : "") +
    (s.activity && !s.played ? ", tap to remove" : "")
  );
}

export interface LifeSummaryModel {
  readonly exposed: readonly string[];
  readonly dodged: number;
  readonly medPct: string;
  readonly streak: number;
  readonly goalText: string;
  readonly metGoal: boolean;
  /** The luck line: the week's odds beside what happened. */
  readonly luck: string;
  readonly battle: { readonly due: boolean; readonly line: string };
  /** How the body went this week: symptoms and the doctor visit. */
  readonly notes: readonly string[];
}

export interface LifePanelModel {
  /** "Week 1", or "Week 1 is done"; the heading of the calendar card. */
  readonly title: string;
  readonly over: boolean;
  /** The day being planned (0-based), or null once the week is over. */
  readonly day: number | null;
  /** What to do next while something is picked, or why a move was refused; empty when idle. */
  readonly hint: string;
  /** How the planner works, behind the (?) beside "Your week". */
  readonly help: string;
  readonly restSelected: boolean;
  readonly offered: readonly LifeActivityModel[];
  readonly grid: readonly (readonly LifeSlotModel[])[];
  readonly beats: readonly {
    readonly day: string;
    readonly lines: readonly string[];
  }[];
  readonly summary: LifeSummaryModel | null;
  readonly playLabel: string;
  /** The one-day button's label, or null when only one day is left (the week button does it). */
  readonly playDayLabel: string | null;
  /** How you feel this week, in plain words; the nudge is a gentle pointer to the doctor visit. */
  readonly feel: {
    readonly lines: readonly string[];
    readonly nudge: string | null;
  };
  /** Why the week stopped playing, with the choices that are open right now; null when none. */
  readonly banner: {
    readonly text: string;
    readonly canBook: boolean;
    /** Why booking could not happen, shown under the text. */
    readonly note: string;
  } | null;
  /** A lost skirmish's aftermath: flavor, not a symptom. */
  readonly aftermath: { readonly title: string; readonly text: string } | null;
  /** The week's life event: flavor, shown above the calendar; null when the week has none. */
  readonly event: { readonly title: string; readonly text: string } | null;
  /** The button that ends a finished week: the battle, or on to the next beat. */
  readonly endLabel: string;
  /**
   * A finished skirmish week in a campaign run: where to fight it, and which choice is
   * preselected. Null otherwise (the single battle button stays).
   */
  readonly skirmish: {
    readonly choices: WeekEndText["choices"];
    readonly pick: SkirmishPick;
  } | null;
  /** Standalone debug entry only: replan the same week. */
  readonly canAgain: boolean;
}

export interface LifePanelHandlers {
  onPickActivity(base: OfferedActivityId): void;
  onPickRest(): void;
  onSwap(base: string): void;
  onSlot(day: number, slot: number): void;
  /** Plays the rest of the week, stopping on a symptom or when the week ends. */
  onPlay(): void;
  /** The stop banner's [Play on]: carries on with the week. */
  onPlayOn(): void;
  /** The stop banner's [Book the doctor]. */
  onBookDoctor(): void;
  /** Plays just today. */
  onPlayDay(): void;
  /** The week-end button; a skirmish week passes the chosen place to fight. */
  onStartBattle(choice?: SkirmishPick): void;
  onAgain(): void;
  /** An activity is hovered or focused (null: left). Preview only; no re-render. */
  onPreview(version: string | null): void;
}

export interface LifePanel {
  update(model: LifePanelModel): void;
}

const PANEL =
  "background:var(--zw-raised);border:1px solid var(--zw-line);border-radius:6px;";
// Key order. A rank per kind, so adding a kind is a type error until it is placed.
const KEY_RANK: Record<GermKindId, number> = {
  strep: 0,
  staph: 1,
  aspergillus: 2,
  burkholderia: 3,
};
const KEY_ORDER = (Object.keys(KEY_RANK) as GermKindId[]).sort(
  (a, b) => KEY_RANK[a] - KEY_RANK[b],
);
const MINT = "var(--zw-med)";

export function createLifePanel(
  mounts: HudMounts,
  h: LifePanelHandlers,
): LifePanel {
  const el = (tag: string, css = "", text = "") => {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  };
  const tip = createInfoTips();
  const PHONE = window.matchMedia(
    "(max-width: 899px) and (max-aspect-ratio: 5/4) and (min-height: 501px)",
  );
  const ROW =
    "display:flex;align-items:center;justify-content:space-between;gap:6px;";
  const button = (
    text: string,
    onClick: () => void,
    css = "",
    key = "",
  ): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.style.cssText = "min-height:44px;min-width:44px;padding:0 14px;" + css;
    if (key) b.dataset.key = key;
    b.addEventListener("click", onClick);
    return b;
  };
  const calBox = el(
    "div",
    PANEL + "padding:8px 10px;display:flex;flex-direction:column;gap:6px;",
  );
  const feelBox = el(
    "div",
    "background:var(--zw-notice-bg);border:1px solid var(--zw-notice-line);border-radius:6px;padding:8px 10px;" +
      "display:flex;flex-direction:column;gap:4px;font-size:14px;line-height:1.35;",
  );
  feelBox.setAttribute("role", "status");
  const aftermathBox = el(
    "div",
    "background:var(--zw-info-bg);border:1px dashed var(--zw-swarm-loaded);border-radius:6px;padding:8px 10px;" +
      "display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:1.35;color:var(--zw-text);",
  );
  aftermathBox.setAttribute("role", "status");
  const eventBox = el(
    "div",
    "background:var(--zw-info-bg);border:1px solid var(--zw-swarm-loaded);border-radius:6px;padding:8px 10px;" +
      "display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:1.35;color:var(--zw-text);",
  );
  eventBox.setAttribute("role", "status");
  const offeredBox = el("div", "display:flex;flex-direction:column;gap:8px;");
  const beatsBox = el("details", PANEL) as HTMLDetailsElement;
  beatsBox.open = true;
  const beatsBody = el(
    "div",
    "padding:0 10px 10px;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.35;",
  );
  beatsBody.setAttribute("aria-live", "polite");
  beatsBox.append(
    el(
      "summary",
      "min-height:44px;display:flex;align-items:center;padding:0 10px;cursor:pointer;font-weight:600;",
      "What happened",
    ),
    beatsBody,
  );
  const key = el("details", PANEL) as HTMLDetailsElement;
  key.open = window.matchMedia("(min-width: 900px)").matches;
  key.append(
    el(
      "summary",
      "min-height:44px;display:flex;align-items:center;padding:0 10px;cursor:pointer;font-weight:600;",
      "Key",
    ),
  );
  const keyBody = el(
    "div",
    "padding:0 10px 10px;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.35;",
  );
  const dot = (css: string) => {
    const d = el(
      "span",
      `display:inline-block;width:14px;height:14px;flex:none;${css}`,
    );
    d.setAttribute("aria-hidden", "true");
    return d;
  };
  const keyRow = (mark: HTMLElement, text: string) => {
    const r = el("div", "display:flex;gap:8px;align-items:center;");
    r.append(mark, text);
    return r;
  };
  const keyTip = tip(
    "life-key",
    "The glow fades when a dose is missed. More orange dots mean better odds of an exposure. A pale ring always means a shell.",
    "the key",
  );
  keyBody.append(
    el("div", ROW + "font-size:12px;opacity:0.85;", "Good to know"),
    keyRow(
      dot(`border-radius:50%;background:${MINT};box-shadow:0 0 6px ${MINT};`),
      "Green glow: your medication",
    ),
    ...KEY_ORDER.map((id) => {
      const def: GermKindDef = GERM_KINDS[id];
      const rod = def.look === "rod";
      const body =
        def.shape === "mold"
          ? `background:var(--zw-${id});clip-path:polygon(50% 0,62% 30%,100% 50%,62% 70%,50% 100%,38% 70%,0 50%,38% 30%);`
          : `border-radius:50%;background:var(--zw-${id});`;
      const sealed = def.wall === "sealed";
      return keyRow(
        dot(
          (rod ? "width:22px;" : "") +
            body +
            (sealed
              ? "outline:2px solid var(--zw-sealed-rim);outline-offset:1px;"
              : ""),
        ),
        `${KEY_COLOR[id]} ${def.shape === "mold" ? "spiky" : rod ? "rod-shaped" : "round"} dots${sealed ? " with a ring" : ""}: ${germKeyText(id)}${sealed ? " in a shell" : ""}`,
      );
    }),
    keyRow(
      dot("border-radius:50%;border:2px dashed var(--zw-aspergillus-ink);"),
      "Dashed ring: found by the doctor, still there",
    ),
    keyTip.note,
  );
  keyBody.firstElementChild?.append(keyTip.button);
  key.append(keyBody);

  mounts.scroll.append(
    aftermathBox,
    eventBox,
    feelBox,
    calBox,
    offeredBox,
    beatsBox,
    key,
  );

  const playBtn = button(
    "",
    h.onPlay,
    "min-height:52px;width:100%;font-weight:700;font-size:16px;",
    "play",
  );
  const playDayBtn = button(
    "",
    h.onPlayDay,
    "min-height:44px;width:100%;font-size:14px;",
    "play-day",
  );
  const battleBtn = button(
    "",
    () => h.onStartBattle(),
    "min-height:52px;width:100%;font-weight:700;font-size:16px;",
    "battle",
  );
  const againBtn = button(
    "Plan this week again",
    h.onAgain,
    "min-height:52px;width:100%;font-weight:700;font-size:16px;",
    "again",
  );
  const bannerBox = el(
    "div",
    PANEL +
      "padding:8px 10px;display:none;flex-direction:column;gap:6px;font-size:13px;line-height:1.3;",
  );
  bannerBox.setAttribute("role", "status");
  bannerBox.setAttribute("aria-live", "polite");
  bannerBox.dataset.key = "banner";
  const bookBtn = button(
    "Book the doctor",
    h.onBookDoctor,
    "min-height:44px;flex:1 1 0;font-size:14px;font-weight:600;",
    "banner-book",
  );
  const playOnBtn = button(
    "Play on",
    h.onPlayOn,
    "min-height:44px;flex:1 1 0;font-size:14px;font-weight:600;",
    "banner-play-on",
  );
  for (const b of [playBtn, battleBtn, againBtn])
    b.className = "zw-btn zw-btn--go";
  for (const b of [playDayBtn, bookBtn, playOnBtn]) b.className = "zw-btn";
  // A skirmish week offers its places to fight here instead of the one battle button.
  const choiceBox = el("div", "display:none;flex-direction:column;gap:8px;");
  choiceBox.dataset.key = "skirmish-choices";
  let choiceSig = "";
  mounts.bar.append(
    bannerBox,
    playBtn,
    playDayBtn,
    battleBtn,
    choiceBox,
    againBtn,
  );

  const activeKey = () =>
    (document.activeElement as HTMLElement | null)?.dataset?.key ?? null;

  function renderCalendar(m: LifePanelModel) {
    // Phone portrait with something picked: the calendar pins itself to the top of the scroll
    // area, compact, so the activity list (and its easier version) stays reachable below it
    // without any scrolling back and forth.
    const picked =
      m.restSelected ||
      m.offered.some((c) => c.selected) ||
      m.grid.some((d) => d.some((s) => s.pending));
    const pinned = picked && !m.over && PHONE.matches;
    calBox.style.cssText =
      PANEL +
      "padding:8px 10px;display:flex;flex-direction:column;gap:6px;" +
      (pinned
        ? "position:sticky;top:0;z-index:1;box-shadow:0 4px 8px rgba(0,0,0,0.35);"
        : "");
    const head = el("div", ROW);
    head.append(el("span", "font-weight:600;font-size:14px;", m.title));
    const planTip = tip("life-plan", m.help, "planning your week");
    head.append(planTip.button);
    calBox.replaceChildren(head, planTip.note);
    const hint = el("div", "font-size:13px;line-height:1.3;", m.hint);
    hint.setAttribute("aria-live", "polite");
    hint.style.display = m.hint ? "" : "none";
    calBox.append(hint);
    const grid = el(
      "table",
      "width:100%;table-layout:fixed;border-collapse:separate;border-spacing:6px;margin:-6px;width:calc(100% + 12px);",
    );
    grid.setAttribute(
      "aria-label",
      "Your week: three days, daytime and evening",
    );
    const headRow = el("tr");
    headRow.append(el("td", "width:62px;"));
    m.grid.forEach((_, i) => {
      // Today is a filled pill (shape, not just colour) and a played day is muted.
      const now = m.day === i;
      const gone = m.day !== null && i < m.day;
      const th = el(
        "th",
        "font-size:13px;font-weight:700;text-align:center;padding:2px 0;" +
          (gone ? "opacity:0.55;" : ""),
        "",
      );
      th.append(
        el(
          "span",
          now
            ? "display:inline-block;padding:2px 12px;border-radius:999px;background:var(--zw-primary);color:var(--zw-primary-ink);"
            : "",
          `Day ${i + 1}`,
        ),
      );
      if (now) th.setAttribute("aria-current", "date");
      th.setAttribute("scope", "col");
      headRow.append(th);
    });
    const thead = el("thead");
    thead.append(headRow);
    const tbody = el("tbody");
    // Columns are days; rows are time slots.
    const rows = m.grid[0].length;
    for (let slot = 0; slot < rows; slot++) {
      const tr = el("tr");
      const rowHead = el(
        "th",
        "font-size:12px;font-weight:600;text-align:left;vertical-align:middle;padding:0;",
        m.grid[0][slot].name,
      );
      rowHead.setAttribute("scope", "row");
      tr.append(rowHead);
      for (const day of m.grid) {
        const s = day[slot];
        const blocked = s.target !== null && !s.target.ok;
        const live = s.target?.ok === true;
        const td = el("td", "padding:0;vertical-align:top;");
        const b = button(
          "",
          () => h.onSlot(s.day, s.slot),
          `display:flex;flex-direction:column;gap:2px;align-items:flex-start;justify-content:flex-start;` +
            `text-align:left;padding:5px 5px 5px 6px;min-height:${pinned ? 56 : 76}px;min-width:0;width:100%;box-sizing:border-box;font-size:12px;line-height:1.25;overflow:hidden;overflow-wrap:break-word;hyphens:manual;word-break:normal;` +
            (live ? `border-color:${MINT};box-shadow:0 0 0 1px ${MINT};` : "") +
            (s.pending
              ? `border:2px solid ${MINT};box-shadow:0 0 0 2px ${MINT};background:rgba(91,227,198,0.16);`
              : "") +
            (blocked ? "opacity:0.5;border-style:dashed;" : "") +
            (s.today && !s.pending ? "background:var(--zw-control);" : ""),
          `slot-${s.day}-${s.slot}`,
        );
        const name = `Day ${s.day + 1} ${s.name.toLowerCase()}`;
        if (s.activity) {
          b.style.background = `var(--zw-${activityTint(s.activity.version)})`;
          b.style.borderLeft = `6px solid var(--zw-${activityAccent(s.activity.version)})`;
          b.append(
            activityBadge(s.activity.version, 24),
            el(
              "span",
              "font-weight:600;min-width:0;max-width:100%;overflow-wrap:break-word;hyphens:manual;",
              s.activity.label,
            ),
            el("span", "opacity:0.8;", `+${s.activity.points} living pts`),
          );
        } else if (s.blocked) {
          b.append(el("span", "font-weight:600;", s.blocked));
        } else if (s.pending) {
          b.append(el("span", "font-weight:700;", "Chosen"));
        } else {
          b.append(el("span", "opacity:0.7;", "Rest (+1 energy)"));
        }
        if (blocked && s.target) {
          b.append(el("span", "color:var(--zw-goal);", s.target.reason));
        }
        b.disabled = s.played || blocked || s.blocked !== null;
        b.setAttribute("aria-pressed", String(s.pending));
        b.setAttribute("aria-label", slotAriaLabel(s, name));
        if (s.played) b.style.opacity = "0.6";
        td.append(b);
        tr.append(td);
      }
      tbody.append(tr);
    }
    grid.append(thead, tbody);
    calBox.append(grid);
  }

  function renderOffered(m: LifePanelModel) {
    offeredBox.replaceChildren();
    for (const c of m.offered) {
      const box = el(
        "div",
        PANEL +
          "padding:8px 10px;display:flex;flex-direction:column;gap:6px;" +
          `background:var(--zw-${activityTint(c.version)});` +
          (c.selected
            ? `border-color:${MINT};box-shadow:0 0 0 1px ${MINT};`
            : "") +
          `border-left:6px solid var(--zw-${activityAccent(c.version)});` +
          (c.played ? "opacity:0.55;" : ""),
      );
      const pick = button(
        "",
        () => h.onPickActivity(c.base),
        "display:flex;flex-direction:column;gap:3px;align-items:flex-start;text-align:left;padding:8px 10px;border:0;background:transparent;width:100%;",
        `activity-${c.base}`,
      );
      pick.disabled = c.played;
      pick.setAttribute("aria-pressed", String(c.selected));
      pick.append(
        el("span", "font-weight:700;font-size:15px;", c.label),
        ...(c.doctor
          ? c.doctor.map((t) =>
              el("span", "font-size:13px;opacity:0.9;line-height:1.3;", t),
            )
          : [
              el("span", "font-size:13px;", c.facts),
              el("span", "font-size:13px;font-weight:600;", c.odds),
              ...(c.doseRisk
                ? [
                    el(
                      "span",
                      "font-size:13px;font-weight:600;color:var(--zw-notice);",
                      `! ${c.doseRisk}`,
                    ),
                  ]
                : []),
            ]),
        el(
          "span",
          "font-size:12px;opacity:0.75;",
          c.played
            ? "Played."
            : c.placedAt
              ? `On your calendar: ${c.placedAt}`
              : "",
        ),
      );
      pick.addEventListener("pointerenter", () => h.onPreview(c.version));
      pick.addEventListener("pointerleave", () => h.onPreview(null));
      pick.addEventListener("focus", () => h.onPreview(c.version));
      pick.addEventListener("blur", () => h.onPreview(null));
      const activityTip = tip(
        `activity-${c.base}`,
        [c.people, c.blurb].filter(Boolean).join(" "),
        c.label,
      );
      const activityRow = el(
        "div",
        "display:flex;align-items:flex-start;gap:2px;",
      );
      pick.style.flex = "1 1 auto";
      pick.style.width = "auto";
      pick.style.minWidth = "0";
      const badge = activityBadge(c.version);
      badge.style.marginTop = "8px";
      activityRow.append(badge, pick, activityTip.button);
      box.append(activityRow, activityTip.note);
      if (c.alt && !c.played) {
        const alt = button(
          "",
          () => h.onSwap(c.base),
          "text-align:left;padding:6px 10px;font-size:13px;min-height:44px;display:flex;align-items:center;gap:8px;" +
            `background:var(--zw-${activityTint(c.alt.version)});border-left:6px solid var(--zw-${activityAccent(c.alt.version)});`,
          `swap-${c.base}`,
        );
        const altText = el("span", "min-width:0;", c.alt.text);
        altText.append(el("span", "display:block;opacity:0.8;", c.alt.odds));
        alt.append(activityBadge(c.alt.version, 24), altText);
        alt.addEventListener("pointerenter", () =>
          h.onPreview(c.alt?.version ?? null),
        );
        alt.addEventListener("pointerleave", () => h.onPreview(null));
        box.append(alt);
      }
      offeredBox.append(box);
    }
    const rest = button(
      "",
      h.onPickRest,
      `text-align:left;padding:8px 12px;display:flex;flex-direction:row;gap:10px;align-items:center;` +
        `background:var(--zw-activity-rest-bg);border-left:6px solid var(--zw-activity-rest);` +
        (m.restSelected
          ? `border-color:${MINT};box-shadow:0 0 0 1px ${MINT};`
          : ""),
      "rest",
    );
    rest.setAttribute("aria-pressed", String(m.restSelected));
    const restText = el("span", "display:flex;flex-direction:column;gap:2px;");
    restText.append(
      el("span", "font-weight:700;font-size:15px;", "Rest"),
      el(
        "span",
        "font-size:13px;opacity:0.8;line-height:1.3;",
        "+1 energy, no exposure",
      ),
    );
    rest.append(activityBadge("rest"), restText);
    offeredBox.append(rest);
  }

  function renderSummary(s: LifeSummaryModel) {
    offeredBox.replaceChildren();
    const box = el(
      "div",
      PANEL +
        "padding:10px 12px;display:flex;flex-direction:column;gap:6px;line-height:1.4;",
    );
    box.append(
      el("div", "font-weight:700;font-size:16px;", "The week in review"),
      el("div", "", `Goal: ${s.goalText}${s.metGoal ? " You made it." : ""}`),
      el("div", "", `Medication level: ${s.medPct} (streak ${s.streak}).`),
    );
    for (const n of s.notes) box.append(el("div", "", n));
    if (s.exposed.length > 0) {
      box.append(el("div", "font-weight:600;", "What you were exposed to"));
      for (const t of s.exposed) box.append(el("div", "", `• ${t}`));
    } else {
      box.append(el("div", "", "You were not exposed to anything."));
    }
    if (s.dodged > 0) {
      box.append(
        el(
          "div",
          "opacity:0.85;",
          `${s.dodged} roll${s.dodged > 1 ? "s" : ""} came up clear.`,
        ),
      );
    }
    box.append(el("div", "opacity:0.85;", s.luck));
    box.append(
      el(
        "div",
        `font-weight:600;padding-top:4px;color:${s.battle.due ? "var(--zw-text)" : MINT};`,
        s.battle.line,
      ),
    );
    offeredBox.append(box);
  }

  return {
    update(m) {
      const focus = activeKey();
      let pickFocus: string | null = null;
      eventBox.style.display = m.event ? "flex" : "none";
      eventBox.replaceChildren(
        ...(m.event
          ? [
              el("div", "font-weight:600;", m.event.title),
              el("div", "font-size:12px;opacity:0.9;", m.event.text),
            ]
          : []),
      );
      aftermathBox.style.display = m.aftermath ? "flex" : "none";
      aftermathBox.replaceChildren(
        ...(m.aftermath
          ? [
              el("div", "font-weight:600;", m.aftermath.title),
              el("div", "font-size:12px;opacity:0.9;", m.aftermath.text),
            ]
          : []),
      );
      feelBox.style.display = m.feel.lines.length > 0 ? "flex" : "none";
      feelBox.replaceChildren(
        el("div", "font-weight:700;", "How you feel"),
        ...m.feel.lines.map((t) => el("div", "", t)),
        ...(m.feel.nudge
          ? [el("div", "font-size:13px;opacity:0.85;", m.feel.nudge)]
          : []),
      );
      bannerBox.style.display = m.banner ? "flex" : "none";
      if (m.banner) {
        const buttons = el("div", "display:flex;gap:8px;");
        buttons.append(
          ...(m.banner.canBook ? [bookBtn, playOnBtn] : [playOnBtn]),
        );
        bannerBox.replaceChildren(
          el("div", "", m.banner.text),
          ...(m.banner.note
            ? [el("div", "color:var(--zw-goal);", m.banner.note)]
            : []),
          buttons,
        );
      } else bannerBox.replaceChildren();
      renderCalendar(m);
      if (m.over && m.summary) renderSummary(m.summary);
      else renderOffered(m);
      beatsBody.replaceChildren();
      if (m.beats.length === 0) {
        beatsBody.append(
          el("div", "opacity:0.7;", "Play the week to see what happens."),
        );
      }
      for (const b of m.beats) {
        beatsBody.append(el("div", "font-weight:600;", b.day));
        for (const l of b.lines) beatsBody.append(el("div", "", l));
      }
      playBtn.style.display = m.over ? "none" : "";
      playBtn.textContent = m.playLabel;
      playDayBtn.style.display = m.over || !m.playDayLabel ? "none" : "";
      playDayBtn.textContent = m.playDayLabel ?? "";
      const sk = m.over ? m.skirmish : null;
      battleBtn.style.display = m.over && m.endLabel && !sk ? "" : "none";
      battleBtn.textContent = m.endLabel;
      choiceBox.style.display = sk ? "flex" : "none";
      if (!sk) choiceSig = "";
      else {
        const sig = `${sk.choices.map((c) => c.id).join()}|${sk.pick}`;
        if (sig !== choiceSig) {
          const firstShown = choiceSig === "";
          choiceSig = sig;
          choiceBox.replaceChildren(
            ...sk.choices.map((c) => {
              const b = button(
                c.label,
                () => h.onStartBattle(c.id),
                "min-height:52px;width:100%;font-weight:700;font-size:16px;",
                `skirmish-${c.id}`,
              );
              b.className = c.id === sk.pick ? "zw-btn zw-btn--go" : "zw-btn";
              return b;
            }),
          );
          pickFocus = firstShown ? `skirmish-${sk.pick}` : null;
        }
      }
      againBtn.style.display = m.over && m.canAgain ? "" : "none";
      if (focus) {
        const target = mounts.scroll.parentElement?.querySelector<HTMLElement>(
          `[data-key="${focus}"]`,
        );
        if (target && !(target as HTMLButtonElement).disabled) target.focus();
      }
      // The preselected place takes focus as the buttons appear, after the refocus above.
      if (pickFocus)
        choiceBox
          .querySelector<HTMLElement>(`[data-key="${pickFocus}"]`)
          ?.focus();
    },
  };
}
