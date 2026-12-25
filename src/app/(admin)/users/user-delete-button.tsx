"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteUserAction } from "./actions";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";

export function UserDeleteButton({ id, email }: { id: string; email: string }) {
  const [isPending, startTransition] = useTransition();
  const dialog = useDialog();
  const t = useTranslations("admin");

  const handleDelete = async () => {
    const message = t("users.deleteButton.confirm", { email });
    const confirmLabel = t("shared.delete");
    if (!(await dialog.confirm({ message, confirmLabel, destructive: true }))) return;

    startTransition(async () => {
      const res = await deleteUserAction(id);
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
