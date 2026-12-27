import type { HudMounts } from "./hud";
import { activityAccent, activityBadge, activityTint } from "./activityStyle";
import { createInfoTips } from "./infoTip";
import { germKeyText } from "../sim/germNames";
import { GERM_KINDS, type GermKindDef, type GermKindId } from "../sim/germs";
import type { PickedActivity } from "../app/lifePlan";
import type { SkirmishPick, WeekEndText } from "../app/lifeWeek";
import { GERM_COLOR_WORD as KEY_COLOR } from "./hud";
import { italicNodes, setItalicText } from "./italics";
import { byKeyboard } from "./keyboardClick";

// The calendar screen's side panel. Views are read-only: the app builds a LifePanelModel from the
// life state and passes handlers back; the panel never touches sim state.

export interface LifeActivityModel {
  /** An offered activity, or "rest": the always-available last tile. */
  readonly base: PickedActivity;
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
  /** What fight the week ends in. */
  readonly battleLine: string;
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
  onPickActivity(base: PickedActivity): void;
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

/**
 * The very narrow layout: the calendar puts one day under another. The same query as "Very narrow
 * layout" in styles.css, so change both together.
 */
export const NARROW_LAYOUT = "(max-width: 299px) and (max-aspect-ratio: 1/1)";

/** The raised box every side-panel section sits in (styles.css, "Battle side panel"). */
const PANEL = "zw-hud-panel";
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
export function createLifePanel(
  mounts: HudMounts,
  h: LifePanelHandlers,
): LifePanel {
  // Styles are classes in src/theme/styles.css ("Life side panel"), plus the battle side panel's
  // .zw-hud-panel, .zw-hud-summary and .zw-key-tiprow.
  const el = (tag: string, className = "", text = "") => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text) setItalicText(e, text);
    return e;
  };
  const tip = createInfoTips();
  const NARROW = window.matchMedia(NARROW_LAYOUT);
  const PHONE = window.matchMedia(
    "(max-width: 899px) and (max-aspect-ratio: 5/4) and (min-height: 501px)",
  );
  const button = (
    text: string,
    onClick: (e: MouseEvent) => void,
    className = "",
    key = "",
  ): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    setItalicText(b, text);
    b.className = `zw-life-btn ${className}`.trim();
    if (key) b.dataset.key = key;
    b.addEventListener("click", onClick);
    return b;
  };
  /** An activity's colours: its card tint and its accent stripe (used by .zw-life-slot--act and the like). */
  const tint = (e: HTMLElement, version: string) => {
    e.style.setProperty("--tint", `var(--zw-${activityTint(version)})`);
    e.style.setProperty("--accent", `var(--zw-${activityAccent(version)})`);
  };
  const calBox = el("div", `${PANEL} zw-life-card`);
  const feelBox = el("div", "zw-life-feel");
  feelBox.setAttribute("role", "status");
  const aftermathBox = el("div", "zw-life-note zw-life-note--dashed");
  aftermathBox.setAttribute("role", "status");
  const eventBox = el("div", "zw-life-note");
  eventBox.setAttribute("role", "status");
  const offeredBox = el("div", "zw-life-offered");
  const beatsBox = el("details", PANEL) as HTMLDetailsElement;
  beatsBox.open = true;
  const beatsBody = el("div", "zw-life-body");
  beatsBody.setAttribute("aria-live", "polite");
  beatsBox.append(el("summary", "zw-hud-summary", "What happened"), beatsBody);
  const key = el("details", PANEL) as HTMLDetailsElement;
  key.open = window.matchMedia("(min-width: 900px)").matches;
  key.append(el("summary", "zw-hud-summary", "Key"));
  const keyBody = el("div", "zw-life-body");
  const dot = (className: string) => {
    const d = el("span", `zw-life-dot ${className}`);
    d.setAttribute("aria-hidden", "true");
    return d;
  };
  const keyRow = (mark: HTMLElement, text: string) => {
    const r = el("div", "zw-life-keyrow");
    r.append(mark, ...italicNodes(text));
    return r;
  };
  const keyTip = tip(
    "life-key",
    "The glow fades when a dose is missed. More orange dots mean better odds of an exposure. A pale ring always means a shell.",
    "the key",
  );
  keyBody.append(
    el("div", "zw-key-tiprow", "Good to know"),
    keyRow(dot("zw-life-dot--med"), "Green glow: your medication"),
    ...KEY_ORDER.map((id) => {
      const def: GermKindDef = GERM_KINDS[id];
      const rod = def.look === "rod";
      const sealed = def.wall === "sealed";
      const mark = dot(
        "zw-life-dot--germ" +
          (def.shape === "mold" ? " zw-life-dot--spiky" : "") +
          (rod ? " zw-life-dot--rod" : "") +
          (sealed ? " zw-life-dot--sealed" : ""),
      );
      mark.style.setProperty("--germ", `var(--zw-${id})`);
      return keyRow(
        mark,
        `${KEY_COLOR[id]} ${def.shape === "mold" ? "spiky" : rod ? "rod-shaped" : "round"} dots${sealed ? " with a ring" : ""}: ${germKeyText(id)}${sealed ? " in a shell" : ""}`,
      );
    }),
    keyRow(
      dot("zw-life-dot--found"),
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
    "zw-btn zw-btn--go zw-life-main",
    "play",
  );
  const playDayBtn = button("", h.onPlayDay, "zw-btn zw-life-day", "play-day");
  const battleBtn = button(
    "",
    () => h.onStartBattle(),
    "zw-btn zw-btn--go zw-life-main",
    "battle",
  );
  const againBtn = button(
    "Plan this week again",
    h.onAgain,
    "zw-btn zw-btn--go zw-life-main",
    "again",
  );
  const bannerBox = el("div", `${PANEL} zw-life-card zw-life-banner`);
  bannerBox.style.display = "none";
  bannerBox.setAttribute("role", "status");
  bannerBox.setAttribute("aria-live", "polite");
  bannerBox.dataset.key = "banner";
  const bookBtn = button(
    "Book the doctor",
    h.onBookDoctor,
    "zw-btn zw-life-half",
    "banner-book",
  );
  const playOnBtn = button(
    "Play on",
    h.onPlayOn,
    "zw-btn zw-life-half",
    "banner-play-on",
  );
  // A skirmish week offers its places to fight here instead of the one battle button.
  const choiceBox = el("div", "zw-life-choices");
  choiceBox.style.display = "none";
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

  /** Where a keyboard pick sends focus once the panel has redrawn; null after a pointer click. */
  let nextFocus: "timeSlot" | "activity" | null = null;
  /** Runs a pick, whose handler redraws the panel, noting where focus goes if a key made it. */
  const pickThen =
    (next: "timeSlot" | "activity", pick: () => void) => (e: MouseEvent) => {
      nextFocus = byKeyboard(e) ? next : null;
      pick();
      nextFocus = null;
    };

  const side = mounts.scroll.parentElement;
  const find = (selector: string) =>
    side?.querySelector<HTMLButtonElement>(selector) ?? null;
  const control = (key: string) => find(`[data-key="${key}"]`);
  /** On the page, enabled and shown (the bar's controls hide with an inline display). */
  const usable = (b: HTMLButtonElement | null): b is HTMLButtonElement => {
    if (!b?.isConnected || b.disabled) return false;
    for (let e: HTMLElement | null = b; e && e !== side; e = e.parentElement)
      if (e.style.display === "none") return false;
    return true;
  };

  /** A way to find the focused control again after a redraw; null when focus is outside the panel. */
  const focusedControl = (): (() => HTMLButtonElement | null) | null => {
    const active = document.activeElement as HTMLButtonElement | null;
    if (!active || !side?.contains(active)) return null;
    const { key, tip } = active.dataset;
    if (key) return () => control(key);
    if (tip) return () => find(`[data-tip="${tip}"]`);
    return () => active;
  };

  /** The control a keyboard pick leads to, or null when nothing was picked or nothing can take it. */
  const pickTarget = (m: LifePanelModel): HTMLButtonElement | null => {
    if (nextFocus === "timeSlot") {
      const sel = m.offered.find((c) => c.selected);
      if (!sel) return null;
      // Rest has no target to check: it can go in any open time slot.
      const timeSlots = m.grid
        .flat()
        .filter((s) => sel.base === "rest" || s.target?.ok)
        .map((s) => control(`slot-${s.day}-${s.slot}`));
      return timeSlots.find(usable) ?? null;
    }
    if (nextFocus === "activity" && m.grid.flat().some((s) => s.pending))
      return (
        m.offered.map((c) => control(`activity-${c.base}`)).find(usable) ?? null
      );
    return null;
  };

  /** Where focus goes when its control is gone, hidden or disabled: the next thing to press. */
  const fallbackTarget = () =>
    [bannerBox.querySelector("button"), battleBtn, playBtn, againBtn].find(
      usable,
    ) ?? null;

  function renderCalendar(m: LifePanelModel) {
    // Phone portrait with something picked: the calendar pins itself to the top of the scroll
    // area, compact, so the activity list (and its easier version) stays reachable below it
    // without any scrolling back and forth.
    const picked =
      m.offered.some((c) => c.selected) ||
      m.grid.some((d) => d.some((s) => s.pending));
    const pinned = picked && !m.over && PHONE.matches;
    calBox.className =
      `${PANEL} zw-life-card` + (pinned ? " zw-life-cal--pinned" : "");
    const head = el("div", "zw-life-row");
    head.append(el("span", "zw-life-caltitle", m.title));
    const planTip = tip("life-plan", m.help, "planning your week");
    head.append(planTip.button);
    calBox.replaceChildren(head, planTip.note);
    const hint = el("div", "zw-life-hint", m.hint);
    hint.setAttribute("aria-live", "polite");
    hint.style.display = m.hint ? "" : "none";
    calBox.append(hint);
    const grid = el("table", "zw-life-grid");
    grid.setAttribute(
      "aria-label",
      "Your week: three days, daytime and evening",
    );
    const row = (...cells: HTMLElement[]) => {
      const tr = el("tr");
      tr.append(...cells);
      return tr;
    };
    const dayHead = (i: number, scope: "col" | "rowgroup") => {
      // Today is a filled pill (shape, not just colour) and a played day is muted.
      const now = m.day === i;
      const gone = m.day !== null && i < m.day;
      const th = el(
        "th",
        "zw-life-dayhead" + (gone ? " zw-life-dayhead--gone" : ""),
      );
      th.append(el("span", now ? "zw-life-today" : "", `Day ${i + 1}`));
      if (now) th.setAttribute("aria-current", "date");
      th.setAttribute("scope", scope);
      return th;
    };
    const timeSlotHead = (name: string) => {
      const th = el("th", "zw-life-slothead", name);
      th.setAttribute("scope", "row");
      return th;
    };
    const timeSlotCell = (s: LifePanelModel["grid"][number][number]) => {
      const blocked = s.target !== null && !s.target.ok;
      const live = s.target?.ok === true;
      const td = el("td", "zw-life-cell");
      const b = button(
        "",
        pickThen("activity", () => h.onSlot(s.day, s.slot)),
        "zw-life-slot" +
          (live ? " zw-life-slot--live" : "") +
          (s.pending ? " zw-life-slot--pending" : "") +
          (blocked ? " zw-life-slot--blocked" : "") +
          (s.today && !s.pending ? " zw-life-slot--today" : "") +
          (s.activity ? " zw-life-slot--act" : "") +
          (s.played ? " zw-life-slot--played" : ""),
        `slot-${s.day}-${s.slot}`,
      );
      const name = `Day ${s.day + 1} ${s.name.toLowerCase()}`;
      if (s.activity) {
        tint(b, s.activity.version);
        b.append(
          activityBadge(s.activity.version, 24),
          el("span", "zw-life-slotname", s.activity.label),
          el("span", "zw-life-pts", `+${s.activity.points} living pts`),
        );
      } else if (s.blocked) {
        b.append(el("span", "zw-life-strong", s.blocked));
      } else if (s.pending) {
        b.append(el("span", "zw-life-bold", "Chosen"));
      } else {
        b.append(el("span", "zw-life-faint", "Rest (+1 energy)"));
      }
      if (blocked && s.target) {
        b.append(el("span", "zw-life-why", s.target.reason));
      }
      b.disabled = s.played || blocked || s.blocked !== null;
      b.setAttribute("aria-pressed", String(s.pending));
      b.setAttribute("aria-label", slotAriaLabel(s, name));
      td.append(b);
      return td;
    };
    if (NARROW.matches) {
      // One day under another, in the order they are read and tabbed through.
      grid.classList.add("zw-life-grid--days");
      grid.append(
        ...m.grid.map((day, i) => {
          const tbody = el("tbody");
          tbody.append(
            row(dayHead(i, "rowgroup")),
            ...day.map((s) => row(timeSlotHead(s.name), timeSlotCell(s))),
          );
          return tbody;
        }),
      );
    } else {
      // Columns are days; rows are time slots.
      const thead = el("thead");
      thead.append(
        row(
          el("td", "zw-life-corner"),
          ...m.grid.map((_, i) => dayHead(i, "col")),
        ),
      );
      const tbody = el("tbody");
      tbody.append(
        ...m.grid[0].map((first, time) =>
          row(
            timeSlotHead(first.name),
            ...m.grid.map((day) => timeSlotCell(day[time])),
          ),
        ),
      );
      grid.append(thead, tbody);
    }
    calBox.append(grid);
  }

  function renderOffered(m: LifePanelModel) {
    offeredBox.replaceChildren();
    for (const c of m.offered) {
      const box = el(
        "div",
        `${PANEL} zw-life-card zw-life-act` +
          (c.selected ? " zw-life-act--selected" : "") +
          (c.played ? " zw-life-act--played" : ""),
      );
      tint(box, c.version);
      const pick = button(
        "",
        pickThen("timeSlot", () => h.onPickActivity(c.base)),
        "zw-life-pick",
        `activity-${c.base}`,
      );
      pick.disabled = c.played;
      pick.setAttribute("aria-pressed", String(c.selected));
      pick.append(
        el("span", "zw-life-pickname", c.label),
        ...(c.doctor
          ? c.doctor.map((t) => el("span", "zw-life-docline", t))
          : [
              el("span", "zw-life-facts", c.facts),
              ...(c.odds ? [el("span", "zw-life-odds", c.odds)] : []),
              ...(c.doseRisk
                ? [el("span", "zw-life-odds zw-life-risk", `! ${c.doseRisk}`)]
                : []),
            ]),
        el(
          "span",
          "zw-life-placed",
          c.played
            ? "Played."
            : c.placedAt
              ? `On your calendar: ${c.placedAt}`
              : "",
        ),
      );
      if (c.base !== "rest") {
        pick.addEventListener("pointerenter", () => h.onPreview(c.version));
        pick.addEventListener("pointerleave", () => h.onPreview(null));
        pick.addEventListener("focus", () => h.onPreview(c.version));
        pick.addEventListener("blur", () => h.onPreview(null));
      }
      const tipText = [c.people, c.blurb].filter(Boolean).join(" ");
      const activityTip = tipText
        ? tip(`activity-${c.base}`, tipText, c.label)
        : null;
      const activityRow = el("div", "zw-life-actrow");
      const badge = activityBadge(c.version);
      badge.classList.add("zw-life-actbadge");
      activityRow.append(badge, pick);
      box.append(activityRow);
      if (activityTip) {
        activityRow.append(activityTip.button);
        box.append(activityTip.note);
      }
      if (c.alt && !c.played) {
        const alt = button(
          "",
          () => h.onSwap(c.base),
          "zw-life-alt",
          `swap-${c.base}`,
        );
        tint(alt, c.alt.version);
        const altText = el("span", "zw-life-alttext", c.alt.text);
        altText.append(el("span", "zw-life-altodds", c.alt.odds));
        alt.append(activityBadge(c.alt.version, 24), altText);
        alt.addEventListener("pointerenter", () =>
          h.onPreview(c.alt?.version ?? null),
        );
        alt.addEventListener("pointerleave", () => h.onPreview(null));
        // Only focus that shows its ring: a tap swaps the versions and leaves focus on this button,
        // which now offers the old one, while the preview should show the one just chosen.
        alt.addEventListener("focus", () => {
          if (alt.matches(":focus-visible"))
            h.onPreview(c.alt?.version ?? null);
        });
        alt.addEventListener("blur", () => h.onPreview(null));
        box.append(alt);
      }
      offeredBox.append(box);
    }
  }

  function renderSummary(s: LifeSummaryModel) {
    offeredBox.replaceChildren();
    const box = el("div", `${PANEL} zw-life-review`);
    box.append(
      el("div", "zw-life-reviewhead", "The week in review"),
      el("div", "", `Goal: ${s.goalText}${s.metGoal ? " You made it." : ""}`),
      el("div", "", `Medication level: ${s.medPct} (streak ${s.streak}).`),
    );
    for (const n of s.notes) box.append(el("div", "", n));
    if (s.exposed.length > 0) {
      box.append(el("div", "zw-life-strong", "What you were exposed to"));
      for (const t of s.exposed) box.append(el("div", "", `• ${t}`));
    } else {
      box.append(el("div", "", "You were not exposed to anything."));
    }
    if (s.dodged > 0) {
      box.append(
        el(
          "div",
          "zw-life-quiet",
          `${s.dodged} roll${s.dodged > 1 ? "s" : ""} came up clear.`,
        ),
      );
    }
    box.append(el("div", "zw-life-quiet", s.luck));
    box.append(el("div", "zw-life-battleline", s.battleLine));
    offeredBox.append(box);
  }

  return {
    update(m) {
      const refind = focusedControl();
      let pickFocus: string | null = null;
      eventBox.style.display = m.event ? "flex" : "none";
      eventBox.replaceChildren(
        ...(m.event
          ? [
              el("div", "zw-life-strong", m.event.title),
              el("div", "zw-life-notetext", m.event.text),
            ]
          : []),
      );
      aftermathBox.style.display = m.aftermath ? "flex" : "none";
      aftermathBox.replaceChildren(
        ...(m.aftermath
          ? [
              el("div", "zw-life-strong", m.aftermath.title),
              el("div", "zw-life-notetext", m.aftermath.text),
            ]
          : []),
      );
      feelBox.style.display = m.feel.lines.length > 0 ? "flex" : "none";
      feelBox.replaceChildren(
        el("div", "zw-life-bold", "How you feel"),
        ...m.feel.lines.map((t) => el("div", "", t)),
        ...(m.feel.nudge ? [el("div", "zw-life-nudge", m.feel.nudge)] : []),
      );
      bannerBox.style.display = m.banner ? "flex" : "none";
      if (m.banner) {
        const buttons = el("div", "zw-life-banbtns");
        buttons.append(
          ...(m.banner.canBook ? [bookBtn, playOnBtn] : [playOnBtn]),
        );
        bannerBox.replaceChildren(
          el("div", "", m.banner.text),
          ...(m.banner.note ? [el("div", "zw-life-why", m.banner.note)] : []),
          buttons,
        );
      } else bannerBox.replaceChildren();
      renderCalendar(m);
      if (m.over && m.summary) renderSummary(m.summary);
      else renderOffered(m);
      beatsBody.replaceChildren();
      if (m.beats.length === 0) {
        beatsBody.append(
          el("div", "zw-life-faint", "Play the week to see what happens."),
        );
      }
      for (const b of m.beats) {
        beatsBody.append(el("div", "zw-life-strong", b.day));
        for (const l of b.lines) beatsBody.append(el("div", "", l));
      }
      playBtn.style.display = m.over ? "none" : "";
      setItalicText(playBtn, m.playLabel);
      playDayBtn.style.display = m.over || !m.playDayLabel ? "none" : "";
      setItalicText(playDayBtn, m.playDayLabel ?? "");
      const sk = m.over ? m.skirmish : null;
      battleBtn.style.display = m.over && m.endLabel && !sk ? "" : "none";
      setItalicText(battleBtn, m.endLabel);
      choiceBox.style.display = sk ? "flex" : "none";
      if (!sk) choiceSig = "";
      else {
        const sig = `${sk.choices.map((c) => c.id).join()}|${sk.pick}`;
        if (sig !== choiceSig) {
          const firstShown = choiceSig === "";
          choiceSig = sig;
          choiceBox.replaceChildren(
            ...sk.choices.map((c) => {
              return button(
                c.label,
                () => h.onStartBattle(c.id),
                (c.id === sk.pick ? "zw-btn zw-btn--go" : "zw-btn") +
                  " zw-life-main",
                `skirmish-${c.id}`,
              );
            }),
          );
          pickFocus = firstShown ? `skirmish-${sk.pick}` : null;
        }
      }
      againBtn.style.display = m.over && m.canAgain ? "" : "none";
      // A screen reader can click without focus, so a pick moves focus wherever it was.
      const next = pickTarget(m);
      if (next) {
        // The picked activity's button is gone, and not every browser says so with a blur.
        h.onPreview(null);
        next.focus();
      } else if (refind) {
        const again = refind();
        (usable(again) ? again : fallbackTarget())?.focus();
      }
      // The preselected place takes focus as the buttons appear, after the refocus above.
      if (pickFocus)
        choiceBox
          .querySelector<HTMLElement>(`[data-key="${pickFocus}"]`)
          ?.focus();
    },
  };
}
