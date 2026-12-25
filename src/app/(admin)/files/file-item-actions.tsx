"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteFileAction, renameFileAction } from "./actions";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";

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
  const dialog = useDialog();
  const t = useTranslations("admin");

  const handleRename = async () => {
    const answer = await dialog.prompt({
      message: t("files.itemActions.renamePrompt"),
      defaultValue: name,
      confirmLabel: t("files.itemActions.rename"),
    });
    const next = answer?.trim();
    if (!next || next === name) return;
    startTransition(async () => {
      const res = await renameFileAction(id, next);
      if (res.error) void dialog.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  const handleDelete = async () => {
    const message = t("files.itemActions.deleteConfirm", { name });
    const confirmLabel = t("shared.delete");
    if (!(await dialog.confirm({ message, confirmLabel, destructive: true }))) return;
    startTransition(async () => {
      const res = await deleteFileAction(id);
      if (res.error) void dialog.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  return (
    <div style={{ display: "flex", gap: 8 }}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={() => void handleRename()}
      >
        {t("files.itemActions.rename")}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={isPending || attached}
        title={attached ? t("files.itemActions.attachedTitle") : undefined}
        onClick={() => void handleDelete()}
      >
        {isPending ? t("shared.processing") : t("shared.delete")}
      </Button>
    </div>
  );
}
