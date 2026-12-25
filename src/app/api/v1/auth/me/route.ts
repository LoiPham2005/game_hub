import { requireApiUser } from "@/lib/api/auth";
import { apiErrors, apiOk, handleApiError, parseJsonBody } from "@/lib/api/response";
import { msg } from "@/i18n/translate";
import { updatePreferencesSchema } from "@/schemas/user.schema";
import { userService } from "@/services/user.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await requireApiUser(request);

    // Đọc lại từ database chứ không trả thẳng nội dung token: quyền có thể đã
    // đổi, hoặc tài khoản đã bị xoá, kể từ lúc token được cấp.
    const user = await userService.findById(session.sub);
    if (!user) throw apiErrors.unauthenticated(msg("errors.api.accountGone"));

    return apiOk({ user });
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/auth/me", request });
  }
}

/**
 * Tuỳ chọn hiển thị của chính mình: ngôn ngữ, giao diện, màu chủ đạo — chỉ gửi
 * trường muốn đổi. App mobile gọi mỗi khi người dùng đổi trong Cài đặt (và đọc
 * lại từ `GET /auth/me` sau khi đăng nhập); web gọi qua Server Action ở `/settings`.
 * Chỉ cần đăng nhập: ai cũng được chọn cho tài khoản của mình.
 */
export async function PATCH(request: Request) {
  try {
    const session = await requireApiUser(request);
    const input = await parseJsonBody(request, updatePreferencesSchema);

    return apiOk({ user: await userService.updatePreferences(session.sub, input) });
  } catch (error) {
    return handleApiError(error, { route: "PATCH /api/v1/auth/me", request });
  }
}
