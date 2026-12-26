import { expect, test, type Page } from "@playwright/test";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import { LIFE_PANEL_COPY } from "../src/app/lifePanelModel";
import { swarmName } from "../src/sim/names";
import {
  expectSettled,
  placeSwarmsAndStart,
  timeSlot,
  watchErrors,
} from "./support";

// Escape and Back on the standalone `?mode=` screens, which have no game menu (#124): Escape only
// closes or cancels what is open, and Back is the browser's own. skin.spec.ts covers Escape on
// `?mode=skin`.

/** Escape, then a pause: a menu that opened late would show by then. Nothing is open after it. */
async function expectEscapeOpensNothing(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** The screen at `url`, its first-visit help card closed with Escape. */
async function openPastHelp(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expectSettled(page);
  await expectEscapeOpensNothing(page);
  await expect(page.getByRole("button", { name: MENU_LABEL })).toHaveCount(0);
}

// #125: Escape leaves the pick as it is when the week screen has no menu.
test.fixme("?mode=life: Escape closes help, then cancels a pick, then does nothing", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await openPastHelp(page, "./?mode=life&event=none");
  const band = page.locator('[data-key="activity-band"]');
  await band.click();
  await expect(band).toHaveAttribute("aria-pressed", "true");
  await expectEscapeOpensNothing(page);
  await expect(band).toHaveAttribute("aria-pressed", "false");
  await expectEscapeOpensNothing(page);
  await expect(timeSlot(page, 0, 0)).toBeEnabled();
  expect(problems()).toEqual([]);
});

test("?mode=life: a finished week ignores Escape and can be planned again", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await openPastHelp(page, "./?mode=life&event=none");
  await page.locator('[data-key="play"]').click();
  const done = page.getByText(LIFE_PANEL_COPY.titleDone(1), { exact: true });
  await expect(done).toBeVisible();
  await expectEscapeOpensNothing(page);
  await expect(done).toBeVisible();
  await page.locator('[data-key="again"]').click();
  await expect(
    page.getByText(LIFE_PANEL_COPY.title(1), { exact: true }),
  ).toBeVisible();
  await expect(timeSlot(page, 0, 0)).toBeEnabled();
  expect(problems()).toEqual([]);
});

test("?mode=battle: Escape closes help, then drops the picked swarm, then does nothing", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await openPastHelp(page, "./?mode=battle&seed=1");
  await placeSwarmsAndStart(page);
  const swarm = page
    .locator("button[aria-pressed]")
    .filter({ hasText: swarmName("s1") });
  await page.keyboard.press("1");
  await expect(swarm).toHaveAttribute("aria-pressed", "true");
  await expectEscapeOpensNothing(page);
  await expect(swarm).toHaveAttribute("aria-pressed", "false");
  await expectEscapeOpensNothing(page);
  expect(problems()).toEqual([]);
});

for (const mode of ["life", "battle", "skin"])
  test(`?mode=${mode}: browser Back leaves the page`, async ({ page }) => {
    const problems = watchErrors(page);
    await page.goto(`./?mode=${mode}`);
    await expectSettled(page);
    await page.goBack();
    expect(page.url()).toBe("about:blank");
    expect(problems()).toEqual([]);
  });
