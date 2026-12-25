"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { GameId } from "@/games/catalog";
import type { RoomListing } from "@/games/protocol";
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

  if (rooms === null) return <div className="h-14" aria-busy="true" />;
  if (rooms === "error") return <p className="text-muted">{t("rooms.unavailable")}</p>;
  if (rooms.length === 0) return <p className="text-muted">{t("rooms.empty")}</p>;

  return (
    <ul className="divide-y divide-line border-y border-line">
      {rooms.map((room) => {
        const joinable = room.status !== "playing" && room.seated < room.capacity;
        return (
          <li key={room.roomId} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {room.hostName ? t("rooms.host", { name: room.hostName }) : t("rooms.noHost")}
              </p>
              <p className="text-sm text-muted">
                {gameId ? "" : `${t(`names.${room.gameId}`)} · `}
                {t("rooms.seats", { seated: room.seated, capacity: room.capacity })} ·{" "}
                {t(`rooms.${room.status}`)}
              </p>
            </div>
            <Button asChild variant={joinable ? "default" : "outline"}>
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
