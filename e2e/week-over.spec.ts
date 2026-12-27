import { expect, test, type Page } from "@playwright/test";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import { LIFE_PANEL_COPY } from "../src/app/lifePanelModel";
import { pct, weekEndText } from "../src/app/lifeWeek";
import { PLACE_LABEL } from "../src/app/placementModel";
import { createCampaign, type Campaign } from "../src/sim/campaign";
import { CAMPAIGN_BOTS, playLifeWeek } from "../src/sim/campaignBots";
import { battleDue } from "../src/sim/life/loadout";
import { PARAMS } from "../src/sim/params";
import {
  continueSummer,
  expectColourfulBackdrop,
  expectPrimaryReachable,
  expectSettled,
  mainButton,
  timeSlot,
  watchErrors,
} from "./support";

// The week-over panel: the week in review and the buttons that lead to its fight (#124). A summer
// whose first week has just been played is put in the browser as a save, so Continue opens it.

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

const WEEKS = [
  {
    name: "a quiet week",
    bot: "home",
    fight: "skirmish",
    buttons: ["skirmish-lung", "skirmish-skin"],
  },
  { name: "a risky week", bot: "risky", fight: "full", buttons: ["battle"] },
] as const;
const [QUIET, RISKY] = WEEKS;

function playedWeek({ bot, fight }: (typeof WEEKS)[number]): Campaign {
  const start = createCampaign({
    seed: 1,
    residualKillChance: PARAMS.residualByVariant.xl,
  }).state;
  const played = playLifeWeek(
    start,
    CAMPAIGN_BOTS[bot]!(() => 0.5, start.life),
  );
  expect(battleDue(played.life).battleKind, "the week ends in").toBe(fight);
  return played;
}

/** The panel for `campaign`, with the first-visit help card closed. */
async function openWeekOver(page: Page, campaign: Campaign): Promise<void> {
  await continueSummer(page, campaign);
  await expect(heading(page)).toBeVisible();
  await expectSettled(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

const heading = (page: Page) =>
  page.getByText(LIFE_PANEL_COPY.titleDone(1), { exact: true });
/** A button of the week screen by its `data-key`. */
const control = (page: Page, key: string) =>
  page.locator(`button[data-key="${key}"]`);
const menu = (page: Page) => page.getByRole("dialog", { name: MENU_LABEL });

for (const vp of VIEWPORTS) {
  test.describe(`the week-over panel at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const week of WEEKS)
      test(`${week.name}: the review can be read and its buttons are in view`, async ({
        page,
      }) => {
        const problems = watchErrors(page);
        const campaign = playedWeek(week);
        await openWeekOver(page, campaign);

        for (const key of week.buttons) {
          await expect(control(page, key)).toBeInViewport({ ratio: 1 });
          // Already in view, so this adds that nothing covers it.
          await expectPrimaryReachable(page, control(page, key));
        }
        // The week is over: nothing left to play, and only a debug start plans it again.
        for (const key of ["play", "play-day", "again"])
          await expect(control(page, key)).toBeHidden();
        await expect(timeSlot(page, 2, 1)).toBeDisabled();

        const { life } = campaign;
        const { battleKind, reasons } = battleDue(life);
        const { line } = weekEndText(battleKind, reasons, pct(life.medLevel));
        await expectPrimaryReachable(page, page.getByText(line));
        await expectColourfulBackdrop(page);
        expect(problems()).toEqual([]);
      });

    test("Escape and Back each open the menu and close it again", async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await openWeekOver(page, playedWeek(QUIET));
      for (const press of [
        () => page.keyboard.press("Escape"),
        () => page.goBack(),
      ]) {
        await press();
        await expect(menu(page)).toBeVisible();
        await press();
        await expect(menu(page)).toBeHidden();
        await expect(heading(page)).toBeVisible();
      }
      expect(problems()).toEqual([]);
    });
  });
}

test("a quiet week starts on the lungs, and Enter fights there", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await openWeekOver(page, playedWeek(QUIET));
  await expect(control(page, "skirmish-lung")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: PLACE_LABEL })).toBeVisible();
  await expect(heading(page)).toHaveCount(0);
  expect(problems()).toEqual([]);
});

test("closing the strip over a campaign fight by key goes to the board, not to Play Turn", async ({
  page,
}) => {
  await openWeekOver(page, playedWeek(QUIET));
  await expect(control(page, "skirmish-lung")).toBeFocused();
  await page.keyboard.press("Enter");
  // The fight's own help card is open.
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#scene")).toBeFocused();
  const strip = page.locator(".zw-brought-close");
  await strip.focus();
  await page.keyboard.press("Enter");
  await expect(strip).toBeHidden();
  await expect(page.locator("#scene")).toBeFocused();
});

test("a quiet week can be fought on the skin", async ({ page }) => {
  const problems = watchErrors(page);
  await openWeekOver(page, playedWeek(QUIET));
  await control(page, "skirmish-skin").click();
  await expectSettled(page);
  await mainButton(page).click();
  await expect(page.getByRole("status")).toHaveText("Your move");
  await expect(heading(page)).toHaveCount(0);
  expect(problems()).toEqual([]);
});

test("a risky week leads to its battle", async ({ page }) => {
  const problems = watchErrors(page);
  await openWeekOver(page, playedWeek(RISKY));
  await control(page, "battle").click();
  await expect(page.getByRole("button", { name: PLACE_LABEL })).toBeVisible();
  await expect(heading(page)).toHaveCount(0);
  expect(problems()).toEqual([]);
});
