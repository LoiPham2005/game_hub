"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteUserAction } from "./actions";
import { Button } from "@/components/ui/button";

export function UserDeleteButton({ id, email }: { id: string; email: string }) {
  const [isPending, startTransition] = useTransition();
  const t = useTranslations("admin");

  const handleDelete = () => {
    if (
      typeof window !== "undefined" &&
      window.confirm(t("users.deleteButton.confirm", { email }))
    ) {
      startTransition(async () => {
        const res = await deleteUserAction(id);
        if (res.error) {
          window.alert(t("shared.errorAlert", { message: res.error }));
        }
      });
    }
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
