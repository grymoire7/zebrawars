import { expect, test } from "@playwright/test";
import { TITLE } from "../src/app/arcModel";
import { NO_WEBGL } from "../src/app/webglModel";
import { watchErrors } from "./support";

test("the title loads with WebGL and no console errors", async ({ page }) => {
  const problems = watchErrors(page);

  await page.goto("./");
  const card = page.getByRole("dialog");
  await expect(card).toBeVisible();
  await expect(card).toContainText(TITLE);

  // Without WebGL the game swaps itself for this card, and every later check would pass on it.
  await expect(page.getByText(NO_WEBGL.title)).toHaveCount(0);
  expect(problems()).toEqual([]);
});
