import { expect, test, type Page } from "@playwright/test";
import { arcById, VARIANTS } from "../src/app/arcs";
import { TITLE } from "../src/app/arcModel";
import { MENU_LABELS } from "../src/app/gameMenuModel";
import { KEEP } from "../src/ui/gameMenu";
import {
  expectSettled,
  expectColourfulBackdrop,
  mainButton,
  watchErrors,
} from "./support";

const dialog = (page: Page) => page.getByRole("dialog");
const menuButton = (page: Page) => page.getByRole("button", { name: "Menu" });
const keepButton = (page: Page) => page.getByRole("button", { name: KEEP });

/** Every test ends the same way: no errors, and the screen still has colour. */
async function expectClean(page: Page, problems: () => string[]) {
  expect(problems()).toEqual([]);
  await expectColourfulBackdrop(page);
}

/**
 * Arc 2 from its intro card: the first week's life screen, with the game menu. The standalone
 * `?mode=` screens have no game menu, so the Escape and Back wiring is reached this way. The
 * first-visit help card is open; Escape closes it.
 */
async function startSummer(page: Page) {
  await page.goto("./?arc=2");
  await expectSettled(page);
  await page.getByRole("button", { name: "Begin" }).click();
  await expect(menuButton(page)).toBeVisible();
  await expectSettled(page);
}

test("the title leads to the arc picker and Back returns", async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto("./");
  await expectSettled(page);
  await mainButton(page).click();
  await expect(dialog(page)).toContainText(VARIANTS[0].label);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(dialog(page)).toContainText(TITLE);
  await expectClean(page, problems);
});

test("Escape on the title and the arc picker does nothing", async ({
  page,
}) => {
  const problems = watchErrors(page);
  /** Escape, then a pause: a delayed reaction (a timer, a transition) would show by then. */
  const pressEscape = async () => {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
  };
  await page.goto("./");
  await expectSettled(page);
  await pressEscape();
  await expect(dialog(page)).toHaveCount(1);
  await expect(dialog(page)).toContainText(TITLE);
  await mainButton(page).click();
  await expect(dialog(page)).toContainText(VARIANTS[0].label);
  await pressEscape();
  await expect(dialog(page)).toHaveCount(1);
  await expect(dialog(page)).toContainText(VARIANTS[0].label);
  await expectClean(page, problems);
});

test("browser Back on the title is the browser's own", async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto("./");
  await expectSettled(page);
  await page.goBack();
  expect(page.url()).toBe("about:blank");
  await page.goForward();
  await expect(dialog(page)).toContainText(TITLE);
  await expectClean(page, problems);
});

test("Arc 1 opens the game menu with Escape and closes it with Escape", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await page.goto("./?arc=1");
  await expectSettled(page);
  await page.getByRole("button", { name: "Begin" }).click();
  await expect(menuButton(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(keepButton(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(keepButton(page)).toBeHidden();
  await expectClean(page, problems);
});

test("a campaign week opens the game menu with Escape and closes it with Escape", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await startSummer(page);
  await page.keyboard.press("Escape"); // closes the first-visit help card
  await expect(keepButton(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(keepButton(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(keepButton(page)).toBeHidden();
  await expectClean(page, problems);
});

test("leaving a play screen through the menu disposes it", async ({ page }) => {
  const problems = watchErrors(page);
  await startSummer(page);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: MENU_LABELS.chooseArc }).click();
  await expect(dialog(page)).toContainText(arcById("summer").title);
  await expect(menuButton(page)).toHaveCount(0);
  await expect(page.locator("#sideScroll > *")).toHaveCount(0);
  await expect(page.locator("#dock > *")).toHaveCount(0);
  await page.waitForTimeout(500); // timers and the frame loop of a leaked screen would fire now
  await expectClean(page, problems);
});

test("browser Back from a play screen opens the menu, not the previous page", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await startSummer(page);
  await page.keyboard.press("Escape"); // closes the first-visit help card
  await page.goBack();
  await expect(keepButton(page)).toBeVisible();
  await page.goBack();
  await expect(keepButton(page)).toBeHidden();
  await expect(menuButton(page)).toBeVisible();
  await expectClean(page, problems);
});
