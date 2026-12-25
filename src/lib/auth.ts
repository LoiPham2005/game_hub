import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { userService } from "@/services/user.service";
import type { Permission } from "./permissions";
import { permissionService } from "@/services/permission.service";
import { securityStampService } from "@/services/security-stamp.service";
import { syncPreferencesOnSignIn } from "@/lib/preferences.server";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  REAUTH_PARAM,
  sessionCookieOptions,
  signSession,
  verifySession,
  type SessionPayload,
} from "./session";

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/**
 * Đọc session từ cookie: verify chữ ký, rồi đối chiếu mốc thu hồi phiên
 * (`securityStampService`, đọc qua cache). Cookie là JWT sống nhiều ngày —
 * thiếu bước thứ hai thì đổi mật khẩu hay khoá tài khoản đều không đá được
 * trình duyệt đang cầm cookie cũ.
 *
 * `cache()` đảm bảo nhiều component trong cùng một request chỉ kiểm một lần.
 */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  const session = await verifySession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session) return null;

  return (await securityStampService.isTokenStillValid(session.sub, session.iat)) ? session : null;
});

/**
 * Lấy user từ database theo session.
 *
 * Vì sao không dùng thẳng dữ liệu trong token: token sống nhiều ngày. Trong
 * khoảng đó user có thể bị xoá hoặc bị hạ quyền, mà token cũ vẫn hợp lệ về chữ
 * ký. Mọi quyết định phân quyền phải dựa trên dữ liệu đọc từ database.
 */
export const getCurrentUser = cache(async () => {
  const session = await getSession();
  if (!session) return null;

  // Đi qua `userService` thay vì tự viết `select`: cột `password` và
  // `twoFactorSecret` không bao giờ được đọc lên ở đây, và luật đó chỉ tồn tại
  // ở đúng một chỗ (`USER_SELECT`).
  return userService.findById(session.sub);
});

/** Dùng trong page/layout. Chưa đăng nhập thì đá về /login. */
export async function requireUser(returnTo?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    const params = new URLSearchParams();
    if (returnTo) params.set("next", returnTo);
    // Cookie còn đúng chữ ký nhưng phiên đã bị thu hồi (hoặc tài khoản đã xoá):
    // proxy chỉ verify chữ ký nên vẫn coi là "đã đăng nhập" và đá /login về
    // /users — vòng lặp chuyển hướng vô tận. `reauth` báo proxy để trang đăng
    // nhập hiện ra; đăng nhập lại sẽ ghi đè cookie chết.
    if ((await cookies()).has(SESSION_COOKIE_NAME)) params.set(REAUTH_PARAM, "1");
    const query = params.toString();
    redirect(query ? `/login?${query}` : "/login");
  }
  return user;
}

/**
 * Dùng trong page/layout cần một quyền hạn cụ thể.
 *
 * Kiểm theo QUYỀN, không theo tên vai trò: thêm vai trò mới (MANAGER, STAFF…)
 * chỉ phải sửa bảng phân quyền, không phải đi lùng chỗ so sánh `role === "ADMIN"`.
 *
 * Người đã đăng nhập nhưng không đủ quyền nhận 404 chứ không phải 403: 403 xác
 * nhận cho họ biết tài nguyên đó có tồn tại.
 */
export async function requirePermission(
  permission: Permission,
  returnTo?: string,
): Promise<CurrentUser> {
  const user = await requireUser(returnTo);
  if (!(await permissionService.can(user.id, permission))) notFound();
  return user;
}

export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await signSession(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    ...sessionCookieOptions,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  // Mọi đường đăng nhập web (mật khẩu, 2FA, OAuth) đều đi qua đây —
  // chỗ duy nhất để đồng bộ tuỳ chọn hiển thị giữa tài khoản và trình duyệt.
  await syncPreferencesOnSignIn(payload.sub);
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions, maxAge: 0 });
}
