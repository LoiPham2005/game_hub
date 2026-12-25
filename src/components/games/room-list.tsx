"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { GameId } from "@/games/catalog";
import type { RoomListing } from "@/games/protocol";
import { GameThumb } from "./game-art";
import { requestApi } from "./request-api";

const REFRESH_MS = 4_000;

/** Danh sách phòng công khai, tự làm mới khi tab đang mở. */
export function RoomList({ gameId }: { gameId?: GameId }) {
  const t = useTranslations("games");
  const [rooms, setRooms] = useState<RoomListing[] | "error" | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const data = await requestApi<{ rooms: RoomListing[] }>(
          gameId ? `/games/rooms?gameId=${gameId}` : "/games/rooms",
        );
        if (active) setRooms(data.rooms);
      } catch {
        if (active) setRooms("error");
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [gameId]);

  if (rooms === null) return <div className="h-14" aria-busy="true" data-empty />;
  if (rooms === "error" || rooms.length === 0) {
    return (
      <p
        data-empty={rooms === "error" ? undefined : ""}
        className="rounded-token-lg border-2 border-dashed border-line px-5 py-8 text-center text-muted"
      >
        {t(rooms === "error" ? "rooms.unavailable" : "rooms.empty")}
      </p>
    );
  }

  return (
    <ul className="panel divide-y divide-line !py-2">
      {rooms.map((room) => {
        const joinable = room.status !== "playing" && room.seated < room.capacity;
        const host = room.hostName ? t("rooms.host", { name: room.hostName }) : t("rooms.noHost");
        const seats = t("rooms.seats", { seated: room.seated, capacity: room.capacity });
        // Trang chủ trộn nhiều game nên tên game đứng trước; trang của một game thì chỉ cần chủ phòng.
        const [title, note] = gameId
          ? [host, `${seats} · ${t(`rooms.${room.status}`)}`]
          : [t(`names.${room.gameId}`), [seats, room.hostName].filter(Boolean).join(" · ")];
        return (
          <li key={room.roomId} className="flex items-center gap-3 py-3">
            <GameThumb gameId={room.gameId} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{title}</p>
              <p className="truncate text-sm text-muted">{note}</p>
            </div>
            <Button
              asChild
              size={gameId ? undefined : "sm"}
              variant={joinable ? "default" : "outline"}
            >
              <Link href={`/rooms/${room.roomId}`}>
                {t(joinable ? "rooms.join" : "rooms.watch")}
              </Link>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
