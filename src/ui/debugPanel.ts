import { SCENARIO_NAMES } from "../sim/scenarios";
import { copyText, downloadText } from "./download";
import { setItalicText } from "./italics";

/** The switch that builds the next battle with #87's rules (PARAMS.newBattleRules). */
export const NEW_RULES_LABEL = "New battle rules (#87)";

/** The loadout levers (see app/loadoutOptions). */
export interface DebugLoadout {
  /** 0..1. */
  readonly med: number;
  readonly doctor: boolean;
  /** 0..1. */
  readonly residual: number;
  readonly newRules: boolean;
}

export type DebugMode = "campaign" | "battle" | "life";

/** Facilitator switches and the session-log export (campaign runs only). */
export interface SessionDebug {
  readonly brought: boolean;
  readonly probe: boolean;
  /** Builds the campaign's next battle with #87's rules. */
  readonly newRules: boolean;
  onBrought(on: boolean): void;
  onProbe(on: boolean): void;
  onNewRules(on: boolean): void;
  exportJson(): string;
  readonly fileName: string;
}

export interface DebugPanelOptions {
  /** Which screen this panel sits on; "life" hides the battle-only levers. */
  readonly mode?: DebugMode;
  /** Switches screens (the campaign loop will do this itself later). */
  onMode?(mode: DebugMode): void;
  readonly scenario: string;
  readonly seed: number;
  /** Skip turn playback (starts from prefers-reduced-motion). */
  readonly skipPlayback?: boolean;
  onSkipPlayback?(on: boolean): void;
  readonly loadout?: DebugLoadout;
  readonly session?: SessionDebug;
  /** Life screen only: a demo and test control that forces a day's dose to be missed. */
  readonly forceMiss?: { readonly days: number; onForce(day: number): void };
  /** Restart the battle with these levers (the caller also updates the URL). */
  onRestart?(loadout: DebugLoadout): void;
}

export interface DebugPanel {
  readonly element: HTMLElement;
  /** Frame stats line, e.g. "60 fps  16.6 ms (max 18.0)". */
  setStats(text: string): void;
  /** Keeps the seed field in step when the seed changes elsewhere (New seed). */
  setSeed(seed: number): void;
}

/** Small collapsible panel. Changing scenario or seed reloads with matching URL parameters. */
export function createDebugPanel(
  root: HTMLElement,
  opts: DebugPanelOptions,
): DebugPanel {
  const panel = document.createElement("div");
  panel.style.cssText =
    "font:14px sans-serif;color:var(--zw-text-muted);background:var(--zw-raised);border:1px solid var(--zw-line);border-radius:6px;" +
    "padding:4px;display:flex;flex-direction:column;gap:6px;align-items:stretch;";

  const toggle = document.createElement("button");
  toggle.type = "button";
  const body = document.createElement("div");
  body.style.cssText = "display:flex;flex-direction:column;gap:6px;";

  const control =
    "min-height:44px;font:inherit;box-sizing:border-box;padding:0 8px;";
  const label = (text: string, el: HTMLElement) => {
    const l = document.createElement("label");
    l.style.cssText =
      "display:flex;flex-direction:column;gap:2px;font-size:12px;";
    l.append(text, el);
    return l;
  };

  const select = document.createElement("select");
  select.style.cssText = control;
  for (const name of SCENARIO_NAMES) {
    const o = document.createElement("option");
    o.value = name;
    setItalicText(o, name);
    select.appendChild(o);
  }
  select.value = opts.scenario;

  const seed = document.createElement("input");
  seed.type = "number";
  seed.step = "1";
  seed.value = String(opts.seed);
  seed.style.cssText = control + "width:8em;";

  const mode = opts.mode ?? "battle";
  const modeSelect = document.createElement("select");
  modeSelect.style.cssText = control;
  for (const m of ["campaign", "life", "battle"] as const) {
    const o = document.createElement("option");
    o.value = m;
    setItalicText(
      o,
      m === "campaign"
        ? "Campaign"
        : m === "life"
          ? "Life phase only (calendar)"
          : "Battle only",
    );
    modeSelect.appendChild(o);
  }
  modeSelect.value = mode;
  modeSelect.addEventListener("change", () =>
    opts.onMode?.(modeSelect.value as DebugMode),
  );

  const apply = () => {
    const n = Number(seed.value);
    if (seed.value.trim() === "" || !Number.isFinite(n)) return;
    const url = new URL(window.location.href);
    if (mode === "battle") url.searchParams.set("scenario", select.value);
    url.searchParams.set("seed", String(n));
    window.location.assign(url);
  };
  select.addEventListener("change", apply);
  seed.addEventListener("change", apply);

  const skip = document.createElement("input");
  skip.type = "checkbox";
  skip.checked = opts.skipPlayback ?? false;
  skip.style.cssText = "width:20px;height:20px;margin:0;";
  skip.addEventListener("change", () => opts.onSkipPlayback?.(skip.checked));
  const skipRow = document.createElement("label");
  skipRow.style.cssText =
    "display:flex;align-items:center;gap:8px;min-height:44px;font-size:12px;";
  skipRow.append(skip, "Skip playback (reduced motion)");

  const slider = (value: number) => {
    const r = document.createElement("input");
    r.type = "range";
    r.min = "0";
    r.max = "100";
    r.step = "1";
    r.value = String(Math.round(value * 100));
    r.style.cssText = "min-height:44px;width:100%;margin:0;";
    return r;
  };
  const sliderRow = (text: string, r: HTMLInputElement) => {
    const out = document.createElement("span");
    const show = () => setItalicText(out, `${r.value}%`);
    show();
    r.addEventListener("input", show);
    const l = document.createElement("label");
    l.style.cssText =
      "display:flex;flex-direction:column;gap:2px;font-size:12px;";
    const head = document.createElement("span");
    head.style.cssText = "display:flex;justify-content:space-between;";
    head.append(text, out);
    l.append(head, r);
    return l;
  };
  const check = (
    text: string,
    on: boolean,
    change: (v: boolean) => void = () => {},
  ) => {
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = on;
    cb.style.cssText = "width:20px;height:20px;margin:0;";
    cb.addEventListener("change", () => change(cb.checked));
    const row = document.createElement("label");
    row.style.cssText =
      "display:flex;align-items:center;gap:8px;min-height:44px;font-size:12px;";
    row.append(cb, text);
    return { row, cb };
  };
  const med = slider(opts.loadout?.med ?? 1);
  const residual = slider(opts.loadout?.residual ?? 0);
  const doctor = document.createElement("input");
  doctor.type = "checkbox";
  doctor.checked = opts.loadout?.doctor ?? false;
  doctor.style.cssText = "width:20px;height:20px;margin:0;";
  const doctorRow = document.createElement("label");
  doctorRow.style.cssText =
    "display:flex;align-items:center;gap:8px;min-height:44px;font-size:12px;";
  doctorRow.append(doctor, "Doctor visit (strong charge, reveals hidden)");
  const newRules = check(NEW_RULES_LABEL, opts.loadout?.newRules ?? false);
  const restart = document.createElement("button");
  restart.type = "button";
  setItalicText(restart, "Restart battle with this loadout");
  restart.style.cssText = control;
  restart.addEventListener("click", () =>
    opts.onRestart?.({
      med: Number(med.value) / 100,
      doctor: doctor.checked,
      residual: Number(residual.value) / 100,
      newRules: newRules.cb.checked,
    }),
  );

  const sessionRows: HTMLElement[] = [];
  if (opts.session) {
    const session = opts.session;
    const status = document.createElement("div");
    status.setAttribute("role", "status");
    status.style.cssText = "font-size:12px;min-height:1.2em;";
    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    setItalicText(exportBtn, "Export session JSON");
    exportBtn.style.cssText = control;
    exportBtn.addEventListener("click", () => {
      downloadText(session.fileName, session.exportJson());
      setItalicText(status, "Saved a file.");
    });
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    setItalicText(copyBtn, "Copy session JSON");
    copyBtn.style.cssText = control;
    copyBtn.addEventListener("click", () => {
      void copyText(session.exportJson()).then((ok) => {
        setItalicText(status, ok ? "Copied." : "Copy was blocked. Use Export.");
      });
    });
    sessionRows.push(
      check(
        "Show the 'you brought' strip at battle start",
        session.brought,
        session.onBrought,
      ).row,
      check(
        "Prediction probe on turns 2, 4 and 6",
        session.probe,
        session.onProbe,
      ).row,
      check(NEW_RULES_LABEL, session.newRules, session.onNewRules).row,
      exportBtn,
      copyBtn,
      status,
    );
  }

  const missRows: HTMLElement[] = [];
  if (opts.forceMiss) {
    const fm = opts.forceMiss;
    const row = document.createElement("div");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Force a missed dose");
    row.style.cssText =
      "display:flex;flex-direction:column;gap:2px;font-size:12px;";
    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:6px;";
    for (let day = 0; day < fm.days; day++) {
      const b = document.createElement("button");
      b.type = "button";
      setItalicText(b, `Day ${day + 1}`);
      b.dataset.key = `debug-miss-${day}`;
      b.style.cssText = control + "flex:1 1 0;";
      b.setAttribute("aria-label", `Force a missed dose on day ${day + 1}`);
      b.addEventListener("click", () => fm.onForce(day));
      btns.append(b);
    }
    row.append("Force a missed dose", btns);
    missRows.push(row);
  }

  const stats = document.createElement("div");
  stats.style.cssText = "font:11px monospace;opacity:0.8;padding:0 4px;";

  body.append(
    label("Screen", modeSelect),
    label("Seed", seed),
    ...missRows,
    ...sessionRows,
  );
  if (mode === "battle") {
    body.prepend(label("Scenario", select));
    body.append(
      sliderRow("Medication level", med),
      doctorRow,
      sliderRow("Residual kill chance", residual),
      newRules.row,
      restart,
      skipRow,
    );
  }

  let open = false;
  const sync = () => {
    body.style.display = open ? "flex" : "none";
    setItalicText(toggle, open ? "Debug ▴" : "Debug ▾");
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.style.cssText = control + "opacity:0.8;";
  toggle.addEventListener("click", () => {
    open = !open;
    sync();
  });
  sync();

  panel.append(toggle, stats, body);
  root.appendChild(panel);
  return {
    element: panel,
    setStats(text) {
      setItalicText(stats, text);
    },
    setSeed(n) {
      seed.value = String(n);
    },
  };
}
