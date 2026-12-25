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
