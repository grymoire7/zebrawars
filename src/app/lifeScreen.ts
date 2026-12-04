import { createInsetView } from "../render/insetView";
import {
  advanceDay,
  findPlaced,
  placeActivity,
  setDose,
  weekOver,
} from "../sim/life/calendar";
import { activityDef, versionsOf } from "../sim/life/activities";
import { loadoutFromLife } from "../sim/life/loadout";
import { activityPreview } from "../sim/life/preview";
import type {
  ActivityId,
  OfferedActivityId,
  LifeEvent,
  LifeState,
  LifeStep,
} from "../sim/life/types";
import { battleFromLoadout } from "../sim/battle/setup";
import { PARAMS } from "../sim/params";
import { createDebugPanel } from "../ui/debugPanel";
import { sessionOptions } from "./sessionOptions";
import { facilitator } from "./facilitator";
import { restartRequest } from "./arcModel";
import { createHelp, LIFE_LINES, LIFE_SEEN_KEY } from "../ui/help";
import { DOCTOR_NO_SLOT_NOTE, weekOpening } from "./campaignModel";
import { menuItems, whereLines } from "./gameMenuModel";
import type { Run } from "./run";
import { createLifePanel, type LifePanelModel } from "../ui/lifePanel";
import { lifePanelModel } from "./lifePanelModel";
import { lifeStatusModel } from "./lifeStatus";
import {
  dayBeatLines,
  pct,
  weekPlayStops,
  stopBanner,
  type StopBanner,
} from "./lifeWeek";
import {
  clearPending,
  earliestDoctorSlot,
  NO_PENDING,
  placementCheck,
  selectActivity,
  tapActivity,
  tapSlot,
  type Pending,
  type PickedActivity,
  type PickEffect,
} from "./lifePlan";
import { oddsText, particleCount } from "./lifeOdds";
import { createStatusStrip } from "../ui/statusStrip";
import type { Screen, ScreenEnv } from "./screen";
import { createScreenShell } from "./screenShell";

const L = PARAMS.life;

/**
 * What the week screen shows that the Run does not hold, kept when the screen is left so Continue
 * finds the week as it was. A picked activity or slot is not kept (a pick is easy to redo).
 */
interface KeptView {
  readonly cycle: number;
  readonly beats: { day: string; lines: string[] }[];
  readonly banner: StopBanner | null;
  readonly bookNote: string;
  readonly chosen: readonly [OfferedActivityId, ActivityId][];
}
const kept = new WeakMap<Run, KeptView>();

/** The calendar screen: the body inset on the board canvas, the week planner in the side panel. */
export function mountLife(env: ScreenEnv, run: Run): Screen {
  const { canvas, root, panels, ui } = env;
  document.getElementById("app")?.classList.add("life");
  let life: LifeState = run.campaign().life;
  let pending: Pending = NO_PENDING;
  let hover: ActivityId | null = null;
  let message = "";
  const back = kept.get(run);
  const restore = back && back.cycle === run.campaign().cycle ? back : null;
  let banner: StopBanner | null = restore?.banner ?? null;
  let bookNote = restore?.bookNote ?? "";
  const opening = weekOpening(run.lastEvents());
  let beats: { day: string; lines: string[] }[] = restore
    ? restore.beats
    : run.campaign().cycle > 1 || opening.length > 0
      ? [
          {
            day: `Week ${life.week} begins`,
            lines: [`You start with ${life.energy} energy.`, ...opening],
          },
        ]
      : [];
  const chosen = new Map<OfferedActivityId, ActivityId>(restore?.chosen ?? []);

  // The board only supplies the slab; the life phase puts nothing on it but the preview.
  const slab = battleFromLoadout(loadoutFromLife(life));
  const inset = createInsetView(root, slab);

  // The activity currently picked, if any (the slot half of the pick lives in `pending.slot`).
  const selOf = (): PickedActivity | null => pending.activity;
  const placed = (base: OfferedActivityId) => findPlaced(life, base);
  const versionOf = (base: OfferedActivityId): ActivityId =>
    placed(base)?.placement.activity ?? chosen.get(base) ?? base;

  const help = createHelp(ui, {
    lines: LIFE_LINES,
    seenKey: LIFE_SEEN_KEY,
  });
  // The debug standalone entry has no title to go back to, so no menu.
  const shell = createScreenShell(env, run, {
    menu: run.standalone
      ? null
      : {
          where: whereLines({
            arc: run.arc,
            variant: run.variant,
            week: {
              cycle: run.campaign().cycle,
              cycles: run.campaign().cycles,
            },
          }),
          arc: run.arc,
          items: () =>
            menuItems({ arc: run.arc, screen: "life", fightOver: false }),
          on: {
            help: () => help.open(),
            // A new run with the same seed, held in place of this one (as the arc picker starts it).
            restartSummer: () => env.go(restartRequest(run)),
            chooseArc: () => {
              run.ui("leave", "to the arc list");
              env.go({ mode: "arcs", variant: run.variant });
            },
            changeDisease: () => {
              run.ui("leave", "to the title");
              env.go({ mode: "title" });
            },
          },
        },
    otherOpen: () => false,
    pick: () => !!(pending.activity || pending.slot),
    helpOpen: () => help.isOpen(),
    closeHelp: () => help.close(),
    onPickCancel: () => {
      pending = clearPending();
      draw();
    },
    onOther: () => {},
  });
  shell.own(() => {
    kept.set(run, {
      cycle: run.campaign().cycle,
      beats,
      banner,
      bookNote,
      chosen: [...chosen],
    });
    document.getElementById("app")?.classList.remove("life");
  });
  shell.own(help);
  shell.own(inset);
  shell.own(() => {
    canvas.removeAttribute("role");
    canvas.removeAttribute("aria-label");
  });
  const apply = (fn: (l: LifeState) => LifeStep): LifeEvent[] => {
    try {
      const step = run.life(fn);
      life = run.campaign().life;
      message = "";
      return step.events.flatMap((e) => (e.type === "Life" ? [e.event] : []));
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
      return [];
    }
  };

  const previewActivity = (): ActivityId | null => {
    if (hover) return hover;
    const sel = selOf();
    return sel && sel !== "rest" ? versionOf(sel) : null;
  };

  canvas.setAttribute("role", "img");

  const showInset = () => {
    inset.setAura(life.medLevel);
    // Only what the doctor found (or one that turned active) shows; hidden ones stay hidden.
    inset.setReservoirs(life.reservoirs.filter((r) => !r.hidden || r.active));
    const activity = previewActivity();
    let label = `Body view: medication level ${pct(life.medLevel)}.`;
    if (activity && !activityDef(activity).doctor) {
      const p = activityPreview(life, activity);
      const entry = activityDef(activity).exposure.at[0] ?? { x: 3, y: 2 };
      inset.setPreview({
        kind: p.kind,
        kinds: p.kinds,
        count: particleCount(p.expectedGerms),
        entry,
      });
      label += ` Previewing ${p.label}: ${oddsText(p.chance, p.kinds)}.`;
    } else {
      inset.setPreview(null);
    }
    canvas.setAttribute("aria-label", label);
  };

  // The picked activity to preview in the Exposure cell: an activity with no slot yet (not rest, not the doctor).
  const pickActivity = (): ActivityId | null => {
    const sel = selOf();
    if (!sel || sel === "rest" || pending.slot) return null;
    const v = versionOf(sel);
    return activityDef(v).doctor ? null : v;
  };

  const model = (): LifePanelModel =>
    lifePanelModel({
      life,
      pending,
      message,
      banner,
      bookNote,
      beats,
      chosen,
      standalone: run.standalone,
      skirmishPick: run.skirmishPick(),
    });

  /** Plays today and logs its beats; null when the day could not be played. */
  function playOneDay(): LifeEvent[] | null {
    const day = life.day;
    const events = apply(() => advanceDay(life));
    if (events.length === 0) return null;
    beats = [
      { day: `Day ${day + 1}`, lines: dayBeatLines(life, events) },
      ...beats,
    ].slice(0, 4);
    return events;
  }

  const clearBanner = () => {
    banner = null;
    bookNote = "";
  };

  /** Plays days until something needs a decision; shows why it stopped. */
  function playWeek() {
    // Each day goes through the same advanceDay as the one-day button; only the stop rule is new.
    for (;;) {
      const events = playOneDay();
      if (events === null || weekOver(life)) break;
      if (weekPlayStops(events)) {
        banner = stopBanner(events, !placed("doctor") && !life.doctor);
        break;
      }
    }
  }

  /** Carries out a place or remove from the pick logic; a refused placement keeps the activity picked. */
  function runEffect(effect: PickEffect | null) {
    if (!effect) return;
    if (effect.type === "remove") {
      apply(() => placeActivity(life, effect.day, effect.slot, "rest"));
      return;
    }
    if (effect.activity === "rest") {
      // Rest on a waiting slot just clears it (rest over rest changes nothing).
      apply(() => placeActivity(life, effect.day, effect.slot, "rest"));
      return;
    }
    const base = effect.activity as OfferedActivityId;
    if (effect.day < life.day) return;
    const activity = versionOf(base);
    const check = placementCheck(life, effect.day, effect.slot, activity);
    if (!check.ok) {
      message = check.reasons[0];
      pending = { activity: base, slot: null };
      return;
    }
    const old = placed(base);
    if (
      old &&
      old.day >= life.day &&
      (old.day !== effect.day || old.slot !== effect.slot)
    ) {
      apply(() => placeActivity(life, old.day, old.slot, "rest"));
    }
    apply(() => placeActivity(life, effect.day, effect.slot, activity));
  }

  const panel = createLifePanel(panels, {
    onPickActivity: (base) => {
      clearBanner();
      const r = tapActivity(pending, base);
      pending = r.pending;
      message = "";
      runEffect(r.effect);
      draw();
    },
    onPickRest: () => {
      clearBanner();
      const r = tapActivity(pending, "rest");
      pending = r.pending;
      message = "";
      runEffect(r.effect);
      draw();
    },
    onSwap: (base) => {
      clearBanner();
      const b = base as OfferedActivityId;
      const [first, second] = versionsOf(b);
      const next = versionOf(b) === first ? second : first;
      chosen.set(b, next);
      const at = placed(b);
      if (at && at.day >= life.day) {
        apply(() => placeActivity(life, at.day, at.slot, next));
      }
      // A placed activity stays placed; only an unplaced one becomes the pick.
      pending = at ? NO_PENDING : selectActivity(pending, b);
      draw();
    },
    onSlot: (day, slot) => {
      clearBanner();
      if (day < life.day) return;
      const occupant = life.plan[day][slot];
      const r = tapSlot(
        pending,
        day,
        slot,
        occupant.activity === "rest"
          ? null
          : activityDef(occupant.activity).base,
      );
      pending = r.pending;
      message = "";
      runEffect(r.effect);
      draw();
    },
    onPlay: () => {
      clearBanner();
      playWeek();
      pending = NO_PENDING;
      draw();
    },
    onPlayDay: () => {
      clearBanner();
      playOneDay();
      pending = NO_PENDING;
      draw();
    },
    onPlayOn: () => {
      clearBanner();
      playWeek();
      draw();
    },
    onBookDoctor: () => {
      const at = earliestDoctorSlot(life);
      if (!at) {
        bookNote = DOCTOR_NO_SLOT_NOTE;
        draw();
        return;
      }
      apply(() => placeActivity(life, at.day, at.slot, "doctor"));
      clearBanner();
      pending = NO_PENDING;
      draw();
    },
    onStartBattle: (choice) => {
      if (choice) run.setSkirmishPick(choice);
      if (choice === "skin") {
        run.startSkin();
        env.go({ mode: "skinWeek", run });
        return;
      }
      if (run.standalone) {
        env.go({
          mode: "battle",
          battle: battleFromLoadout(loadoutFromLife(life)),
        });
        return;
      }
      run.endWeek();
      env.go(
        run.campaign().mode === "battle"
          ? { mode: "battle", run }
          : { mode: "quiet", run },
      );
    },
    onAgain: () => env.go({ mode: "life" }),
    onPreview: (version) => {
      hover = version as ActivityId | null;
      showInset();
    },
  });

  const debug = !facilitator.debugPanel
    ? null
    : createDebugPanel(panels.scroll, {
        mode: run.standalone ? "life" : "campaign",
        onMode: (m) =>
          env.go(m === "campaign" ? { mode: "campaign" } : { mode: m }),
        scenario: "",
        seed: run.seed,
        session: sessionOptions(run),
        // Demo and test only: the player UI has no way to skip a dose.
        forceMiss: {
          days: L.days,
          onForce: (day) => {
            clearBanner();
            apply(() => setDose(life, day, false));
            draw();
          },
        },
      });

  const strip = createStatusStrip(panels.status);
  shell.own(() => strip.clear());
  const earlierScore = () =>
    run.campaign().history.reduce((n, h) => n + h.score.total, 0);

  function draw() {
    strip.update(lifeStatusModel(life, earlierScore(), pickActivity()));
    panel.update(model());
    showInset();
  }
  draw();
  help.showFirstTime();

  shell.listen();

  return {
    setStats: (text) => debug?.setStats(text),
    tick: (dt) => inset.tick(dt),
    back: shell.menu ? () => shell.handleBack() : undefined,
    dispose: () => shell.dispose(),
  };
}
