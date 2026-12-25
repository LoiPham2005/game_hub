"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteFileAction, renameFileAction } from "./actions";
import { Button } from "@/components/ui/button";

export function FileItemActions({
  id,
  name,
  attached,
}: {
  id: string;
  name: string;
  attached: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const t = useTranslations("admin");

  const handleRename = () => {
    const next = window.prompt(t("files.itemActions.renamePrompt"), name)?.trim();
    if (!next || next === name) return;
    startTransition(async () => {
      const res = await renameFileAction(id, next);
      if (res.error) window.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  const handleDelete = () => {
    if (!window.confirm(t("files.itemActions.deleteConfirm", { name }))) return;
    startTransition(async () => {
      const res = await deleteFileAction(id);
      if (res.error) window.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  return (
    <div style={{ display: "flex", gap: 8 }}>
      <Button type="button" variant="outline" size="sm" disabled={isPending} onClick={handleRename}>
        {t("files.itemActions.rename")}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={isPending || attached}
        title={attached ? t("files.itemActions.attachedTitle") : undefined}
        onClick={handleDelete}
      >
        {isPending ? t("shared.processing") : t("shared.delete")}
      </Button>
    </div>
  );
}
