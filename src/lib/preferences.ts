/**
 * Tuỳ chọn hiển thị của người dùng: chế độ sáng/tối, màu chủ đạo, ngôn ngữ.
 *
 * Cùng mô hình với flutter_base2 (`ThemeNotifier`, `LocaleNotifier`): ba giá
 * trị độc lập, cùng tên giá trị, tên cookie trùng tên khoá SharedPreferences.
 *
 * Hai tầng lưu:
 *   - COOKIE: thứ server đọc để render (không nháy màu), và là nơi lưu DUY NHẤT
 *     khi chưa đăng nhập.
 *   - TÀI KHOẢN (`User.locale/themeMode/accent`): nguồn gốc khi đã đăng nhập —
 *     đổi ở máy này thì máy khác và app mobile theo. Đăng nhập là lúc hai tầng
 *     hội tụ (`syncPreferencesOnSignIn`). "Theo hệ thống" được đồng bộ nguyên
 *     là `system`, nên mỗi máy vẫn tự theo hệ điều hành của nó.
 *
 * File này không import gì phía server: dùng chung cho layout (đọc cookie) lẫn
 * màn Cài đặt (ghi cookie).
 *
 * ---
 * VÌ SAO LÀ COOKIE, KHÔNG PHẢI localStorage
 *
 * Server phải biết giao diện TRƯỚC khi gửi HTML để gắn `data-theme` lên
 * `<html>`. Đọc localStorage thì chỉ làm được sau khi trang đã vẽ — người dùng
 * chọn nền sáng sẽ thấy nháy nền tối một nhịp mỗi lần tải trang. Một script
 * inline chạy sớm cũng chữa được, nhưng phải gắn nonce CSP và chạy trước cả
 * hydrate; cookie thì không cần gì thêm.
 */

export const THEME_MODES = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

/**
 * Màu chủ đạo. Mã màu nằm DUY NHẤT trong `globals.css` (khối `[data-accent=…]`)
 * — ở đây chỉ có tên. Thêm màu: thêm tên vào đây, thêm khối CSS, thêm tên hiển
 * thị ở `settings.accents` trong file dịch.
 */
export const ACCENTS = ["indigo", "sakura", "emerald", "ocean", "sunset"] as const;
export type Accent = (typeof ACCENTS)[number];

export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export type Preferences = { themeMode: ThemeMode; accent: Accent; locale: Locale };

export const DEFAULT_THEME_MODE: ThemeMode = "system";
export const DEFAULT_ACCENT: Accent = "indigo";
export const DEFAULT_LOCALE: Locale = "vi";

export const PREFERENCE_COOKIES = {
  themeMode: "theme_mode",
  accent: "theme_accent",
  locale: "app_locale",
} as const;

/** Một năm — tuỳ chọn giao diện không có lý do gì để hết hạn sớm. */
export const PREFERENCE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function oneOf<T extends string>(values: readonly T[], value: unknown): T | undefined {
  return values.find((candidate) => candidate === value);
}

export const parseThemeMode = (value: unknown): ThemeMode =>
  oneOf(THEME_MODES, value) ?? DEFAULT_THEME_MODE;

export const parseAccent = (value: unknown): Accent => oneOf(ACCENTS, value) ?? DEFAULT_ACCENT;

export const parseLocale = (value: unknown): Locale | undefined => oneOf(LOCALES, value);

/** Như trên nhưng giữ "chưa chọn" là `null` thay vì thay bằng mặc định — cho giá trị lưu ở tài khoản. */
export const parseThemeModeOrNull = (value: unknown): ThemeMode | null =>
  oneOf(THEME_MODES, value) ?? null;

export const parseAccentOrNull = (value: unknown): Accent | null => oneOf(ACCENTS, value) ?? null;

/**
 * Chọn ngôn ngữ từ header `Accept-Language` khi chưa có cookie.
 *
 * Chỉ so phần ngôn ngữ chính (`en-US` → `en`) theo thứ tự trọng số `q` — đủ
 * cho hai ngôn ngữ, không đáng kéo thêm `negotiator`.
 */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.find((param) => param.trim().startsWith("q="));
      return { tag: tag.toLowerCase(), q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter((entry) => entry.tag && !Number.isNaN(entry.q))
    .sort((a, b) => b.q - a.q);

  for (const { tag } of ranked) {
    const locale = parseLocale(tag.split("-")[0]);
    if (locale) return locale;
  }
  return DEFAULT_LOCALE;
}

/**
 * Ngôn ngữ của một request thô (route handler): cookie `app_locale` → `Accept-Language` → `vi`.
 *
 * Cùng thứ tự với `getPreferences()` nhưng đọc thẳng header, không qua
 * `next/headers` — chạy được cả trong unit test gọi thẳng route handler.
 * App mobile không có cookie: gửi `Accept-Language` theo ngôn ngữ đang chọn.
 */
export function localeFromRequest(request: Request): Locale {
  const cookieLocale = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${PREFERENCE_COOKIES.locale}=`))
    ?.slice(PREFERENCE_COOKIES.locale.length + 1);
  return parseLocale(cookieLocale) ?? negotiateLocale(request.headers.get("accept-language"));
}

/** Ghi cookie tuỳ chọn từ trình duyệt. Không HttpOnly: chỉ là lựa chọn giao diện. */
export function writePreferenceCookie(
  name: (typeof PREFERENCE_COOKIES)[keyof typeof PREFERENCE_COOKIES],
  value: string,
): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${value}; Path=/; Max-Age=${PREFERENCE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}
