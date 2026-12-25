import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasMessage } from "@/i18n/translate";
import { localizeZodError } from "@/i18n/validation";
import { changePasswordSchema } from "@/schemas/auth.schema";
import { createUserSchema, passwordSchema } from "@/schemas/user.schema";

/**
 * Mọi khoá thông báo viết trong schema — quét thẳng mã nguồn: vị trí đối số
 * thông báo của Zod (`.min(8, "x")`, `.email("x")`, `message: "x"`, `error: "x"`).
 * Chỉ lấy chuỗi dạng camelCase, nên giá trị enum/chuỗi so sánh không lọt vào.
 */
function schemaMessageKeys(): string[] {
  const dir = __dirname;
  const keys = new Set<string>();
  const patterns = [
    /,\s*"([a-z][A-Za-z0-9]*)",?\s*\)/g,
    /\.(?:email|url|cuid|uuid|regex|nonempty)\(\s*"([a-z][A-Za-z0-9]*)"\s*\)/g,
    /\b(?:message|error):\s*"([a-z][A-Za-z0-9]*)"/g,
  ];
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".schema.ts")) continue;
    const source = readFileSync(path.join(dir, file), "utf8");
    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) keys.add(match[1]!);
    }
  }
  return [...keys].sort();
}

describe("schema validation messages", () => {
  // Khoá thiếu không làm gì đỏ cả: `localizeZodError` âm thầm rơi về câu chung
  // `validation.generic.*`. Test này là chốt duy nhất bắt lỗi gõ sai khoá.
  it("every key used in src/schemas exists in validation.json for every locale", () => {
    const keys = schemaMessageKeys();
    expect(keys.length).toBeGreaterThan(20);
    for (const locale of ["vi", "en"] as const) {
      const missing = keys.filter((key) => !hasMessage(locale, `validation.${key}`));
      expect(missing, locale).toEqual([]);
    }
  });

  it("issue.message carries the key, not a sentence", () => {
    const result = passwordSchema.safeParse("short");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("passwordTooShort");
  });

  it("localizes the same error to Vietnamese and English with the minimum parameter", () => {
    const result = changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "short" });
    expect(result.success).toBe(false);
    expect(localizeZodError(result.error!, "vi").newPassword).toEqual([
      "Mật khẩu tối thiểu 8 ký tự",
    ]);
    expect(localizeZodError(result.error!, "en").newPassword).toEqual([
      "Password must be at least 8 characters",
    ]);
  });

  it("localizes refine messages without parameters", () => {
    const result = createUserSchema.safeParse({ password: "long-enough-password" });
    expect(result.success).toBe(false);
    expect(localizeZodError(result.error!, "vi").email).toEqual([
      "Phải có ít nhất một trong: email, số điện thoại, tên đăng nhập",
    ]);
    expect(localizeZodError(result.error!, "en").email).toEqual([
      "At least one of email, phone number or username is required",
    ]);
  });
});
