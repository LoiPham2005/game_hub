import { expect, test } from "@playwright/test";

/** Đường sống còn của cả trang: khách mở web, vào ván với máy, đi một nước và máy đáp lại. */
test("khách chơi caro với máy", async ({ page }) => {
  await page.goto("/games/caro");
  await page.getByText("Khó", { exact: true }).click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const board = page.locator('.caro-board[data-active="true"]');
  await expect(board).toBeVisible({ timeout: 15_000 });
  await board.locator("button").nth(112).click();

  // Hai quân trên bàn = nước của mình được nhận VÀ máy (worker thread) đã đánh trả.
  await expect(page.locator("[data-stone]")).toHaveCount(2, { timeout: 15_000 });
});

for (const { game, from, to } of [
  { game: "chess", from: 52, to: 36 },
  { game: "xiangqi", from: 64, to: 67 },
]) {
  test(`khách chơi ${game} với máy`, async ({ page }) => {
    await page.goto(`/games/${game}`);
    await page.getByText("Khó", { exact: true }).click();
    await page.getByRole("button", { name: "Chơi với máy" }).click();

    const movable = page.locator('[data-movable="true"]');
    await expect(movable.first()).toBeVisible({ timeout: 15_000 });
    await page.locator(`[data-cell="${from}"]`).click();
    await page.locator(`[data-cell="${to}"]`).click();
    await expect(page.locator(`[data-cell="${to}"]`)).toHaveAttribute("data-piece", /./);
    await expect(movable).toHaveCount(0);
    // Máy đi xong thì tới lượt mình.
    await expect(movable.first()).toBeVisible({ timeout: 15_000 });
  });
}

test("khách đánh bida với máy", async ({ page }) => {
  await page.goto("/games/billiards");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const shoot = page.getByRole("button", { name: "Đánh", exact: true });
  await expect(shoot).toBeEnabled({ timeout: 15_000 });
  const rack = await page.locator('[data-ball="8"]').getAttribute("transform");
  await page.locator("#shot-power").fill("1");
  await shoot.click();
  await expect(shoot).toBeDisabled();
  await expect(page.locator('[data-ball="8"]')).not.toHaveAttribute("transform", rack!);
});
