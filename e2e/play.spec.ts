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
    // Hình quân cạnh tên từng phình ra che cả trang.
    const icon = await page.locator('.board-frame [data-seat-anchor="0"] > *').boundingBox();
    expect(icon!.width).toBeLessThan(48);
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

test("khách chơi ma sói với máy tới lúc trời sáng", async ({ page }) => {
  test.setTimeout(100_000);
  await page.goto("/games/werewolf");
  // Tự chọn vai: bỏ Sói Đầu Đàn, thêm Thám Tử.
  await page.getByRole("button", { name: "Tự chọn từng vai" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Sói Đầu Đàn" }).click();
  await picker.getByRole("button", { name: "Thám Tử" }).click();
  await expect(picker.getByRole("button", { name: "Thám Tử" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await picker.getByRole("button", { name: "Xong" }).click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.locator(".ww-stage");
  await page.getByRole("button", { name: "Tôi đã rõ vai" }).click({ timeout: 15_000 });
  await expect(stage).toHaveAttribute("data-phase", "night", { timeout: 20_000 });
  await expect(page.locator(".ww-player")).toHaveCount(8);
  await expect(page.getByTitle(/Mỗi đêm so hai người/)).toBeVisible();
  // Mình không làm gì thì hết giờ đêm vẫn qua.
  await expect(stage).toHaveAttribute("data-phase", "dawn", { timeout: 50_000 });
});

test("ném cà chua và lè lưỡi trong phòng", async ({ page }) => {
  await page.goto("/games/caro");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const flying = page.locator("main > div[aria-hidden] > div");
  await page.getByRole("button", { name: "cà chua" }).click({ timeout: 15_000 });
  await expect(flying.first()).toBeAttached();
  await expect(flying).toHaveCount(0, { timeout: 10_000 });
  await page.getByRole("button", { name: "Lè lưỡi" }).click();
  await expect(flying.filter({ hasText: "😜" }).first()).toBeAttached();
});

test("khách chơi đặt bom với máy: đi, đặt bom, bị loại thì biết", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/bomber");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  await expect(page.getByRole("img", { name: "Sân đặt bom" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".bm-hud li")).toHaveCount(4);
  const me = page.locator('.bm-anchor[data-seat-anchor="0"]');
  await expect(page.locator(".bm-count")).toHaveText("CHẠY!", { timeout: 15_000 });
  const left = () => me.evaluate((element) => parseFloat(element.style.left));
  const start = await left();
  await page.keyboard.down("ArrowRight");
  await expect.poll(left).toBeGreaterThan(start + 3);
  await page.keyboard.up("ArrowRight");

  // Đứng yên trên quả bom của mình.
  await page.keyboard.press("Space");
  await expect(page.locator(".bm-feed")).toContainText("Bạn tự nổ mình", { timeout: 10_000 });
  await expect(page.locator('.bm-hud li[data-you="true"]')).toHaveAttribute("data-alive", "false");
});

test("khách đua xe với máy: đếm ngược, lên ga là xe chạy, mở to màn hình", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/racing");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.getByRole("group", { name: "Đường đua" });
  await expect(stage.locator("canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".rc-standings li")).toHaveCount(6);
  await expect(page.locator(".rc-count")).toHaveText("CHẠY!", { timeout: 15_000 });
  const speed = async () => Number(await page.locator(".rc-speed p span").textContent());
  expect(await speed()).toBe(0);
  await page.keyboard.down("ArrowUp");
  await expect.poll(speed).toBeGreaterThan(60);

  await page.getByRole("button", { name: "Mở to kín màn hình" }).click();
  const { width } = page.viewportSize()!;
  await expect.poll(async () => (await stage.boundingBox())!.width).toBe(width);
  await page.getByRole("button", { name: "Thu nhỏ lại" }).click();
  await page.keyboard.up("ArrowUp");
});

test("khách đập niêu đất với máy: bịt mắt đi mò, vung gậy, rồi hô cho người sau", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/games/claypot");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.getByRole("group", { name: "Sân đình đập niêu" });
  await expect(stage.locator("canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".cp-scores li")).toHaveCount(5);
  // Người chơi hoặc bị bịt mắt trước, hoặc đứng hô trước; cả hai đều phải tới lượt.
  const steer = page.getByRole("group", { name: "Điều khiển khi bịt mắt" });
  const calls = page.getByRole("group", { name: "Hô cho người bịt mắt" });
  let [hasSwung, hasCalled] = [false, false];
  await expect(async () => {
    if (!hasSwung && (await steer.isVisible())) {
      await expect(stage).toHaveAttribute("data-blind", "true");
      await expect(page.locator(".cp-map")).toHaveCount(0);
      await page.keyboard.press("Space");
      await expect(page.locator(".cp-outcome")).toBeVisible();
      hasSwung = true;
    }
    if (!hasCalled && (await calls.isVisible())) {
      await expect(page.locator(".cp-map")).toBeVisible();
      await calls.getByRole("button", { name: "Dừng" }).click();
      await expect(page.locator('.cp-shout[data-word="stop"]').first()).toBeVisible();
      hasCalled = true;
    }
    expect(hasSwung || hasCalled).toBe(true);
  }).toPass({ timeout: 40_000, intervals: [150] });
});

test("khách đá bóng với máy: đếm ngược, đồng hồ chạy, mở to màn hình", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/football");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.getByRole("group", { name: "Sân bóng đá" });
  await expect(stage.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".fb-score")).toContainText("Sao Đỏ");
  await expect(stage).toHaveAttribute("data-stage", "play", { timeout: 15_000 });
  const clock = await page.locator(".fb-clock").textContent();
  await page.keyboard.down("KeyD");
  await expect(page.locator(".fb-clock")).not.toHaveText(clock!);
  await page.keyboard.up("KeyD");

  await page.getByRole("button", { name: "Mở to kín màn hình" }).click();
  const { width } = page.viewportSize()!;
  await expect.poll(async () => (await stage.boundingBox())!.width).toBe(width);
});

test("khách đánh cầu lông với máy: giao cầu, đánh qua lại, có điểm", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/games/badminton");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.getByRole("group", { name: "Sân cầu lông" });
  await expect(stage.locator("canvas")).toBeVisible({ timeout: 20_000 });
  await expect(stage).toHaveAttribute("data-stage", "serve", { timeout: 15_000 });
  await expect(page.locator(".bd-hint")).toContainText("giao cầu");
  await expect(async () => {
    await page.keyboard.press("KeyK");
    await expect(stage).toHaveAttribute("data-stage", "rally", { timeout: 300 });
  }).toPass({ timeout: 12_000 });
  // Không đỡ nữa: cầu rơi thì phải có người được điểm.
  await expect(page.locator(".bd-point, .bd-hawk")).toBeVisible({ timeout: 40_000 });
  const points = await page.locator(".bd-team b").allTextContents();
  expect(points.map(Number).reduce((sum, value) => sum + value)).toBeGreaterThan(0);
});

test("khách chơi rắn săn mồi với máy: đếm ngược, rê chuột để lái, dài ra", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/snake");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.locator(".sn-stage");
  await expect(page.locator(".sn-count")).toHaveText("CHẠY!", { timeout: 15_000 });
  await expect(page.locator(".sn-rows li")).toHaveCount(6);
  // Máy đi ăn mồi nên bảng hạng phải nhích lên khỏi 20 lúc đầu.
  const best = async () => Number(await page.locator(".sn-rows output").first().textContent());
  await expect.poll(best, { timeout: 15_000 }).toBeGreaterThan(30);
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.3);

  await page.getByRole("button", { name: "Mở to kín màn hình" }).click();
  const { width } = page.viewportSize()!;
  await expect.poll(async () => (await stage.boundingBox())!.width).toBe(width);
});

test("khách đấu đối kháng với máy: chọn võ sĩ, đánh trúng, mở to", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/brawl");
  await page.getByText("Dễ", { exact: true }).click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  await page.locator('.bw-card[data-fighter="tiger"]').click();

  await expect(page.locator(".bw-headline")).toHaveText("ĐÁNH!", { timeout: 15_000 });
  const health = page.getByRole("meter").nth(1);
  await expect(health).toHaveAttribute("aria-valuenow", "100");
  await page.keyboard.down("KeyD");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("KeyJ");
        return Number(await health.getAttribute("aria-valuenow"));
      },
      { timeout: 20_000 },
    )
    .toBeLessThan(100);
  await page.keyboard.up("KeyD");

  await page.getByRole("button", { name: "Mở to" }).click();
  const { width } = page.viewportSize()!;
  const stage = page.locator(".bw-stage");
  await expect.poll(async () => (await stage.boundingBox())!.width).toBe(width);
});

test("khách bắn tọa độ với máy: đi, kéo ná để bắn, máy bắn trả", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/artillery");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.getByRole("group", { name: "Sân đấu bắn pháo" });
  await expect(stage).toHaveAttribute("data-act", "true", { timeout: 20_000 });
  await expect(page.locator(".ar-players li")).toHaveCount(2);
  await page.getByRole("button", { name: "Chùm ba" }).click();
  const steps = page.locator(".ar-steps");
  const left = () => steps.evaluate((element) => Number(element.style.getPropertyValue("--steps")));
  await expect.poll(left).toBe(1);
  // Đất sinh ngẫu nhiên, có khi bên phải là dốc đứng: đi không được thì quay sang trái.
  for (const key of ["ArrowRight", "ArrowLeft"]) {
    await page.keyboard.down(key);
    await page.waitForTimeout(1_200);
    await page.keyboard.up(key);
    if ((await left()) < 0.95) break;
  }
  expect(await left()).toBeLessThan(0.95);

  const { x, y, width, height } = (await stage.boundingBox())!;
  const [cx, cy] = [x + width / 2, y + height * 0.4];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 60, cy + 90, { steps: 4 });
  await expect(page.locator(".ar-dial b").first()).toHaveText("56°");
  await page.mouse.up();
  await expect(stage).toHaveAttribute("data-act", "false");
  // Hết hai viên chùm ba còn một, tới máy bắn rồi lại tới mình.
  await expect(page.getByRole("button", { name: "Chùm ba" })).toContainText("1");
  await expect(page.locator(".ar-headline")).toHaveText("Lượt của Tí", { timeout: 15_000 });
  // Xui thì phát đó hất mình xuống vực, ván xong luôn.
  const isDone = page.getByRole("button", { name: "Chơi ván nữa" });
  await expect
    .poll(
      async () => (await stage.getAttribute("data-act")) === "true" || (await isDone.isVisible()),
      { timeout: 25_000 },
    )
    .toBe(true);
});

test("khách chơi bài màu với máy: chia bài, đánh hoặc bốc, tới lượt máy", async ({ page }) => {
  await page.goto("/games/colorcards");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const hand = page.getByRole("group", { name: "Bài của bạn" }).getByRole("button");
  await expect(hand).toHaveCount(7, { timeout: 20_000 });
  const prompt = page.locator(".cc-prompt");
  await expect(prompt).toHaveAttribute("data-active", "true", { timeout: 10_000 });
  const playable = page.locator('.cc-hand-card[data-playable="true"]');
  if ((await playable.count()) > 0) {
    await playable.first().click();
    const suits = page.getByRole("dialog", { name: "Chọn chất mới" });
    if (await suits.isVisible()) await suits.getByRole("button", { name: /Lửa/ }).click();
    await expect(hand).toHaveCount(6);
  } else {
    await page.getByRole("button", { name: "Bốc bài" }).click();
    await expect(hand).toHaveCount(8);
  }
});

test("khách chơi cờ tỷ phú với máy: đổ xúc xắc, quyết định, tới lượt máy", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/tycoon");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  await expect(page.getByRole("group", { name: "Bàn Cờ Tỷ Phú" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".tc-hud li")).toHaveCount(4);

  // Bấm một ô bất kỳ lúc nào cũng xem được giá.
  await page.getByRole("button", { name: "Hà Nội, Giá 360", exact: false }).click();
  await expect(page.locator(".tc-card")).toContainText("Đại đô thị");
  await page.getByRole("button", { name: "Đóng" }).click();

  const mine = page.locator('.tc-hud li[data-turn="true"]').getByText("Bạn", { exact: true });
  await expect(mine).toBeVisible();
  // Đổ đôi thì được đi thêm, nên làm tới khi lượt sang máy.
  await expect(async () => {
    const choice = page.locator(".tc-actions button").first();
    const roll = page.locator('.tc-roll[data-ready="true"]');
    if (await choice.isVisible()) await choice.click({ timeout: 500 });
    else if (await roll.isVisible()) await roll.click({ timeout: 500 });
    await expect(mine).toBeHidden({ timeout: 300 });
  }).toPass({ timeout: 40_000 });
  await expect(page.locator(".tc-caption")).toContainText(/Tí/, { timeout: 15_000 });
});

test("khách chơi lô tô với máy: chọn tờ, nghe hô, đặt hạt lên số vừa gọi", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/games/loto");
  await page.getByText("Nhanh", { exact: false }).first().click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  await page.locator(".lt-pick:enabled").first().click({ timeout: 15_000 });
  await expect(page.locator(".lt-history i").first()).toBeVisible({ timeout: 25_000 });
  // Số vừa gọi có thể không nằm trong tờ của mình, nên chờ tới số có.
  const hot = page.locator('.lt-sheet button[data-glow="true"]').first();
  await hot.click({ timeout: 50_000 });
  await expect(page.locator(".lt-sheet .lt-chip").first()).toBeVisible();
});

test("khách chơi bầu cua với máy: hé bát, đặt xu, mở bát, trả thưởng", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/baucua");
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  await page.getByRole("button", { name: /^Hé bát/ }).click({ timeout: 15_000 });
  await expect(page.locator(".bc-secret")).toBeVisible();
  const hinted = page.locator(".bc-cell[data-hint]");
  await hinted.getByRole("button", { name: /^Đặt vào ô/ }).click();
  await hinted.getByRole("button", { name: /^Đặt vào ô/ }).click();
  await expect(hinted.getByRole("button", { name: /^Rút 40 xu/ })).toBeVisible();
  await page.getByRole("button", { name: "Xong", exact: true }).click();

  // Đã thấy trước một viên nên chắc chắn thắng ít nhất bằng số đã đặt.
  await expect(page.locator(".bc-call")).toHaveText(/^Bạn thắng (40|80|120) xu!$/, {
    timeout: 30_000,
  });
  await expect(page.locator(".bc-player[data-me] .bc-purse")).toHaveText(/^(240|280|320)$/);
});

test("vòng quay may mắn: điền tên, quay ra người trúng, bỏ người đó khỏi vòng", async ({
  page,
}) => {
  await page.goto("/wheel");
  await page.getByLabel("Danh sách, mỗi dòng một mục").fill("Lan\nMinh\nHằng");
  await page.getByRole("button", { name: "QUAY", exact: true }).click();
  const winner = page.locator(".lw-win p");
  await expect(winner).toHaveText(/^(Lan|Minh|Hằng)$/, { timeout: 15_000 });
  const name = (await winner.textContent())!;
  await page.getByRole("button", { name: "Bỏ khỏi vòng" }).click();
  await expect(page.locator(".lw-slice")).toHaveCount(2);
  await expect(page.locator(".lw-slice", { hasText: name })).toHaveCount(0);
  await expect(page.locator(".lw-history")).toContainText(name);
});

test("khách chơi đấu súng với máy: vào trận, chạy, bắn thì hết đạn dần", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/games/shootout");
  await page.getByText("Dễ", { exact: true }).click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.locator(".so-stage");
  await expect(stage).toHaveAttribute("data-stage", "play", { timeout: 25_000 });
  await expect(page.locator(".so-rows li")).toHaveCount(3);
  const rounds = page.locator(".so-gun p b");
  await expect(rounds).toHaveText("30");
  await page.keyboard.down("w");
  await page.keyboard.down("j");
  await expect(rounds).not.toHaveText(/^30$/);
  await page.keyboard.up("j");
  await page.keyboard.up("w");
  await page.keyboard.down("Tab");
  await expect(page.locator(".so-table tbody tr")).toHaveCount(6);
  await page.keyboard.up("Tab");
});

test("xe tăng: chọn xe, chạy, bắn, xem bảng điểm", async ({ page }) => {
  await page.goto("/games/tanks");
  await page.getByText("Dễ", { exact: true }).click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();

  const stage = page.locator(".tk-stage");
  await page.getByRole("button", { name: /Trinh Sát/ }).click();
  await expect(stage).toHaveAttribute("data-stage", "play", { timeout: 25_000 });
  await expect(page.locator(".tk-rows li")).toHaveCount(3);
  await expect(page.locator(".tk-health b")).toHaveText("85");
  await expect(stage).toHaveAttribute("data-skill", "true");
  await page.keyboard.down("w");
  await page.keyboard.press("Shift", { delay: 120 });
  await expect(stage).toHaveAttribute("data-skill", "false");
  await page.keyboard.up("w");
  await page.keyboard.down("Tab");
  await expect(page.locator(".tk-table tbody tr")).toHaveCount(4);
  await page.keyboard.up("Tab");
});

test("trốn tìm biến hình: đổi hình rồi phân thân khi bắt đầu săn", async ({ page }) => {
  await page.goto("/games/prophunt");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const stage = page.locator(".ph-stage");
  await expect(stage).toHaveAttribute("data-role", "hide", { timeout: 15000 });
  const form = await stage.getAttribute("data-form");
  await page.keyboard.press("Space");
  await expect(stage).not.toHaveAttribute("data-form", form!);
  await expect(stage).toHaveAttribute("data-prep", "false", { timeout: 15000 });
  await page.keyboard.press("e");
  await expect(stage.getByText(/Đang vô hình/)).toBeVisible();
});

test("sinh tồn zombie: chơi một mình, đổi súng, dựng rào và ném lựu đạn", async ({ page }) => {
  await page.goto("/games/zombie");
  await page.locator("input[name=capacity]").first().locator("..").click();
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const stage = page.locator(".zb");
  await expect(stage).toHaveAttribute("data-gun", "rifle", { timeout: 15000 });
  await expect(stage).toHaveAttribute("data-count", "1");
  await page.keyboard.press("q");
  await expect(stage).toHaveAttribute("data-gun", "shotgun");
  await page.keyboard.press("e");
  await expect(stage.locator(".zb-actions button").nth(2)).toBeDisabled();
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 8000 });
  await stage.locator(".zb-actions button").last().click();
  await expect(stage.locator(".zb-actions button").last()).toBeDisabled();
});

test("câu cá tranh tài: thả câu, đợi cá cắn và giật cần", async ({ page }) => {
  await page.goto("/games/fishing");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const stage = page.locator(".gc-fishing");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 16000 });
  await page.keyboard.press("1");
  const field = stage.locator(".gc-field");
  await expect(field).toHaveAttribute("data-phase", "bite", { timeout: 6500 });
  await page.keyboard.press("Space");
  await expect(field).toHaveAttribute("data-phase", "reel");
  await expect(stage.locator(".gc-scores strong").nth(1)).not.toHaveText("0", { timeout: 16000 });
});

test("bắn cung 3D: dùng tập trung rồi bắn trúng bia", async ({ page }) => {
  await page.goto("/games/archery");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const stage = page.locator(".gc-archery");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 16000 });
  await page.keyboard.press("e");
  await expect(stage.locator(".gc-field")).toHaveAttribute("data-focus", "true");
  await page.keyboard.down("Space");
  await expect(stage.getByText(/Đủ lực/)).toBeVisible();
  await page.keyboard.up("Space");
  await expect(stage.locator(".gc-scores strong").first()).toHaveText("10");
  await expect(stage.locator(".gc-field")).toHaveAttribute("data-rival", "1", { timeout: 11000 });
});

test("xếp gạch đối kháng: đổi khối và thả nhanh", async ({ page }) => {
  await page.goto("/games/blocks");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const stage = page.locator(".gc-blocks");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 16000 });
  await page.keyboard.press("c");
  await expect(stage.locator(".gc-field")).toHaveAttribute("data-swapped", "true");
  await stage.locator("[data-block=drop]").click();
  await expect(stage.locator(".gc-field")).toHaveAttribute("data-index", "3");
  await expect(stage.locator(".gc-field")).not.toHaveAttribute("data-rival", "1", {
    timeout: 8500,
  });
});
