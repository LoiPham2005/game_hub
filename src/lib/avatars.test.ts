import { describe, expect, it } from "vitest";
import { AVATAR_IDS, avatarOf } from "./avatars";

describe("avatarOf", () => {
  it("giữ nhân vật đã chọn", () => {
    expect(avatarOf("dragon", "user:1")).toBe("dragon");
  });

  it("chưa chọn hoặc giá trị lạ thì lấy theo id, lần nào cũng như nhau", () => {
    const fallback = avatarOf(null, "user:1");
    expect(AVATAR_IDS).toContain(fallback);
    expect(avatarOf("unicorn", "user:1")).toBe(fallback);
  });
});
