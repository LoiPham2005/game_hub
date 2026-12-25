import type { Locale } from "@/lib/preferences";
import type { Messages } from "@/i18n/messages";

// Gõ sai khoá dịch hoặc mã ngôn ngữ là lỗi biên dịch, không phải chuỗi rỗng lúc chạy.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
