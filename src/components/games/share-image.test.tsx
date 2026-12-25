// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { GAME_IDS } from "@/games/catalog";
import { printableName, renderShareImage } from "./share-image";

describe("share image", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([...GAME_IDS, undefined])("draws the %s image without going online", async (gameId) => {
    const realFetch = globalThis.fetch;
    const remote: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith("http")) remote.push(url);
      return realFetch(input, init);
    });

    const response = await renderShareImage({
      gameId,
      brand: "Góc Chơi",
      title: "Tuấn Nguyễn rủ bạn chơi Cờ cá ngựa",
      subtitle: "Mở link là vào phòng, không cần đăng ký",
    });
    const png = Buffer.from(await response.arrayBuffer());

    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(remote).toEqual([]);
  });

  it("keeps Vietnamese names and drops characters the font cannot draw", () => {
    expect(printableName("Đỗ Thị Hằng 99")).toBe("Đỗ Thị Hằng 99");
    expect(printableName("🔥 Tuấn 🔥")).toBe("Tuấn");
    expect(printableName("玩家")).toBe("");
  });
});
