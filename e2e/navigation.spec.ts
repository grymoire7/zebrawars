import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ABOUT_COPY } from "../src/app/aboutModel";
import { arcById, BEGIN_LABEL, VARIANTS } from "../src/app/arcs";
import { BACK_LABEL, TITLE } from "../src/app/arcModel";
import {
  KEEP_PLAYING,
  MENU_LABEL,
  MENU_LABELS,
} from "../src/app/gameMenuModel";
import {
  expectSettled,
  expectColourfulBackdrop,
  mainButton,
  startSummer,
  watchErrors,
} from "./support";

/** Read as a file: Node cannot import package.json the way the build does. */
const VERSION = (
  JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { version: string }
).version;

const dialog = (page: Page) => page.getByRole("dialog");
const menuButton = (page: Page) =>
  page.getByRole("button", { name: MENU_LABEL });
const keepButton = (page: Page) =>
  page.getByRole("button", { name: KEEP_PLAYING });

/** Every test ends the same way: no errors, and the screen still has colour. */
async function expectClean(page: Page, problems: () => string[]) {
  expect(problems()).toEqual([]);
  await expectColourfulBackdrop(page);
}

test("the title leads to the arc picker and Back returns", async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto("./");
  await expectSettled(page);
  await mainButton(page).click();
  await expect(dialog(page)).toContainText(VARIANTS[0].label);
  await page.getByRole("button", { name: BACK_LABEL, exact: true }).click();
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
  await page.getByRole("button", { name: BEGIN_LABEL }).click();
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

test("About shows the released version from the title and the game menu, and closes back", async ({
  page,
}) => {
  const problems = watchErrors(page);
  const about = page.getByRole("button", {
    name: MENU_LABELS.about,
    exact: true,
  });
  const shown = page.getByText(ABOUT_COPY.version(VERSION), { exact: true });
  const back = page.getByRole("button", { name: BACK_LABEL, exact: true });
  await page.goto("./");
  await expectSettled(page);
  const waysBack = [
    () => back.click(),
    () => page.keyboard.press("Escape"),
    () => page.goBack(),
  ];
  for (const goBack of waysBack) {
    await about.click();
    await expect(shown).toBeVisible();
    await expectColourfulBackdrop(page);
    await goBack();
    await expect(shown).toHaveCount(0);
    await expect(dialog(page)).toContainText(TITLE);
  }

  await startSummer(page);
  await page.keyboard.press("Escape"); // closes the first-visit help card
  await page.keyboard.press("Escape");
  for (const goBack of waysBack) {
    await about.click();
    await expect(shown).toBeVisible();
    await goBack();
    await expect(shown).toHaveCount(0);
    await expect(keepButton(page)).toBeVisible();
  }
  await expectClean(page, problems);
});
