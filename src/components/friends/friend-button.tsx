"use client";

import { Check, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SeatView } from "@/games/protocol";
import { relationOf, useSocial } from "./social-provider";

const ACCOUNT_PREFIX = "user:";

/** Nút kết bạn dưới tên người ngồi ghế; chỉ hiện với tài khoản khác chưa phải bạn. */
export function FriendButton({ seat }: { seat: SeatView }) {
  const t = useTranslations("games.friends");
  const social = useSocial();
  if (!social?.list || !seat.playerId.startsWith(ACCOUNT_PREFIX)) return null;

  const userId = seat.playerId.slice(ACCOUNT_PREFIX.length);
  const relation = relationOf(social.list, userId);
  if (relation === "friend") return null;
  if (relation === "outgoing") {
    return (
      <p className="mt-1 flex items-center gap-1 text-sm text-muted">
        <Check className="size-4 flex-none" aria-hidden="true" />
        <span className="truncate">{t("sent")}</span>
      </p>
    );
  }
  const incoming = relation === "incoming";
  return (
    <button
      type="button"
      className="mt-1.5 flex h-8 cursor-pointer items-center gap-1 rounded-token-md bg-brand px-2 text-sm font-semibold whitespace-nowrap text-on-brand hover:bg-brand-hover"
      aria-label={t(incoming ? "acceptFrom" : "add", { name: seat.name })}
      onClick={() => void social.add({ userId, name: seat.name })}
    >
      <UserPlus className="size-4 flex-none" aria-hidden="true" />
      {t(incoming ? "accept" : "addShort")}
    </button>
  );
}
