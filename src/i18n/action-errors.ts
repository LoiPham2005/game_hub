import "server-only";
import type { z } from "zod";
import { getLocale } from "next-intl/server";
import type { DomainError } from "@/lib/errors";
import { localizeZodError } from "@/i18n/validation";
import { DEFAULT_LOCALE, type Locale } from "@/lib/preferences";

/**
 * Trạng thái lỗi cho Server Action, đã dịch theo ngôn ngữ người đang xem.
 *
 * Thay cho `{ error: error.message }`: `message` của DomainError luôn là tiếng
 * Việt (để log), không phải câu cho người dùng.
 */
export async function domainErrorState(
  error: DomainError,
): Promise<{ error: string; fieldErrors?: Record<string, string[]> }> {
  const { message, fields } = error.localize(await getActionLocale());
  return { error: message, ...(fields ? { fieldErrors: fields } : {}) };
}

export async function validationErrorState(
  error: z.ZodError,
): Promise<{ fieldErrors: Record<string, string[]> }> {
  return { fieldErrors: localizeZodError(error, await getActionLocale()) };
}

/**
 * Ngôn ngữ của request hiện tại. Ngoài phạm vi request (unit test gọi thẳng
 * action, script) next-intl không có cấu hình để đọc — rơi về mặc định thay vì
 * làm hỏng chính đường báo lỗi.
 */
export async function getActionLocale(): Promise<Locale> {
  try {
    return await getLocale();
  } catch {
    return DEFAULT_LOCALE;
  }
}
