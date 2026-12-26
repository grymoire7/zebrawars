import { downloadText } from "../ui/download";
import { facilitator } from "./facilitator";
import {
  SAVED_LINE,
  exportFirst,
  logFileName,
  titleExport,
} from "./facilitatorModel";
import { ABOUT } from "./about";
import { createMenu, type Menu, type MenuModel } from "../ui/menu";
import { heldRun } from "./heldRun";
import { arcById, variantById, type VariantId } from "./arcs";
import {
  ARC_PICKER_HEADING,
  BACK_LABEL,
  TAGLINE,
  VARIANT_ACK,
  VARIANT_HEADING,
  arcCompleteTitle,
  completeButtons,
  continueChoice,
  needsReplaceConfirm,
  pickerChoices,
  diseaseChoices,
  replaceConfirmCard,
  titleFor,
} from "./arcModel";
import { IS_BETA } from "./beta";
import { MENU_LABELS } from "./gameMenuModel";
import { introCardFor, partAfterIntro } from "./tutorialModel";
import { onEscape } from "../ui/outcome";
import type { MenuRequest } from "./router";
import type { Run } from "./run";
import type { Screen, ScreenEnv, ScreenRequest } from "./screen";

const arcsRequest = (variant: VariantId): ScreenRequest => ({
  mode: "arcs",
  variant,
});

function modelFor(
  req: MenuRequest,
  go: (to: ScreenRequest) => void,
  /** Asks before a choice that would replace the held summer. */
  pick: (to: ScreenRequest | undefined) => void,
): MenuModel {
  switch (req.mode) {
    case "title": {
      const held = heldRun();
      const cont = continueChoice(
        held && { campaign: held.campaign(), variant: held.variant },
      );
      const fx = titleExport(facilitator.on, held !== null);
      const exportItem = fx &&
        held && {
          label: fx.label,
          sub: fx.sub,
          small: true,
          onClick: () => saveLog(held),
        };
      return {
        title: titleFor(IS_BETA),
        tagline: TAGLINE,
        heading: VARIANT_HEADING,
        scene: { wordmark: true, beta: IS_BETA },
        items: [
          ...(cont
            ? [
                {
                  label: cont.label,
                  sub: cont.sub,
                  primary: true,
                  onClick: () => cont.to && go(cont.to),
                },
              ]
            : []),
          ...(exportItem ? [exportItem] : []),
          ...diseaseChoices().map(({ label, sub, to }) => ({
            label,
            sub,
            ...(to && { onClick: () => go(to) }),
          })),
          {
            label: MENU_LABELS.about,
            small: true,
            onClick: () => go({ mode: "about" }),
          },
        ],
      };
    }
    case "about":
      return {
        title: ABOUT.title,
        paragraphs: ABOUT.lines,
        scene: { wordmark: false },
        buttons: [{ label: BACK_LABEL, onClick: () => go({ mode: "title" }) }],
      };
    case "arcs": {
      const held = heldRun();
      return {
        title: variantById(req.variant).label,
        paragraphs: [VARIANT_ACK],
        heading: ARC_PICKER_HEADING,
        scene: { wordmark: false },
        items: pickerChoices(
          req.variant,
          held && { campaign: held.campaign(), variant: held.variant },
        ).map((c) => ({
          label: c.label,
          sub: c.sub,
          lines: c.lines,
          onClick: () => pick(c.to),
        })),
        buttons: [{ label: BACK_LABEL, onClick: () => go({ mode: "title" }) }],
      };
    }
    case "arcComplete": {
      const arc = arcById(req.arc);
      return {
        title: arcCompleteTitle(arc),
        paragraphs: [arc.completion],
        scene: { wordmark: false },
        buttons: completeButtons(req.arc, req.variant).map((b) => ({
          label: b.label,
          primary: b.primary,
          // Go on to Arc 2 replaces a held summer, so it asks first like the picker does.
          onClick: () => pick(b.to),
        })),
      };
    }
    case "arcIntro": {
      const card = introCardFor(arcById(req.arc), req.difficulty);
      const start = (button: "begin" | "skip") =>
        go({
          mode: "arcPlay",
          arc: req.arc,
          variant: req.variant,
          part: partAfterIntro(button),
          // Arc 2 plays the seed the intro was opened with, and does not show the card again.
          ...(req.seed !== undefined ? { seed: req.seed } : {}),
          ...(req.difficulty !== undefined
            ? { difficulty: req.difficulty }
            : {}),
          introSeen: true,
        });
      return {
        title: card.title,
        paragraphs: card.paragraphs,
        scene: { wordmark: false },
        buttons: [
          { label: card.begin, primary: true, onClick: () => start("begin") },
          ...(card.skip
            ? [{ label: card.skip, onClick: () => start("skip") }]
            : []),
          { label: BACK_LABEL, onClick: () => go(arcsRequest(req.variant)) },
        ],
      };
    }
  }
}

/** Saves the held run's session log as a file; the line is what the card says afterwards. */
function saveLog(run: Run): string {
  downloadText(logFileName(run.seed), run.exportJson());
  return SAVED_LINE;
}

/** The title, About, arc picker and arc-complete screens: a menu card over an empty board. */
export function mountMenu(env: ScreenEnv, req: MenuRequest): Screen {
  const menu = createMenu(env.ui);
  let confirming = false;
  const show = () => {
    confirming = false;
    menu.show(modelFor(req, env.go, pick));
  };
  const pick = (to: ScreenRequest | undefined) => {
    if (!to) return;
    if (needsReplaceConfirm(to, heldRun() !== null)) {
      confirming = true;
      confirmReplace(menu, to, env.go, show);
      return;
    }
    env.go(to);
  };
  show();
  const ac = new AbortController();
  // Only About closes on Escape: the other cards are steps of their own, not opened over one.
  if (req.mode === "about")
    onEscape(window, () => env.go({ mode: "title" }), ac.signal);
  return {
    tick: () => {},
    setStats: () => {},
    // Browser Back steps up one screen: the question to the card it came from, the intro and the
    // arc-complete card to the picker, the picker and About to the title. The title has none, so
    // Back there is the browser's own.
    ...(req.mode === "title"
      ? {}
      : {
          back() {
            if (confirming) show();
            else
              env.go(
                req.mode === "arcs" || req.mode === "about"
                  ? { mode: "title" }
                  : arcsRequest(req.variant),
              );
          },
        }),
    dispose() {
      ac.abort();
      menu.dispose();
      env.ui.replaceChildren();
    },
  };
}

/** The in-page card before a new summer replaces the held one; keeping it comes first and has focus. */
function confirmReplace(
  menu: Menu,
  to: ScreenRequest,
  go: (to: ScreenRequest) => void,
  back: () => void,
) {
  const held = heldRun();
  // A facilitator can save the log of the summer about to be replaced.
  const first = exportFirst(facilitator.on, held !== null);
  menu.show(
    replaceConfirmCard({
      keep: back,
      replace: () => go(to),
      save: first && held ? () => saveLog(held) : undefined,
    }),
  );
}
