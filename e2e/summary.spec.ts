import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { COMPLETE_LABELS, CONTINUE_LABEL } from "../src/app/arcModel";
import { EPILOGUE_BACK, EPILOGUE_LABEL } from "../src/app/epilogue";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import type { SavedRun } from "../src/app/savedRun";
import { SUMMARY_COPY, SUMMARY_TITLE } from "../src/app/summaryModel";
import { SUMMER_KEY } from "../src/app/summerKey";
import type { Campaign } from "../src/sim/campaign";
import { CAMPAIGN_BOTS, playCampaign } from "../src/sim/campaignBots";
import { PARAMS } from "../src/sim/params";
import { createSessionLog } from "../src/sim/sessionLog";
import {
  expectColourfulBackdrop,
  expectPrimaryReachable,
  expectSettled,
  watchErrors,
} from "./support";

// The end of a summer: the summary, its score details and the epilogue (#26). A finished summer is
// put in the browser as a save, so Continue opens its summary without a campaign being played.

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

const SUMMERS = [
  { name: "a summer of battles", bot: "risky", skirmish: "lung" },
  { name: "a summer of skin skirmishes", bot: "home", skirmish: "skin" },
] as const;

function finishedSummer({ bot, skirmish }: (typeof SUMMERS)[number]): Campaign {
  return playCampaign(CAMPAIGN_BOTS[bot]!, 1, {
    skirmish,
    residualKillChance: PARAMS.residualByVariant.xl,
  });
}

/** The title with `campaign` held, then Continue to its summary. */
async function openSummary(page: Page, campaign: Campaign): Promise<void> {
  const { seed, cycles } = campaign;
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  const save: SavedRun = {
    version,
    seed,
    arc: "summer",
    variant: "xl",
    difficulty: "standard",
    skirmishPick: "lung",
    weekView: null,
    elapsed: 0,
    campaign,
    log: createSessionLog(seed, cycles, 0, "standard"),
  };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key!, text!),
    [SUMMER_KEY, JSON.stringify(save)],
  );
  await page.goto("./");
  await expectSettled(page);
  await page.getByRole("button", { name: CONTINUE_LABEL }).click();
  await expect(card(page, SUMMARY_TITLE)).toBeVisible();
  await expectSettled(page);
}

const card = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });

/** Every button at the foot of the card is wholly on screen, with nothing scrolled to get there. */
async function expectActionsInView(
  dialog: Locator,
  labels: readonly string[],
): Promise<void> {
  for (const name of labels)
    await expect(
      dialog.getByRole("button", { name, exact: true }),
    ).toBeInViewport({ ratio: 1 });
  for (const name of labels)
    // Already in view, so this adds that nothing covers it.
    await expectPrimaryReachable(
      dialog.page(),
      dialog.getByRole("button", { name, exact: true }),
    );
}

/** How far the part of the card above its buttons can scroll, and has. */
const scrolling = (dialog: Locator) =>
  dialog.locator(".zw-int-body").evaluate((e) => ({
    room: e.scrollHeight - e.clientHeight,
    at: e.scrollTop,
  }));

const SUMMARY_ACTIONS = [
  COMPLETE_LABELS.replay,
  COMPLETE_LABELS.newGame,
  EPILOGUE_LABEL,
];

for (const vp of VIEWPORTS) {
  test.describe(`the end of a summer at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const summer of SUMMERS)
      test(`${summer.name}: the whole summary fits, buttons and all`, async ({
        page,
      }) => {
        const problems = watchErrors(page);
        await openSummary(page, finishedSummer(summer));
        const summary = card(page, SUMMARY_TITLE);
        await expectActionsInView(summary, [
          ...SUMMARY_ACTIONS,
          SUMMARY_COPY.details,
        ]);
        expect((await scrolling(summary)).room).toBe(0);
        await expectColourfulBackdrop(page);
        expect(problems()).toEqual([]);
      });

    test("Escape leaves the summary up, and Back opens the menu", async ({
      page,
    }) => {
      await openSummary(page, finishedSummer(SUMMERS[0]));
      await page.keyboard.press("Escape");
      await expect(card(page, SUMMARY_TITLE)).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await page.goBack();
      await expect(
        page.getByRole("dialog", { name: MENU_LABEL }),
      ).toBeVisible();
    });

    test("the score details open, and Back or Escape returns", async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await openSummary(page, finishedSummer(SUMMERS[0]));
      const open = page.getByRole("button", { name: SUMMARY_COPY.details });
      const details = card(page, SUMMARY_COPY.details);
      const back = details.getByRole("button", {
        name: SUMMARY_COPY.detailsBack,
      });
      await open.click();
      await expectActionsInView(details, [SUMMARY_COPY.detailsBack]);
      await back.click();
      await expect(open).toBeFocused();
      await open.click();
      await expect(details).toBeVisible();
      // Beside the card: Escape still belongs to it.
      await page.mouse.click(vp.width - 4, vp.height - 4);
      await page.keyboard.press("Escape");
      await expect(card(page, SUMMARY_TITLE)).toBeVisible();
      await expect(open).toBeFocused();
      expect(problems()).toEqual([]);
    });

    test("What comes next opens the epilogue, and its button returns", async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await openSummary(page, finishedSummer(SUMMERS[0]));
      await page.getByRole("button", { name: EPILOGUE_LABEL }).click();
      const epilogue = card(page, EPILOGUE_LABEL);
      await expectActionsInView(epilogue, [EPILOGUE_BACK]);
      await page.keyboard.press("Escape");
      await expect(epilogue).toBeVisible();
      await epilogue.getByRole("button", { name: EPILOGUE_BACK }).click();
      await expectActionsInView(card(page, SUMMARY_TITLE), SUMMARY_ACTIONS);
      expect(problems()).toEqual([]);
    });
  });
}

test("on a short screen the buttons stay in view while the rest scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 480 });
  await openSummary(page, finishedSummer(SUMMERS[0]));
  const summary = card(page, SUMMARY_TITLE);
  await expectActionsInView(summary, SUMMARY_ACTIONS);
  expect((await scrolling(summary)).room).toBeGreaterThan(0);
  // From the keyboard too, with no click first.
  await page.keyboard.press("End");
  await expect
    .poll(async () => (await scrolling(summary)).at)
    .toBeGreaterThan(0);
  await expectActionsInView(summary, SUMMARY_ACTIONS);
});
