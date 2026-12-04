import { createInsetView } from "../render/insetView";
import { battleFromLoadout } from "../sim/battle/setup";
import { campaignSummary, weekEndPreview } from "../sim/campaign";
import { PARAMS } from "../sim/params";
import { loadoutFromLife } from "../sim/life/loadout";
import { createDebugPanel } from "../ui/debugPanel";
import { facilitator } from "./facilitator";
import {
  epilogue,
  epilogueCard,
  EPILOGUE_BACK,
  EPILOGUE_LABEL,
} from "./epilogue";
import { createHelp, LIFE_LINES, LIFE_SEEN_KEY } from "../ui/help";
import { createInterlude, type InterludeModel } from "../ui/interlude";
import { recordRun, type RecordResult } from "./bestScores";
import { completeButtons, runBestId } from "./arcModel";
import { SUMMARY_TITLE, scoreCard, summerEnding } from "./summaryModel";
import { arcById } from "./arcs";
import { weekLine } from "./campaignModel";
import { FINISHED_NOTE, menuItems, whereLines } from "./gameMenuModel";
import type { Run } from "./run";
import type { Screen, ScreenEnv } from "./screen";
import { createScreenShell } from "./screenShell";
import { sessionOptions } from "./sessionOptions";

/** Each finished run is recorded once, however often its summary is mounted. */
const recorded = new WeakMap<Run, RecordResult>();

function recordOnce(
  run: Run,
  total: number,
  choices: number,
  outcomeScore: number,
) {
  const done = recorded.get(run);
  if (done) return done;
  const c = run.campaign();
  const id = runBestId(
    run,
    c.history[0]?.score.version ?? PARAMS.score.version,
  );
  const rec = recordRun(id, { total, choices, outcomeScore });
  recorded.set(run, rec);
  return rec;
}

/** The beats between weeks that have no board: a viral week, and the campaign summary. */
export function mountInterlude(
  env: ScreenEnv,
  run: Run,
  kind: "quiet" | "summary" | "epilogue",
): Screen {
  const { root, panels, ui } = env;
  document.getElementById("app")?.classList.add("life");
  const c = run.campaign();
  const slab = battleFromLoadout(loadoutFromLife(c.life));
  const inset = createInsetView(root, slab);
  inset.setGlow(c.life.medLevel);
  const card = createInterlude(ui);
  const help = createHelp(ui, {
    lines: LIFE_LINES,
    seenKey: LIFE_SEEN_KEY,
  });
  const shell = createScreenShell(env, run, {
    menu: {
      where: whereLines({
        arc: run.arc,
        variant: run.variant,
        week: { cycle: c.cycle, cycles: c.cycles },
      }),
      leaveNote: kind !== "quiet" ? FINISHED_NOTE : undefined,
      arc: run.arc,
      items: () =>
        menuItems({ arc: run.arc, screen: "interlude", fightOver: false }),
      on: {
        help: () => help.open(),
        restartFight: () => {},
        restartSummer: () => {},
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
    // The card owns Escape: it reads as a message to dismiss, and there is nothing under it to
    // return to, so Escape does nothing (the menu button and Back still open the menu).
    otherOpen: () => true,
    pick: () => false,
    helpOpen: () => help.isOpen(),
    closeHelp: () => help.close(),
    onPickCancel: () => {},
    onOther: () => {},
  });
  shell.own(inset);
  shell.own(card);
  shell.own(help);
  shell.own(() => document.getElementById("app")?.classList.remove("life"));
  shell.listen();

  const debug = !facilitator.debugPanel
    ? null
    : createDebugPanel(panels.scroll, {
        mode: "campaign",
        onMode: (m) =>
          env.go(m === "campaign" ? { mode: "campaign" } : { mode: m }),
        scenario: "",
        seed: run.seed,
        session: sessionOptions(run),
      });

  let model: InterludeModel;
  if (kind === "epilogue") {
    const e = epilogueCard();
    model = {
      title: e.title,
      tag: e.draft,
      lead: e.paragraphs[0] ?? "",
      notes: e.paragraphs.slice(1),
      groups: [],
      // The run is kept, and its score was recorded once, so the summary comes back the same.
      buttons: [
        {
          label: EPILOGUE_BACK,
          primary: true,
          onClick: () => env.go({ mode: "summary", run }),
        },
      ],
    };
  } else if (kind === "quiet") {
    const carry = weekEndPreview(c);
    const last = c.cycle >= c.cycles;
    model = {
      title: "Just a virus",
      lead: "The doctor says it was only a virus, and you were not exposed to anything else. No fight this week. Rest up.",
      notes: [
        `You get a breather: energy goes from ${carry.energy.left} to ${carry.energy.next} for ${last ? "the days after" : "next week"}.`,
      ],
      groups: [],
      buttons: [
        {
          label: last ? "See your summary" : `Start week ${c.life.week + 1}`,
          primary: true,
          onClick: () => shell.nextWeek(),
        },
      ],
    };
  } else {
    const sum = campaignSummary(c);
    const g = sum.grades;
    const battles = g.cleared + g.contained + g.neededBackup;
    const sk = sum.skirmishes;
    const skirmishes = sk.cleared + sk.notCleared;
    const s = sum.score;
    const rec = recordOnce(run, s.total, s.choices, s.outcomeScore);
    model = {
      title: SUMMARY_TITLE,
      score: scoreCard(c.history, c.cycles, s, rec),
      lead:
        `${sum.points} living points across ${sum.weeks} weeks. ` +
        `${battles} ${battles === 1 ? "battle" : "battles"}, ${skirmishes} ${skirmishes === 1 ? "skirmish" : "skirmishes"}` +
        (sum.quietWeeks > 0 ? `, ${sum.quietWeeks} virus-only.` : "."),
      notes: [
        `Battles: ${g.cleared} all clear, ${g.contained} contained, ${g.neededBackup} needed backup. ` +
          `Skirmishes: ${sk.cleared} cleared, ${sk.notCleared} left something stirring. ` +
          `Doctor visits: ${sum.doctorVisits}${sum.earlyVisits > 0 ? ` (${sum.earlyVisits} early)` : ""}. ` +
          (sum.reservoirsLeft > 0
            ? `${sum.reservoirsLeft} still carried over at the end, and could show up as symptoms.`
            : "Nothing carried over at the end."),
      ],
      groups: c.history.map((h) => {
        const w = weekLine(h);
        return {
          head: `Week ${w.week}: ${w.livingPoints}`,
          lines: [w.result, w.doctor, w.carried],
        };
      }),
      // The summer ends here (the arc-complete screen is for the battle arcs), so its closing is on this card.
      closing: summerEnding(
        arcById(run.arc),
        sum.goalsMet,
        c.cycles,
        rec.stored && rec.entry !== null,
      ),
      buttons: [
        ...completeButtons(
          run.arc,
          run.variant,
          run.seed,
          undefined,
          run.difficulty,
        ).map((b, i) => ({
          label: b.label,
          primary: i === 0,
          onClick: () => env.go(b.to),
        })),
        ...(epilogue.on
          ? [
              {
                label: EPILOGUE_LABEL,
                onClick: () => env.go({ mode: "epilogue" as const, run }),
              },
            ]
          : []),
      ],
    };
  }
  card.show(model);

  return {
    setStats: (text) => debug?.setStats(text),
    tick: (dt) => inset.tick(dt),
    back: () => shell.handleBack(),
    dispose: () => shell.dispose(),
  };
}
