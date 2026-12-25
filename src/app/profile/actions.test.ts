import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, can, update } = vi.hoisted(() => ({
  getSession: vi.fn(),
  can: vi.fn(),
  update: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSession }));
vi.mock("@/services/permission.service", () => ({ permissionService: { can } }));
vi.mock("@/services/user.service", () => ({ userService: { update } }));

import { saveProfileAction } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue({ sub: "u1" });
  can.mockResolvedValue(true);
});

describe("saveProfileAction", () => {
  it("lưu tên và nhân vật cho chính người đang đăng nhập, bỏ trường lạ", async () => {
    const input = { fullName: "  An  ", avatar: "dragon", roleKeys: ["ADMIN"] };
    expect(await saveProfileAction(input)).toEqual({});
    expect(update).toHaveBeenCalledWith(
      "u1",
      { fullName: "An", avatar: "dragon" },
      { actorId: "u1" },
    );
  });

  it.each([
    [{ fullName: "A", avatar: "cat" }, "fullName"],
    [{ fullName: "a".repeat(25), avatar: "cat" }, "fullName"],
    [{ fullName: "An", avatar: "unicorn" }, "avatar"],
  ])("từ chối %j", async (input, field) => {
    const state = await saveProfileAction(input);
    expect(state.fieldErrors).toHaveProperty(field);
    expect(update).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập thì không lưu", async () => {
    getSession.mockResolvedValue(null);
    expect(await saveProfileAction({ fullName: "An", avatar: "cat" })).toHaveProperty("error");
    expect(update).not.toHaveBeenCalled();
  });
});
