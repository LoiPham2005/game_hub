"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { setUserStatusAction, unlockUserAction } from "./actions";
import type { UserStatus } from "@/schemas/user.schema";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";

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
  const dialog = useDialog();
  const t = useTranslations("admin");
  const isLockedNow = lockedUntil !== null && new Date(lockedUntil) > new Date();

  const toggleStatus = async () => {
    const next: UserStatus = status === "BANNED" ? "ACTIVE" : "BANNED";
    const banning = next === "BANNED";
    const confirmed = await dialog.confirm({
      message: t(banning ? "users.statusButton.confirmBan" : "users.statusButton.confirmUnban", {
        email,
      }),
      confirmLabel: t(banning ? "users.statusButton.ban" : "users.statusButton.unban"),
      destructive: banning,
    });
    if (!confirmed) return;

    startTransition(async () => {
      const res = await setUserStatusAction(id, { status: next });
      if (res.error) void dialog.alert(t("shared.errorAlert", { message: res.error }));
    });
  };

  const unlock = () => {
    startTransition(async () => {
      const res = await unlockUserAction(id);
      if (res.error) void dialog.alert(t("shared.errorAlert", { message: res.error }));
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
        onClick={() => void toggleStatus()}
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
