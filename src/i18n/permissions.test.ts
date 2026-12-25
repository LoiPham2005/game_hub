import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { PERMISSIONS, PERMISSION_METADATA } from "@/lib/permissions";

/**
 * Nhãn/mô tả quyền hiển thị trên giao diện lấy từ namespace `permissions`, còn
 * danh mục quyền nằm trong code (`src/lib/permissions.ts`). Thêm quyền mới mà
 * quên dịch thì giao diện hiện ra khoá thô — test này đỏ trước khi điều đó xảy ra.
 */

type Entry = { label?: string; description?: string };

describe("permissions messages", () => {
  for (const locale of Object.keys(messages) as (keyof typeof messages)[]) {
    it(`${locale}: every permission has a label and description`, () => {
      const entries = messages[locale].permissions.global as Record<string, Entry>;
      const missing = PERMISSIONS.filter(
        (key) => !entries[key]?.label?.trim() || !entries[key]?.description?.trim(),
      );
      expect(missing).toEqual([]);
    });

    it(`${locale}: has no entries for unknown permissions`, () => {
      const known = new Set<string>(PERMISSIONS);
      const unknown = Object.keys(messages[locale].permissions.global).filter(
        (key) => !known.has(key),
      );
      expect(unknown).toEqual([]);
    });
  }

  // Bản gốc tiếng Việt phải khớp metadata — metadata còn dùng seed mô tả xuống database.
  it("vi matches the metadata in src/lib/permissions.ts", () => {
    const entries = messages.vi.permissions.global as Record<string, Entry>;
    for (const key of PERMISSIONS) {
      const meta = PERMISSION_METADATA[key];
      expect(entries[key], key).toEqual({ label: meta.name, description: meta.description });
    }
  });

  it("vi has a group label for every metadata category", () => {
    const categories = new Set(Object.values(PERMISSION_METADATA).map((meta) => meta.category));
    expect(new Set(Object.values(messages.vi.permissions.groups))).toEqual(categories);
  });
});
