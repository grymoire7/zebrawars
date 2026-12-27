import { expect, test, type Page } from "@playwright/test";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import {
  CANNOT_PLAY,
  SKIN_BOARD_LABEL,
  SKIN_START_CUE,
  SKIN_STATUS,
} from "../src/app/skinModel";
import { OUTCOME_BUTTONS } from "../src/ui/outcome";
import {
  continueSummer,
  expectSettled,
  mainButton,
  playedWeek,
  pressButton,
  watchErrors,
} from "./support";

const status = (page: Page) => page.locator("#dock").getByRole("status");
const board = (page: Page) => page.locator("#scene");
/** The screen-reader note (`aria-live`): the Start cue, then the tile under the cursor. */
const tileNote = (page: Page) => page.locator("#dock .zs-sr");
const menu = (page: Page) => page.getByRole("dialog", { name: MENU_LABEL });

/** The dot spreads, then the germ replies; the move is done when it is the player's turn again. */
async function expectMovePlayed(page: Page) {
  await expect(status(page)).toHaveText(SKIN_STATUS.spreading);
  await expect(status(page)).toHaveText(SKIN_STATUS.yourMove, {
    timeout: 15_000,
  });
}

/** The standalone skin screen, past its intro card by key, with the player to move. */
async function startSkin(page: Page, boardId = "slant-left") {
  await page.goto(`./?mode=skin&board=${boardId}`);
  await expectSettled(page);
  await mainButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(SKIN_STATUS.yourMove);
}

/** The summer's skin skirmish, which has the menu and the outcome card. */
async function startCampaignSkin(page: Page) {
  await continueSummer(page, playedWeek({ bot: "home", fight: "skirmish" }));
  await expectSettled(page);
  await page.keyboard.press("Escape");
  const skin = page.locator('button[data-key="skirmish-skin"]');
  await skin.focus();
  await page.keyboard.press("Enter");
  await expect(status(page)).toBeVisible();
  await expectSettled(page);
  await mainButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(board(page)).toBeFocused();
}

test("Start announces that play began, and puts focus on the board at the centre tile", async ({
  page,
}) => {
  await startSkin(page);
  await expect(tileNote(page)).toHaveText(
    `${SKIN_START_CUE} Row 3, column 3, empty`,
  );
  await expect(board(page)).toBeFocused();
  await expect(board(page)).toHaveAccessibleName(SKIN_BOARD_LABEL);
});

test("Enter right after Start places a cell on the centre tile, and so does Space later (#35)", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await startSkin(page);
  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press(key);
    await expectMovePlayed(page);
    // A move clears the note: the tile it named has changed.
    await expect(tileNote(page)).toHaveText("");
  }
  await expect(board(page)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await expect(tileNote(page)).toContainText("Row 3, column 3, your tile");
  expect(problems()).toEqual([]);
});

test("Enter right after a click on Start places a cell on the centre tile too", async ({
  page,
}) => {
  await page.goto("./?mode=skin&board=slant-left");
  await expectSettled(page);
  await mainButton(page).click();
  await page.keyboard.press("Enter");
  await expectMovePlayed(page);
});

test("the arrows move over every tile and stop at the edges, and Enter plays the tile", async ({
  page,
}) => {
  await startSkin(page);
  for (const key of ["ArrowUp", "ArrowUp", "ArrowUp"])
    await page.keyboard.press(key);
  await expect(tileNote(page)).toHaveText("Row 1, column 3, empty");
  // A tile that cannot be played is a stop too, says so, and Enter there does nothing.
  await page.keyboard.press("ArrowLeft");
  await expect(tileNote(page)).toHaveText(
    `Row 1, column 2, blocked by inflammation, ${CANNOT_PLAY}`,
  );
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(SKIN_STATUS.yourMove);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  // While the move plays out the cursor stays put, and Enter and T do nothing.
  for (const key of ["ArrowRight", "t", "Enter"])
    await page.keyboard.press(key);
  await expectMovePlayed(page);
  await page.keyboard.press("ArrowUp");
  await expect(tileNote(page)).toContainText("Row 1, column 2");
});

test("T and Shift+T jump between playable tiles, wrapping", async ({
  page,
}) => {
  await startSkin(page);
  // slant-left: row 3 is open, row 4 starts with a blocked tile.
  for (const [key, tile] of [
    ["t", "Row 3, column 4, empty"],
    ["t", "Row 3, column 5, empty"],
    ["t", "Row 4, column 2, empty"],
    ["Shift+T", "Row 3, column 5, empty"],
  ] as const) {
    await page.keyboard.press(key);
    await expect(tileNote(page)).toHaveText(tile);
  }
  for (const key of ["ArrowDown", "ArrowDown"]) await page.keyboard.press(key);
  await page.keyboard.press("t");
  await expect(tileNote(page)).toHaveText("Row 1, column 1, empty");
  await page.keyboard.press("Shift+T");
  await expect(tileNote(page)).toHaveText("Row 5, column 5, empty");
});

test("Escape on the standalone screen does nothing: it has no menu", async ({
  page,
}) => {
  await startSkin(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(board(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expectMovePlayed(page);
});

test("a press plays the tile under the pointer, takes focus off the board and hides the cursor", async ({
  page,
}) => {
  await startSkin(page);
  const box = (await board(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(status(page)).toHaveText(SKIN_STATUS.spreading);
  await expect(board(page)).not.toBeFocused();
  await expect(status(page)).toHaveText(SKIN_STATUS.yourMove, {
    timeout: 15_000,
  });
  // Nothing is focused, so Enter is nobody's.
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(SKIN_STATUS.yourMove);
  // Back on the board, the first arrow only brings the cursor back where it was.
  await board(page).evaluate((e) => e.focus());
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.keyboard.press("ArrowLeft");
  await expect(tileNote(page)).toContainText("Row 3, column 3");
});

test("during play Tab reaches the Menu button, and one Escape opens the menu", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await startCampaignSkin(page);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(board(page)).toBeFocused();
  await pressButton(page, MENU_LABEL);
  await expect(menu(page)).toBeVisible();
  expect(problems()).toEqual([]);
});

test("coming back to the board while cells spread does not name the tile as it was", async ({
  page,
}) => {
  await startCampaignSkin(page);
  await page.keyboard.press("t");
  const before = (await tileNote(page).textContent())!;
  expect(before).toContain("empty");
  for (const key of ["Enter", "Escape", "Escape"])
    await page.keyboard.press(key);
  await expect(board(page)).toBeFocused();
  await expect(status(page)).toHaveText(SKIN_STATUS.yourMove, {
    timeout: 15_000,
  });
  await expect(tileNote(page)).not.toHaveText(before);
});

test("a whole skin skirmish can be played by keyboard, through to the next week", async ({
  page,
}) => {
  test.slow();
  const problems = watchErrors(page);
  await startCampaignSkin(page);
  const card = page.getByRole("dialog");
  const yourMove = status(page).filter({ hasText: SKIN_STATUS.yourMove });
  // The waves and the germ's reply are timed; jumping over the waits makes a long game short.
  await page.clock.install();
  for (;;) {
    await expect(async () => {
      await page.clock.fastForward(500);
      await expect(yourMove.or(card).first()).toBeVisible({ timeout: 1 });
    }).toPass({ intervals: [10], timeout: 15_000 });
    if (await card.isVisible()) break;
    await expect(board(page)).toBeFocused();
    await page.keyboard.press("t");
    await page.keyboard.press("Enter");
    await expect(yourMove).toBeHidden();
  }
  await expect(card).toBeFocused();
  // Looking at the final board, the arrows still read it out.
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await board(page).focus();
  await page.keyboard.press("ArrowUp");
  const above = (await tileNote(page).textContent())!;
  await page.keyboard.press("ArrowDown");
  await expect(tileNote(page)).toHaveText(/^Row \d/);
  await expect(tileNote(page)).not.toHaveText(above);
  await pressButton(page, OUTCOME_BUTTONS.showResults);
  await expect(card).toBeFocused();
  await pressButton(page, "Start week 2");
  await expect(status(page)).toHaveCount(0);
  expect(problems()).toEqual([]);
});
