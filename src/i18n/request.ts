import { getRequestConfig } from "next-intl/server";
import { getPreferences } from "@/lib/preferences.server";
import { messages } from "@/i18n/messages";

/**
 * next-intl ở chế độ KHÔNG định tuyến theo ngôn ngữ: URL giữ nguyên (`/login`,
 * không phải `/en/login`), ngôn ngữ lấy từ cookie `app_locale` rồi tới
 * `Accept-Language`. Đây là app sau đăng nhập, không cần mỗi ngôn ngữ một URL
 * cho SEO (`robots: noindex`) — đổi lại không phải dời toàn bộ `app/` vào
 * `app/[locale]/`.
 *
 * Plugin trong `next.config.mjs` trỏ tới file này.
 */
export default getRequestConfig(async () => {
  const { locale } = await getPreferences();
  return { locale, messages: messages[locale], timeZone: "Asia/Ho_Chi_Minh" };
});
