import { z } from "zod";
import {
  formatMessage,
  hasMessage,
  msg,
  type MessageKey,
  type MessageValues,
} from "@/i18n/translate";
import type { Locale } from "@/lib/preferences";

/**
 * Dịch lỗi Zod thành `fieldErrors` theo ngôn ngữ người xem.
 *
 * Schema KHÔNG viết câu thông báo, chỉ viết khoá trong namespace `validation`:
 *
 *   password: z.string().min(8, "passwordTooShort")
 *
 * → issue.message = "passwordTooShort" → tra `validation.passwordTooShort`,
 * truyền kèm `minimum`/`maximum`… của issue làm tham số ICU (`"Tối thiểu
 * {minimum} ký tự"`). Schema dùng chung cho web lẫn REST API, nên chọn ngôn
 * ngữ phải để tới lúc có request — không thể dịch sẵn trong schema.
 *
 * Issue không mang khoá (thông báo mặc định tiếng Anh của Zod) rơi về câu
 * chung theo loại lỗi: `validation.generic.<issue.code>`.
 */
export function localizeZodError(error: z.ZodError, locale: Locale): Record<string, string[]> {
  return z.flattenError(error, (issue) => localizeIssue(issue, locale)).fieldErrors;
}

/** Câu đầu tiên — cho chỗ chỉ hiện một dòng lỗi. */
export function firstZodMessage(error: z.ZodError, locale: Locale): string {
  const [issue] = error.issues;
  return issue
    ? localizeIssue(issue, locale)
    : formatMessage(locale, msg("validation.generic.custom"));
}

function localizeIssue(issue: z.core.$ZodIssue, locale: Locale): string {
  const values = issueValues(issue);
  for (const key of [`validation.${issue.message}`, `validation.generic.${issue.code}`]) {
    if (hasMessage(locale, key)) return formatMessage(locale, { key: key as MessageKey, values });
  }
  return formatMessage(locale, msg("validation.generic.custom"));
}

function issueValues(issue: z.core.$ZodIssue): MessageValues {
  const values: MessageValues = {};
  if ("minimum" in issue) values.minimum = Number(issue.minimum);
  if ("maximum" in issue) values.maximum = Number(issue.maximum);
  if ("format" in issue && typeof issue.format === "string") values.format = issue.format;
  return values;
}
