import { expect, test } from "@playwright/test";
import { TITLE } from "../src/app/arcModel";
import { NO_WEBGL } from "../src/app/webglModel";

test("the title loads with WebGL and no console errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));

  await page.goto("./");
  const card = page.getByRole("dialog");
  await expect(card).toBeVisible();
  await expect(card).toContainText(TITLE);

  // Without WebGL the game swaps itself for this card, and every later check would pass on it.
  await expect(page.getByText(NO_WEBGL.title)).toHaveCount(0);
  expect(problems).toEqual([]);
});
