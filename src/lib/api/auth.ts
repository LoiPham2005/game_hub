import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, verifySession, type SessionPayload } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import type { Permission } from "@/lib/permissions";
import { permissionService } from "@/services/permission.service";
import { securityStampService } from "@/services/security-stamp.service";
import { apiErrors } from "./response";

/**
 * Xác thực cho route handler.
 *
 * Khác với `@/lib/auth` (chỉ đọc cookie, dành cho web), file này ưu tiên header
 * `Authorization: Bearer` vì client mobile không dùng cookie. Vẫn fallback về
 * cookie để cùng một endpoint phục vụ được cả web lẫn app mà không cần tách
 * đôi route.
 *
 * NHẮC LẠI: Proxy cố tình không chạy trên /api (xem `src/proxy.ts`), nên đây
 * là lớp kiểm quyền DUY NHẤT cho REST API. Mọi route handler phải gọi
 * `requireApiUser` hoặc `requireApiPermission`.
 */

function bearerToken(request: Request): string | undefined {
  const header = request.headers.get("authorization");
  if (!header) return undefined;

  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return undefined;

  return token;
}

/**
 * Chữ ký đúng CHƯA đủ: token cấp trước mốc thu hồi phiên (đổi mật khẩu, bị
 * khoá, đăng xuất mọi thiết bị…) bị từ chối ngay, không đợi hết hạn.
 */
export async function getApiSession(request: Request): Promise<SessionPayload | null> {
  const session =
    (await verifySession(bearerToken(request))) ??
    (await verifySession((await cookies()).get(SESSION_COOKIE_NAME)?.value));
  if (!session) return null;

  return (await securityStampService.isTokenStillValid(session.sub, session.iat)) ? session : null;
}

/** Ném ApiError 401 nếu chưa đăng nhập. */
export async function requireApiUser(request: Request): Promise<SessionPayload> {
  const session = await getApiSession(request);
  if (!session) throw apiErrors.unauthenticated();
  return session;
}

/**
 * Ném ApiError 401 nếu chưa đăng nhập, 403 nếu thiếu quyền.
 *
 * Quyền LUÔN được tra lại từ database (có cache), KHÔNG đọc từ token. Ký quyền
 * vào token nghĩa là sửa phân quyền không có tác dụng cho tới khi token hết hạn
 * — người vừa bị tước quyền vẫn thao tác thêm được, đúng lúc cần chặn ngay.
 *
 * Cái giá là một lần đọc cache mỗi request có yêu cầu quyền; `permissionService`
 * dùng Redis khi có `REDIS_URL`, RAM khi không.
 */
export async function requireApiPermission(
  request: Request,
  permission: Permission,
): Promise<SessionPayload> {
  const session = await requireApiUser(request);
  if (!(await permissionService.can(session.sub, permission))) throw apiErrors.forbidden();
  return session;
}

/** IP của client, đọc qua các header proxy thường gặp. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Giới hạn tần suất theo IP; ném ApiError 429 khi vượt ngưỡng.
 * Dùng cho các endpoint không cần đăng nhập (login, register, refresh).
 */
export async function enforceRateLimit(
  request: Request,
  scope: string,
  options: { limit: number; windowSeconds: number },
): Promise<string> {
  const key = `${scope}:${clientIp(request)}`;
  const result = await rateLimit(key, options);

  if (!result.success) throw apiErrors.rateLimited(result.retryAfterSeconds);

  return key;
}
