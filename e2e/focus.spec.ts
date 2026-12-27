import { expect, test, type Page } from "@playwright/test";
import { BEGIN_LABEL, VARIANTS } from "../src/app/arcs";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { OUTCOME_BUTTONS } from "../src/ui/outcome";
import {
  expectSettled,
  mainButton,
  playOut,
  startSummer,
  timeSlot,
  watchErrors,
} from "./support";

// Keyboard focus: Tab stays out of the board and side panel behind a card, and a keyboard pick on
// the week screen moves on to the next step (#126).

test.use({ reducedMotion: "reduce" });

/** Presses Tab, then Shift+Tab, more times than any card has controls; lists where focus went. */
async function tabStops(page: Page): Promise<string[]> {
  const stops: string[] = [];
  for (const key of ["Tab", "Shift+Tab"])
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(key);
      stops.push(
        await page.evaluate(() => {
          const e = document.activeElement;
          if (e?.closest("#app")) return "behind the card";
          return e?.getAttribute("aria-label") ?? e?.textContent ?? "";
        }),
      );
    }
  return stops;
}

/** Tab reaches the board or side panel. */
const reachesBoard = async (page: Page) =>
  (await tabStops(page)).includes("behind the card");

test("Tab stays on a finished fight's card, and reaches the board once it is put away", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await page.goto("./?arc=1&part=b&seed=1");
  await playOut(page);
  const stops = await tabStops(page);
  expect(stops).not.toContain("behind the card");
  expect(stops).toContain(OUTCOME_BUTTONS.peek);
  // The Menu button stays in reach over the card.
  expect(stops).toContain(MENU_LABEL);

  await page.getByRole("button", { name: OUTCOME_BUTTONS.peek }).click();
  expect(await reachesBoard(page)).toBe(true);
  expect(problems()).toEqual([]);
});

test("Tab stays out of the panel from the title to the week, and no screen is left inert", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await page.goto("./");
  await expectSettled(page);
  expect(await reachesBoard(page)).toBe(false);
  await mainButton(page).click();
  await expect(page.getByRole("dialog")).toContainText(VARIANTS[0].label);
  expect(await reachesBoard(page)).toBe(false);

  await startSummer(page); // its first-visit help card is open
  expect(await reachesBoard(page)).toBe(false);
  await page.getByRole("button", { name: HELP_CLOSE_LABEL }).click();
  expect(await reachesBoard(page)).toBe(true);

  // Browser Back opens the menu over the week, and Back again closes it.
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await reachesBoard(page)).toBe(false);
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await reachesBoard(page)).toBe(true);
  expect(problems()).toEqual([]);
});

test("browser Back from an intro leaves the next screen usable", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await page.goto("./?arc=1");
  await expectSettled(page);
  await page.goBack(); // to the arc picker
  await expect(page.getByRole("dialog")).toContainText(VARIANTS[0].label);
  await page.goto("./?arc=1");
  await expectSettled(page);
  await page.getByRole("button", { name: BEGIN_LABEL }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await reachesBoard(page)).toBe(true);
  expect(problems()).toEqual([]);
});

test("a week can be planned and played with Enter alone", async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto("./?mode=life&seed=7");
  await page.getByRole("button", { name: HELP_CLOSE_LABEL }).click();
  const focused = page.locator(":focus");
  await page.locator('[data-key^="activity-"]').first().focus();
  await page.keyboard.press("Enter");
  await expect(focused).toHaveAttribute("data-key", /^slot-/);
  const picked = await focused.getAttribute("data-key");
  await page.keyboard.press("Enter");
  // Placed: focus stays on the time slot, which now holds the activity.
  await expect(focused).toHaveAttribute("data-key", picked!);

  // A pointer click leaves focus where the click put it.
  await timeSlot(page, 2, 1).click();
  await expect(timeSlot(page, 2, 1)).toBeFocused();
  await page.keyboard.press("Escape");

  // Play to the end of the week, whatever stops it on the way.
  await page.locator('[data-key="play"]').focus();
  await expect(async () => {
    await expect(focused).toHaveAttribute("data-key", /./, { timeout: 500 });
    if (!(await page.locator('[data-key="play"]').isVisible())) return;
    const playOn = page.locator('[data-key="banner-play-on"]');
    if (await playOn.isVisible()) await playOn.focus();
    await page.keyboard.press("Enter");
    throw new Error("the week is not over yet");
  }).toPass();
  await expect(focused).toHaveAttribute("data-key", /^(battle|skirmish-)/);
  expect(problems()).toEqual([]);
});
