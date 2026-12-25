import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";

/** Mọi đường dẫn khoá lá, vd. `common.nav.home`. */
function keyPaths(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("messages", () => {
  // TypeScript chỉ bắt bản tiếng Anh THIẾU khoá; khoá THỪA (đổi tên ở bản gốc
  // mà quên xoá bên kia) thì lọt. Test này bắt cả hai chiều.
  it("en has exactly the same keys as vi", () => {
    expect(keyPaths(messages.en).sort()).toEqual(keyPaths(messages.vi).sort());
  });

  it("has no empty translations", () => {
    for (const locale of Object.keys(messages) as (keyof typeof messages)[]) {
      const empty = keyPaths(messages[locale]).filter((path) => {
        const leaf = path
          .split(".")
          .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], messages[locale]);
        return typeof leaf !== "string" || leaf.trim() === "";
      });
      expect(empty, locale).toEqual([]);
    }
  });
});
