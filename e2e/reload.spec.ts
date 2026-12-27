import { expect, test, type Page } from "@playwright/test";
import { CONTINUE_LABEL, HELD_COPY, TITLE } from "../src/app/arcModel";
import { LIFE_PANEL_COPY } from "../src/app/lifePanelModel";
import { SUMMER_KEY } from "../src/app/summerKey";
import { PARAMS } from "../src/sim/params";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { expectSettled, startSummer, timeSlot, watchErrors } from "./support";

// The held summer is saved in the browser, so a reload brings it back through Continue (#73).

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

const continueButton = (page: Page) =>
  page.getByRole("button", { name: CONTINUE_LABEL });

/** The week as the player sees it: every status cell and time slot, by its accessible name. */
async function weekShown(page: Page): Promise<Record<string, string>> {
  await expect(timeSlot(page, 0, 0)).toBeVisible();
  return page.evaluate(() =>
    Object.fromEntries(
      [
        ...document.querySelectorAll<HTMLElement>(
          '[data-cell], [data-key^="slot-"]',
        ),
      ].map((e) => [
        e.dataset.cell ?? e.dataset.key ?? "",
        e.getAttribute("aria-label") ?? e.textContent,
      ]),
    ),
  );
}

/** Arc 2 with band practice and a sleepover on day 1, and that day played. Returns the week as it then shows. */
async function playFirstDay(page: Page): Promise<Record<string, string>> {
  await startSummer(page);
  await page.getByRole("button", { name: HELP_CLOSE_LABEL }).click();
  const fresh = await weekShown(page);
  await page.locator('[data-key="activity-band"]').click();
  await timeSlot(page, 0, 0).click();
  // Both time slots filled: an evening's rest would give back the energy band practice costs.
  await page.locator('[data-key="activity-sleepover"]').click();
  await timeSlot(page, 0, 1).click();
  await page.locator('[data-key="play-day"]').click();
  await expect(timeSlot(page, 0, 0)).toBeDisabled();
  const played = await weekShown(page);
  // Otherwise a new summer would pass for the one that was left.
  for (const key of ["energy", "score", "livingPoints", "slot-0-0"]) {
    expect(played[key], key).toBeTruthy();
    expect(played[key], key).not.toBe(fresh[key]);
  }
  return played;
}

for (const vp of VIEWPORTS) {
  test.describe(`reload during a week at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("Continue brings back the same week", async ({ page }) => {
      const problems = watchErrors(page);
      const left = await playFirstDay(page);

      await page.reload();
      await expect(page.getByRole("dialog")).toContainText(TITLE);
      await expect(continueButton(page)).toContainText(
        HELD_COPY.day(HELD_COPY.week(1, PARAMS.campaign.cycles), 2),
      );
      await expectSettled(page);
      await continueButton(page).click();

      await expect(
        page.getByText(LIFE_PANEL_COPY.title(1), { exact: true }),
      ).toBeVisible();
      expect(await weekShown(page)).toEqual(left);
      expect(problems()).toEqual([]);
    });

    test("a save from another version brings no Continue and no error", async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await playFirstDay(page);

      // Runs before the game does on the next load, after the page being left has last saved.
      await page.addInitScript((key) => {
        const text = localStorage.getItem(key);
        // An uncaught error, so watchErrors fails the test.
        if (!text) throw new Error("no save to change the version of");
        const save = { ...JSON.parse(text), version: "0.0.1" };
        localStorage.setItem(key, JSON.stringify(save));
      }, SUMMER_KEY);
      await page.reload();
      await expectSettled(page);
      await expect(page.getByRole("dialog")).toContainText(TITLE);
      await expect(continueButton(page)).toHaveCount(0);
      expect(problems()).toEqual([]);
    });
  });
}
