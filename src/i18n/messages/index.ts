import type { Locale } from "@/lib/preferences";
import viCommon from "./vi/common.json";
import viSettings from "./vi/settings.json";
import viAuth from "./vi/auth.json";
import viAdmin from "./vi/admin.json";
import viAccount from "./vi/account.json";
import viGames from "./vi/games.json";
import viErrors from "./vi/errors.json";
import viApiErrors from "./vi/apiErrors.json";
import viValidation from "./vi/validation.json";
import viPermissions from "./vi/permissions.json";
import viEmails from "./vi/emails.json";
import viApiMessages from "./vi/apiMessages.json";
import viWheel from "./vi/wheel.json";
import enCommon from "./en/common.json";
import enSettings from "./en/settings.json";
import enAuth from "./en/auth.json";
import enAdmin from "./en/admin.json";
import enAccount from "./en/account.json";
import enGames from "./en/games.json";
import enErrors from "./en/errors.json";
import enApiErrors from "./en/apiErrors.json";
import enValidation from "./en/validation.json";
import enPermissions from "./en/permissions.json";
import enEmails from "./en/emails.json";
import enApiMessages from "./en/apiMessages.json";
import enWheel from "./en/wheel.json";

/**
 * Bản dịch, mỗi namespace một file JSON (`vi/auth.json` ↔ `t = useTranslations("auth")`).
 *
 * Tiếng Việt là bản GỐC: kiểu `Messages` suy ra từ nó, nên gõ sai khoá ở
 * `t("...")` là lỗi biên dịch. `messages.test.ts` bắt bản tiếng Anh thiếu hay
 * thừa khoá so với bản gốc.
 *
 * Thêm namespace: tạo cặp file `vi/<tên>.json` + `en/<tên>.json`, rồi thêm
 * vào hai object dưới đây.
 */
const vi = {
  common: viCommon,
  settings: viSettings,
  auth: viAuth,
  admin: viAdmin,
  account: viAccount,
  games: viGames,
  errors: viErrors,
  apiErrors: viApiErrors,
  validation: viValidation,
  permissions: viPermissions,
  emails: viEmails,
  apiMessages: viApiMessages,
  wheel: viWheel,
};

export type Messages = typeof vi;

const en: Messages = {
  common: enCommon,
  settings: enSettings,
  auth: enAuth,
  admin: enAdmin,
  account: enAccount,
  games: enGames,
  errors: enErrors,
  apiErrors: enApiErrors,
  validation: enValidation,
  permissions: enPermissions,
  emails: enEmails,
  apiMessages: enApiMessages,
  wheel: enWheel,
};

export const messages: Record<Locale, Messages> = { vi, en };
