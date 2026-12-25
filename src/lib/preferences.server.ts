import "server-only";
import { cookies, headers } from "next/headers";
import { logger } from "@/lib/logger";
import { userService } from "@/services/user.service";
import type { UpdatePreferencesInput } from "@/schemas/user.schema";
import {
  PREFERENCE_COOKIES,
  PREFERENCE_COOKIE_MAX_AGE,
  negotiateLocale,
  parseAccent,
  parseLocale,
  parseThemeMode,
  type Preferences,
} from "@/lib/preferences";

/**
 * Đọc tuỳ chọn hiển thị từ cookie của request hiện tại.
 *
 * Gọi `cookies()` ở root layout không làm mất trang tĩnh nào: CSP dùng nonce
 * sinh theo từng request (`src/proxy.ts`) đã buộc mọi trang render động rồi.
 */
export async function getPreferences(): Promise<Preferences> {
  const store = await cookies();
  const locale =
    parseLocale(store.get(PREFERENCE_COOKIES.locale)?.value) ??
    negotiateLocale((await headers()).get("accept-language"));

  return {
    themeMode: parseThemeMode(store.get(PREFERENCE_COOKIES.themeMode)?.value),
    accent: parseAccent(store.get(PREFERENCE_COOKIES.accent)?.value),
    locale,
  };
}

/**
 * Đồng bộ tuỳ chọn hiển thị lúc đăng nhập web, từng trường một:
 *
 * - Tài khoản đã có giá trị → ghi đè cookie: đăng nhập máy mới là thấy đúng
 *   ngôn ngữ / giao diện đã chọn ở máy cũ hoặc trong app mobile.
 * - Tài khoản chưa có → lưu giá trị trình duyệt đang dùng, để email gửi đúng
 *   tiếng và các thiết bị khác theo từ giờ.
 *
 * Hỏng thì chỉ ghi log: không ai đáng bị chặn đăng nhập vì một tuỳ chọn hiển thị.
 */
export async function syncPreferencesOnSignIn(userId: string): Promise<void> {
  try {
    const [user, current, store] = await Promise.all([
      userService.findById(userId),
      getPreferences(),
      cookies(),
    ]);
    if (!user) return;

    const saved = { locale: user.locale, themeMode: user.themeMode, accent: user.accent };
    const missing: UpdatePreferencesInput = {};

    for (const field of ["locale", "themeMode", "accent"] as const) {
      const value = saved[field];
      if (value) {
        store.set(PREFERENCE_COOKIES[field], value, {
          path: "/",
          maxAge: PREFERENCE_COOKIE_MAX_AGE,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
        });
      } else {
        Object.assign(missing, { [field]: current[field] });
      }
    }

    if (Object.keys(missing).length > 0) await userService.updatePreferences(userId, missing);
  } catch (error) {
    logger.warn("Không đồng bộ được tuỳ chọn hiển thị khi đăng nhập", {
      userId,
      error: String(error),
    });
  }
}
