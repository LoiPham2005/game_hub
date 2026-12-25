import { createTranslator } from "use-intl/core";
import { messages } from "@/i18n/messages";
import { LOCALES, type Locale } from "@/lib/preferences";

/**
 * Dịch NGOÀI React — dùng được ở service, email, script.
 *
 * Trang và component dùng `getTranslations`/`useTranslations` của next-intl
 * (lấy ngôn ngữ từ request). Còn lỗi nghiệp vụ được tạo ra ở tầng service — nơi
 * không biết, và không nên biết, request nào đang chạy — nên nó mang theo một
 * `LocalizedMessage` (khoá + tham số) thay vì một câu đã dịch sẵn; tầng trên
 * (route handler, Server Action, nơi gửi email) mới chọn ngôn ngữ rồi gọi
 * `formatMessage`.
 *
 * Import thẳng `use-intl/core` (lõi không React của next-intl) để script chạy
 * ngoài Next không kéo theo React.
 */
function buildTranslator(locale: Locale) {
  return createTranslator({ locale, messages: messages[locale], timeZone: "Asia/Ho_Chi_Minh" });
}

type Translator = ReturnType<typeof buildTranslator>;

const translators = Object.fromEntries(
  LOCALES.map((locale) => [locale, buildTranslator(locale)]),
) as Record<Locale, Translator>;

export function getTranslator(locale: Locale): Translator {
  return translators[locale];
}

/** Đường dẫn đầy đủ tới một câu dịch, vd. `"errors.invalidCredentials"`. Gõ sai là lỗi biên dịch. */
export type MessageKey = Parameters<Translator>[0];
export type MessageValues = Record<string, string | number | Date>;
export type LocalizedMessage = { key: MessageKey; values?: MessageValues };

export function msg(key: MessageKey, values?: MessageValues): LocalizedMessage {
  return values ? { key, values } : { key };
}

export function formatMessage(locale: Locale, message: LocalizedMessage): string {
  // Kiểu của `t` ràng buộc tham số theo TỪNG khoá; ở đây khoá là một union nên
  // phải nới ra — tham số sai tên vẫn không vỡ, ICU chỉ để nguyên `{tên}`.
  const t = getTranslator(locale) as unknown as (key: string, values?: MessageValues) => string;
  return t(message.key, message.values);
}

/** `true` khi `key` (đường dẫn đầy đủ) có trong bản dịch — dùng cho chuỗi đến từ bên ngoài. */
export function hasMessage(locale: Locale, key: string): boolean {
  return (getTranslator(locale).has as (key: string) => boolean)(key);
}
