"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteRoleAction } from "./actions";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";

export function RoleDeleteButton({ roleKey, userCount }: { roleKey: string; userCount: number }) {
  const [isPending, startTransition] = useTransition();
  const dialog = useDialog();
  const t = useTranslations("admin");

  const handleDelete = async () => {
    // Chặn sớm ở đây chỉ để nói được câu dễ hiểu; luật thật nằm trong service
    // và vẫn chạy dù ai đó gọi thẳng action.
    if (userCount > 0) {
      await dialog.alert(t("roles.deleteButton.inUse", { roleKey, userCount }));
      return;
    }

    const message = t("roles.deleteButton.confirm", { roleKey });
    const confirmLabel = t("shared.delete");
    if (!(await dialog.confirm({ message, confirmLabel, destructive: true }))) return;

    startTransition(async () => {
      const res = await deleteRoleAction(roleKey);
      if (res.error) void dialog.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  return (
    <Button
      type="button"
      onClick={() => void handleDelete()}
      disabled={isPending}
      variant="destructive"
      size="sm"
    >
      {isPending ? t("shared.deleting") : t("shared.delete")}
    </Button>
  );
}
