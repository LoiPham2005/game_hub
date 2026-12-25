"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteRoleAction } from "./actions";
import { Button } from "@/components/ui/button";

export function RoleDeleteButton({ roleKey, userCount }: { roleKey: string; userCount: number }) {
  const [isPending, startTransition] = useTransition();
  const t = useTranslations("admin");

  const handleDelete = () => {
    if (typeof window === "undefined") return;

    // Chặn sớm ở đây chỉ để nói được câu dễ hiểu; luật thật nằm trong service
    // và vẫn chạy dù ai đó gọi thẳng action.
    if (userCount > 0) {
      window.alert(t("roles.deleteButton.inUse", { roleKey, userCount }));
      return;
    }

    if (!window.confirm(t("roles.deleteButton.confirm", { roleKey }))) return;

    startTransition(async () => {
      const res = await deleteRoleAction(roleKey);
      if (res.error) window.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  return (
    <Button
      type="button"
      onClick={handleDelete}
      disabled={isPending}
      variant="destructive"
      size="sm"
    >
      {isPending ? t("shared.deleting") : t("shared.delete")}
    </Button>
  );
}
