"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import type { RoomSnapshot } from "@/games/protocol";
import { PresenceText, useLiveFriends } from "./friends-panel";

/** Sau ngần này thì mời lại được, phòng khi bạn lỡ tắt lời mời. */
const REINVITE_MS = 15_000;

/** Bạn đang online và chưa ngồi trong phòng, mỗi người một nút mời. */
export function InviteFriends({ snapshot }: { snapshot: RoomSnapshot }) {
  const t = useTranslations("games.friends");
  const social = useLiveFriends();
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  if (!social?.list || social.list.friends.length === 0) return null;

  const seated = new Set(snapshot.seats.map((seat) => seat?.playerId));
  const online = social.list.friends.filter(
    (friend) => friend.status !== "offline" && !seated.has(`user:${friend.userId}`),
  );

  async function invite(userId: string) {
    const mark = (add: boolean) =>
      setInvited((current) => {
        const next = new Set(current);
        if (add) next.add(userId);
        else next.delete(userId);
        return next;
      });
    mark(true);
    const sent = await social!.invite(userId, snapshot.roomId);
    if (sent) setTimeout(() => mark(false), REINVITE_MS);
    else mark(false);
  }

  return (
    <div className="mt-6 border-t border-line pt-5 text-left">
      <div className="mx-auto max-w-sm">
        <h3 className="text-lg font-extrabold">{t("inviteTitle")}</h3>
        {online.length === 0 && <p className="mt-1 text-sm text-muted">{t("noneOnline")}</p>}
        <ul className="divide-y divide-line">
          {online.map((friend) => (
            <li key={friend.userId} className="flex items-center gap-3 py-2.5">
              <Avatar id={friend.avatar} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{friend.name}</p>
                <PresenceText status={friend.status} gameId={friend.gameId} />
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={friend.status === "playing" || invited.has(friend.userId)}
                onClick={() => void invite(friend.userId)}
              >
                {t(invited.has(friend.userId) ? "invited" : "invite")}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
