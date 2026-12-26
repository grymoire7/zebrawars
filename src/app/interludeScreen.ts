import { createInsetView } from "../render/insetView";
import { battleFromLoadout } from "../sim/battle/setup";
import { campaignSummary } from "../sim/campaign";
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
import { SUMMARY_TITLE, summaryCard } from "./summaryModel";
import { arcById } from "./arcs";
import { FINISHED_NOTE, menuItems, whereLines } from "./gameMenuModel";
import type { Run } from "./run";
import type { Screen, ScreenEnv } from "./screen";
import { createScreenShell, leaveActions } from "./screenShell";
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

/** The beats between weeks that have no board: the campaign summary and the epilogue. */
export function mountInterlude(
  env: ScreenEnv,
  run: Run,
  kind: "summary" | "epilogue",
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
      leaveNote: FINISHED_NOTE,
      arc: run.arc,
      items: () =>
        menuItems({
          arc: run.arc,
          screen: "interlude",
          fightOver: false,
        }),
      on: {
        help: () => help.open(),
        restartFight: () => {},
        restartSummer: () => {},
        ...leaveActions(env, run, run.variant),
      },
    },
    // The card owns Escape. The summary and the epilogue read as messages to dismiss, and there is
    // nothing under them to return to, so there it does nothing; in the score details it goes back
    // to the summary. The menu button and Back still open the menu.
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
      paragraphs: e.paragraphs,
      // The run is kept, and its score was recorded once, so the summary comes back the same.
      buttons: [
        {
          label: EPILOGUE_BACK,
          tone: "go",
          onClick: () => env.go({ mode: "summary", run }),
        },
      ],
    };
  } else {
    const { score } = campaignSummary(c);
    const rec = recordOnce(run, score.total, score.choices, score.outcomeScore);
    model = {
      title: SUMMARY_TITLE,
      summary: summaryCard(arcById(run.arc), c.history, c.cycles, score, rec),
      buttons: [
        // Only the ways to play on: the game menu holds the ways out (another arc or disease).
        ...completeButtons(
          run.arc,
          run.variant,
          run.seed,
          undefined,
          run.difficulty,
        )
          .filter((b) => b.to.mode === "arcPlay")
          .map((b) => ({
            label: b.label,
            tone: b.primary ? ("go" as const) : undefined,
            onClick: () => env.go(b.to),
          })),
        ...(epilogue.on
          ? [
              {
                label: EPILOGUE_LABEL,
                tone: "quiet" as const,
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
