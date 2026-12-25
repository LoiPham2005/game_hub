"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";
import { Avatar } from "@/components/avatar";
import type { Person, Presence } from "@/games/protocol";
import { useSocial } from "./social-provider";

const REFRESH_MS = 8_000;

/** Ai online đổi liên tục nên tải lại định kỳ, chỉ khi tab đang mở và có chỗ hiện danh sách. */
export function useLiveFriends() {
  const social = useSocial();
  const refresh = social?.refresh;
  useEffect(() => {
    if (!refresh) return;
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);
  return social;
}

export function PresenceText({ status, gameId }: Presence) {
  const t = useTranslations("games");
  const dot = { online: "bg-success", playing: "bg-warning", offline: "bg-line" }[status];
  return (
    <span className="flex items-center gap-1.5 text-sm text-muted">
      <span className={`size-2 flex-none rounded-full ${dot}`} aria-hidden="true" />
      {gameId
        ? t("friends.playing", { game: t(`names.${gameId}`) })
        : t(status === "online" ? "friends.online" : "friends.offline")}
    </span>
  );
}

/** Danh sách bạn bè ở trang chủ. */
export function FriendsPanel() {
  const t = useTranslations("games.friends");
  const social = useLiveFriends();
  const dialog = useDialog();
  if (!social) return null;
  const { list, add, remove } = social;

  async function unfriend({ userId, name }: Person) {
    const message = t("confirmRemove", { name });
    const confirmLabel = t("removeShort");
    if (await dialog.confirm({ message, confirmLabel, destructive: true })) await remove(userId);
  }
  if (!list) return <div className="h-14" aria-busy="true" />;

  const { friends, incoming, outgoing } = list;
  if (friends.length + incoming.length + outgoing.length === 0) {
    return (
      <p className="rounded-token-lg border-2 border-dashed border-line px-5 py-8 text-center text-muted">
        {t("empty")}
      </p>
    );
  }
  return (
    <ul className="panel divide-y divide-line !py-2">
      {incoming.map((person) => (
        <Row key={person.userId} person={person} note={t("wantsToBeFriends")}>
          <Button size="sm" onClick={() => void add(person)}>
            {t("accept")}
          </Button>
          <RemoveButton
            label={t("decline", { name: person.name })}
            onClick={() => void remove(person.userId)}
          />
        </Row>
      ))}
      {friends.map(({ status, gameId, ...person }) => (
        <Row
          key={person.userId}
          person={person}
          note={<PresenceText status={status} gameId={gameId} />}
        >
          <RemoveButton
            label={t("remove", { name: person.name })}
            onClick={() => void unfriend(person)}
          />
        </Row>
      ))}
      {outgoing.map((person) => (
        <Row key={person.userId} person={person} note={t("waiting")}>
          <RemoveButton
            label={t("cancel", { name: person.name })}
            onClick={() => void remove(person.userId)}
          />
        </Row>
      ))}
    </ul>
  );
}

function Row({ person, note, children }: { person: Person; note: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar id={person.avatar} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{person.name}</p>
        <div className="text-sm text-muted">{note}</div>
      </div>
      {children}
    </li>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button size="icon-sm" variant="ghost" aria-label={label} title={label} onClick={onClick}>
      <X className="size-4" aria-hidden="true" />
    </Button>
  );
}
