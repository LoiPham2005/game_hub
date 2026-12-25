"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { GameThumb } from "@/components/games/game-art";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";
import type { Person, RoomInvite } from "@/games/protocol";

export type SocialToast = { id: string } & (
  | { kind: "invite"; invite: RoomInvite }
  | { kind: "request"; person: Person }
  | { kind: "message"; text: string }
);

/** Lời mời và thông báo bạn bè, nổi dưới thanh trên cùng ở mọi trang. */
export function SocialToasts({
  toasts,
  dismiss,
  accept,
}: {
  toasts: SocialToast[];
  dismiss: (id: string) => void;
  accept: (person: Person) => void;
}) {
  const t = useTranslations("games");
  return (
    <ul
      className="pointer-events-none fixed inset-x-3 top-[4.5rem] z-50 flex flex-col gap-2 sm:left-auto sm:w-96"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <li
          key={toast.id}
          className="pointer-events-auto flex items-center gap-3 rounded-token-lg border border-line bg-surface p-3 shadow-lg"
        >
          {toast.kind === "invite" && <GameThumb gameId={toast.invite.gameId} />}
          {toast.kind === "request" && <Avatar id={toast.person.avatar} />}
          <p className="min-w-0 flex-1 text-sm font-semibold break-words">
            {toast.kind === "invite"
              ? t("invite.title", {
                  name: toast.invite.from.name,
                  game: t(`names.${toast.invite.gameId}`),
                })
              : toast.kind === "request"
                ? t("friends.requestFrom", { name: toast.person.name })
                : toast.text}
          </p>
          {toast.kind === "invite" && (
            <Button asChild size="sm">
              <Link href={`/rooms/${toast.invite.roomId}`} onClick={() => dismiss(toast.id)}>
                {t("friends.join")}
              </Link>
            </Button>
          )}
          {toast.kind === "request" && (
            <Button size="sm" onClick={() => accept(toast.person)}>
              {t("friends.accept")}
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("friends.dismiss")}
            onClick={() => dismiss(toast.id)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
