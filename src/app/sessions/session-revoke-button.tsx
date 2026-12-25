"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { revokeSessionAction } from "./actions";

export function SessionRevokeButton({ sessionId, label }: { sessionId: string; label: string }) {
  const t = useTranslations("account.sessions");
  const [isPending, startTransition] = useTransition();

  const handleRevoke = () => {
    if (typeof window === "undefined") return;

    // Hỏi lại vì thao tác này KHÔNG hoàn tác được: thiết bị kia bị đăng xuất
    // ngay lập tức và phải nhập lại mật khẩu.
    if (!window.confirm(t("confirmRevoke", { label }))) return;

    startTransition(async () => {
      const res = await revokeSessionAction(sessionId);
      if (res.error) window.alert(t("errorAlert", { message: res.error }));
    });
  };

  return (
    <Button type="button" onClick={handleRevoke} disabled={isPending} variant="outline" size="sm">
      {isPending ? t("processing") : t("revoke")}
    </Button>
  );
}
