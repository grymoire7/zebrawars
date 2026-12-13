import { expect, test, type Page } from "@playwright/test";
import { SKIN_START_CUE } from "../src/app/skinModel";
import { expectSettled, mainButton, watchErrors } from "./support";

const status = (page: Page) => page.getByRole("status");
/** The screen-reader note (`aria-live`): the Start cue, then the highlighted tile's name. */
const tileNote = (page: Page) => page.locator(".zs-sr");

/** The standalone skin screen, past its intro card, with the player to move. */
async function startSkin(page: Page) {
  await page.goto("./?mode=skin");
  await expectSettled(page);
  await mainButton(page).click();
  await expect(status(page)).toHaveText("Your move");
}

test("Start announces that play began and how to place a dot", async ({
  page,
}) => {
  await startSkin(page);
  await expect(tileNote(page)).toHaveText(SKIN_START_CUE);
});

test("Tab highlights a playable tile and Enter and Space each place a dot", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await startSkin(page);

  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press("Tab");
    await expect(tileNote(page)).toContainText(/^Row \d, column \d/);
    await page.keyboard.press(key);
    // The dot spreads, then the germ replies; the move is done when it is the player's turn again.
    await expect(status(page)).toHaveText("Spreading...");
    await expect(status(page)).toHaveText("Your move", { timeout: 15_000 });
    // A move clears the note: the tile it named has changed.
    await expect(tileNote(page)).toHaveText("");
  }
  expect(problems()).toEqual([]);
});

test("Enter with nothing highlighted places no dot", async ({ page }) => {
  await startSkin(page);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  await expect(status(page)).toHaveText("Your move");
});

test("Escape clears the highlight and opens nothing: the standalone screen has no menu", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await startSkin(page);
  await page.keyboard.press("Tab");
  await expect(tileNote(page)).not.toHaveText("");
  await page.keyboard.press("Escape");
  await expect(tileNote(page)).toHaveText("");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(status(page)).toHaveText("Your move");
  expect(problems()).toEqual([]);
});
