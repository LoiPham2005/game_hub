"use server";

import { defineAuthedAction } from "@/lib/define-action";
import { updatePreferencesSchema } from "@/schemas/user.schema";
import { userService } from "@/services/user.service";

/**
 * Lưu tuỳ chọn hiển thị vào TÀI KHOẢN (cookie đã do client ghi). Chỉ gọi khi
 * đã đăng nhập — để máy khác, app mobile và email cùng theo.
 *
 * Giá trị đến từ client nên phải parse lại: Server Action là endpoint công
 * khai. Giá trị lạ thì bỏ qua im lặng — cookie vẫn đúng, chỉ không đồng bộ.
 */
export const savePreferencesAction = defineAuthedAction(async ({ actorId }, input: unknown) => {
  const parsed = updatePreferencesSchema.safeParse(input);
  if (!parsed.success) return {};

  await userService.updatePreferences(actorId, parsed.data);
  return {};
});
