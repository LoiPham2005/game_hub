"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { setUserStatusAction, unlockUserAction } from "./actions";
import type { UserStatus } from "@/schemas/user.schema";
import { Button } from "@/components/ui/button";

export function UserStatusButton({
  id,
  email,
  status,
  lockedUntil,
}: {
  id: string;
  email: string;
  status: UserStatus;
  /** ISO string nếu đang bị khoá tạm do sai mật khẩu liên tiếp — xem `AuthService`. */
  lockedUntil: string | null;
}) {
  const [isPending, startTransition] = useTransition();
  const t = useTranslations("admin");
  const isLockedNow = lockedUntil !== null && new Date(lockedUntil) > new Date();

  const toggleStatus = () => {
    const next: UserStatus = status === "BANNED" ? "ACTIVE" : "BANNED";
    const confirmMessage =
      next === "BANNED"
        ? t("users.statusButton.confirmBan", { email })
        : t("users.statusButton.confirmUnban", { email });

    if (typeof window !== "undefined" && window.confirm(confirmMessage)) {
      startTransition(async () => {
        const res = await setUserStatusAction(id, { status: next });
        if (res.error) window.alert(t("shared.errorAlert", { message: res.error }));
      });
    }
  };

  const unlock = () => {
    startTransition(async () => {
      const res = await unlockUserAction(id);
      if (res.error) window.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  return (
    <div style={{ display: "flex", gap: 8 }}>
      {isLockedNow && (
        <Button
          type="button"
          onClick={unlock}
          disabled={isPending}
          variant="secondary"
          size="sm"
          title={t("users.statusButton.unlockTempTitle")}
        >
          {t("users.statusButton.unlockTemp")}
        </Button>
      )}
      <Button
        type="button"
        onClick={toggleStatus}
        disabled={isPending}
        variant={status === "BANNED" ? "secondary" : "destructive"}
        size="sm"
      >
        {isPending
          ? t("shared.processing")
          : status === "BANNED"
            ? t("users.statusButton.unban")
            : t("users.statusButton.ban")}
      </Button>
    </div>
  );
}
