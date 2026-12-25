import { messages } from "@/i18n/messages";
import { PERMISSION_METADATA, type Permission, type PermissionMeta } from "@/lib/permissions";
import type { Locale } from "@/lib/preferences";

/**
 * Metadata quyền (`name`/`category`/`description`) theo ngôn ngữ — cho REST API.
 *
 * `PERMISSION_METADATA` trong `src/lib/permissions.ts` giữ nguyên tiếng Việt vì
 * còn dùng để seed mô tả xuống database; bản dịch nằm ở `permissions.json`.
 * Nhóm trong metadata là câu tiếng Việt, nên tra ngược ra khoá nhóm qua bản vi.
 * `permissions.test.ts` bảo đảm quyền nào cũng có bản dịch.
 */
export function localizePermission(key: Permission, locale: Locale): PermissionMeta {
  const meta = PERMISSION_METADATA[key];
  const catalog = messages[locale].permissions;
  const entry = catalog.global as Record<
    string,
    { label: string; description: string } | undefined
  >;
  const groupKey = Object.entries(messages.vi.permissions.groups).find(
    ([, label]) => label === meta.category,
  )?.[0];
  const groups = catalog.groups as Record<string, string>;

  return {
    name: entry[key]?.label ?? meta.name,
    category: (groupKey && groups[groupKey]) ?? meta.category,
    description: entry[key]?.description ?? meta.description,
  };
}
