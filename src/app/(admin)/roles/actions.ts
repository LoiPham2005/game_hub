"use server";
import {
  RoleInUseError,
  RoleKeyAlreadyExistsError,
  RoleNotFoundError,
  SystemRoleImmutableError,
  UnknownPermissionError,
} from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { domainErrorState, validationErrorState } from "@/i18n/action-errors";
import { defineAction } from "@/lib/define-action";
import { logger } from "@/lib/logger";
import { auditService } from "@/services/audit.service";
import { createRoleSchema, updateRoleSchema } from "@/schemas/role.schema";
import { roleService } from "@/services/role.service";

/**
 * Mỗi Server Action là một HTTP endpoint công khai — trang gọi nó nằm sau lớp
 * nào không quan trọng, ai cũng POST thẳng tới action id được.
 *
 * Mọi action ở đây bọc bằng `defineAction`, nên quyền là THAM SỐ BẮT BUỘC:
 * không khai báo là không biên dịch được, gõ sai tên quyền cũng bị TypeScript
 * bắt. Trước đây luật này được giữ bằng cách nhớ viết hai dòng kiểm tra ở đầu
 * mỗi hàm — quên thì không có gì báo. Xem `src/lib/define-action.ts`.
 *
 * Kiểm theo QUYỀN chứ không so `role === "ADMIN"`: đây chính là màn hình để
 * tạo ra những vai trò không phải ADMIN mà vẫn được giao việc, nên nó không
 * được phép tự giả định rằng chỉ ADMIN mới dùng tới.
 */

export type RoleFormState = {
  error?: string;
  success?: string;
  fieldErrors?: Partial<Record<"key" | "name" | "description" | "permissions", string[]>>;
};

/**
 * Lưu lại bộ quyền của một vai trò.
 *
 * FormData gửi lên chỉ chứa những ô ĐƯỢC TICK — trình duyệt bỏ qua checkbox
 * không tick. Đó đúng là thứ ta cần vì `roleService.update` mang ngữ nghĩa
 * "thay thế toàn bộ": ô bỏ tick vắng mặt trong form nên cũng bị gỡ khỏi vai
 * trò. Nếu service mang ngữ nghĩa "chỉ thêm" thì màn hình này không bao giờ gỡ
 * được quyền nào.
 */
export const updateRolePermissionsAction = defineAction(
  "role:update",
  async (ctx, _prevState: RoleFormState, formData: FormData): Promise<RoleFormState> => {
    const t = await getTranslations("admin.roles.results");
    const key = formData.get("key");
    if (typeof key !== "string" || !key) return { error: t("missingKey") };

    const parsed = updateRoleSchema.safeParse({
      permissions: formData.getAll("permissions"),
    });

    if (!parsed.success) {
      return await validationErrorState(parsed.error);
    }

    try {
      await roleService.update(key, parsed.data, { actorId: ctx.actorId });
    } catch (error) {
      if (error instanceof RoleNotFoundError || error instanceof UnknownPermissionError) {
        return { error: (await domainErrorState(error)).error };
      }
      logger.error("Cập nhật phân quyền thất bại", error, { roleKey: key });
      return { error: t("saveFailed") };
    }

    logger.info("Phân quyền được cập nhật", { roleKey: key });

    // Đây là thao tác NGUY HIỂM NHẤT của cả hệ thống: ai sửa được bảng phân
    // quyền thì tự cấp cho mình mọi quyền còn lại. Ghi lại cả danh sách quyền
    // mới để sau này còn dựng lại được ai đã cấp gì cho ai, lúc nào.
    await auditService.record({
      action: "role.permissions_updated",
      entity: "role",
      entityId: key,
      actorId: ctx.actorId,
      actorEmail: ctx.session.email,
      metadata: { permissions: parsed.data.permissions ?? [] },
    });

    revalidatePath("/roles");

    return { success: t("saved", { key }) };
  },
);

export const createRoleAction = defineAction(
  "role:create",
  async (ctx, _prevState: RoleFormState, formData: FormData): Promise<RoleFormState> => {
    const t = await getTranslations("admin.roles.results");
    const parsed = createRoleSchema.safeParse({
      key: formData.get("key"),
      name: formData.get("name"),
      description: formData.get("description") || undefined,
      // Vai trò mới cố ý bắt đầu với BỘ QUYỀN RỖNG, không kế thừa gì cả. Vai
      // trò vừa tạo mà đã có sẵn quyền là cách nhanh nhất để cấp nhầm.
      permissions: [],
    });

    if (!parsed.success) {
      return await validationErrorState(parsed.error);
    }

    try {
      await roleService.create(parsed.data, { actorId: ctx.actorId });
    } catch (error) {
      if (error instanceof RoleKeyAlreadyExistsError) {
        return { fieldErrors: { key: [(await domainErrorState(error)).error] } };
      }
      logger.error("Tạo vai trò thất bại", error, { roleKey: parsed.data.key });
      return { error: t("createFailed") };
    }

    logger.info("Vai trò được tạo", { roleKey: parsed.data.key });

    await auditService.record({
      action: "role.created",
      entity: "role",
      entityId: parsed.data.key,
      actorId: ctx.actorId,
      actorEmail: ctx.session.email,
      metadata: { name: parsed.data.name },
    });

    revalidatePath("/roles");

    return { success: t("created", { key: parsed.data.key }) };
  },
);

export const deleteRoleAction = defineAction(
  "role:delete",
  async (ctx, key: string): Promise<{ error?: string }> => {
    try {
      // Luật "không xoá vai trò hệ thống" và "không xoá vai trò còn người
      // dùng" nằm trong service — chép lại ở đây thì sớm muộn hai bên cũng
      // lệch nhau.
      await roleService.remove(key, { actorId: ctx.actorId });
    } catch (error) {
      if (
        error instanceof RoleNotFoundError ||
        error instanceof SystemRoleImmutableError ||
        error instanceof RoleInUseError
      ) {
        return { error: (await domainErrorState(error)).error };
      }
      logger.error("Xoá vai trò thất bại", error, { roleKey: key });
      const t = await getTranslations("admin.roles.results");
      return { error: t("deleteFailed") };
    }

    logger.info("Vai trò bị xoá", { roleKey: key });

    await auditService.record({
      action: "role.deleted",
      entity: "role",
      entityId: key,
      actorId: ctx.actorId,
      actorEmail: ctx.session.email,
    });

    revalidatePath("/roles");

    return {};
  },
);
