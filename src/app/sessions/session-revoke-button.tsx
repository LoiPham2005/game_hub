"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";
import { revokeSessionAction } from "./actions";

export function SessionRevokeButton({ sessionId, label }: { sessionId: string; label: string }) {
  const t = useTranslations("account.sessions");
  const [isPending, startTransition] = useTransition();
  const dialog = useDialog();

  const handleRevoke = async () => {
    // Hỏi lại vì thao tác này KHÔNG hoàn tác được: thiết bị kia bị đăng xuất
    // ngay lập tức và phải nhập lại mật khẩu.
    const message = t("confirmRevoke", { label });
    if (!(await dialog.confirm({ message, confirmLabel: t("revoke"), destructive: true }))) return;

    startTransition(async () => {
      const res = await revokeSessionAction(sessionId);
      if (res.error) void dialog.alert(t("errorAlert", { message: res.error }));
    });
  };

  return (
    <Button
      type="button"
      onClick={() => void handleRevoke()}
      disabled={isPending}
      variant="outline"
      size="sm"
    >
      {isPending ? t("processing") : t("revoke")}
    </Button>
  );
}
