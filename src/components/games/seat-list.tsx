"use client";

import { Bot, Crown, Flame, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import { FriendButton } from "@/components/friends/friend-button";
import { Button } from "@/components/ui/button";
import type { RoomSnapshot, SeatView } from "@/games/protocol";
import { GAME_CATALOG } from "@/games/catalog";
import { BOT_LEVELS, type BotLevel } from "@/games/types";
import { seatColor } from "./boards/types";
import type { useGameRoom } from "./use-game-room";

type Send = ReturnType<typeof useGameRoom>["send"];

export function SeatList({ snapshot, send }: { snapshot: RoomSnapshot; send: Send }) {
  const t = useTranslations("games.room");
  const [level, setLevel] = useState<BotLevel>("medium");
  const tLevels = useTranslations("games.levels");
  const { seats, you, hostId, status, game } = snapshot;
  const isHost = you.playerId === hostId;
  const idle = status !== "playing";
  const scored = seats.some((seat) => seat && seat.wins > 0);
  const canAddBot = isHost && idle && seats.includes(null);

  // Bàn đông người tự vẽ từng người rồi, liệt kê thêm lần nữa chỉ đẩy bàn xuống dưới.
  if (!idle && GAME_CATALOG[snapshot.gameId].ownSeats) return null;

  const emptySeats = seats.flatMap((seat, index) => (seat ? [] : [index]));
  const statusOf = (seat: SeatView) => {
    if (seat.forfeited) return t("left");
    if (!seat.connected) return t("offline");
    if (seat.away) return t("away");
    if (seat.isBot) return t("bot", { level: tLevels(seat.level ?? "medium").toLowerCase() });
    if (seat.playerId === hostId) return t("host");
    return idle ? t(seat.ready ? "ready" : "notReady") : null;
  };

  // Lúc chờ, mỗi ghế có thêm nút xoá và số ván thắng; điện thoại chia hai cột thì mất tên.
  const stacked = idle && seats.length <= 4;

  return (
    <div className="panel max-lg:p-3 lg:col-start-2">
      <ul className={`grid gap-1 lg:grid-cols-1 ${stacked ? "sm:grid-cols-2" : "grid-cols-2"}`}>
        {seats.map((seat, index) => {
          const style = { "--seat": seatColor(index) } as CSSProperties;
          const onTurn = game?.turnSeat === index;
          return (
            <li
              key={index}
              className={`min-w-0 rounded-token-md px-2.5 py-2 ${onTurn ? "bg-elevated" : ""}`}
              style={style}
            >
              <div className={`flex min-h-9 items-center gap-2 ${seat ? "" : "flex-wrap"}`}>
                {seat ? (
                  <span data-seat-anchor={index} className="flex-none">
                    <Avatar id={seat.avatar} className="seat-avatar size-8 sm:size-9" />
                  </span>
                ) : (
                  <span className="seat-dot" aria-hidden="true" />
                )}
                {seat ? (
                  <>
                    <div className="min-w-0 flex-1 leading-tight">
                      <p
                        className={`flex items-center gap-1.5 ${onTurn ? "font-extrabold" : "font-semibold"}`}
                      >
                        <span className="truncate">{seat.name}</span>
                        {seat.isBot && <Bot className="size-4 flex-none" aria-hidden="true" />}
                        {seat.playerId === hostId && (
                          <Crown className="size-4 flex-none" aria-hidden="true" />
                        )}
                      </p>
                      <p className="truncate text-sm text-muted">
                        {[index === you.seat ? t("you") : null, statusOf(seat)]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      {index !== you.seat && <FriendButton seat={seat} />}
                    </div>
                    {isHost && idle && index !== you.seat && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("remove", { name: seat.name })}
                        onClick={() => send("removeSeat", { seat: index })}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </Button>
                    )}
                    {scored && <Score wins={seat.wins} streak={seat.streak} />}
                  </>
                ) : (
                  <>
                    <span className="grow whitespace-nowrap text-muted">{t("emptySeat")}</span>
                    {idle && you.seat === null && (
                      <Button size="sm" onClick={() => send("sit", { seat: index })}>
                        {t("sit")}
                      </Button>
                    )}
                    {canAddBot && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => send("addBot", { seat: index, level })}
                      >
                        {t("addBot")}
                      </Button>
                    )}
                  </>
                )}
              </div>
              <TurnClock game={onTurn ? game : null} />
            </li>
          );
        })}
      </ul>
      {canAddBot && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="bot-level">{t("addBot")}:</label>
          <select
            id="bot-level"
            value={level}
            onChange={(event) => setLevel(event.target.value as BotLevel)}
            className="h-10 rounded-token-md border border-line bg-surface px-2 text-base"
          >
            {BOT_LEVELS.map((value) => (
              <option key={value} value={value}>
                {tLevels(value)}
              </option>
            ))}
          </select>
          {emptySeats.length > 1 && (
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() => emptySeats.forEach((seat) => send("addBot", { seat, level }))}
            >
              {t("fillBots")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Số ván thắng trong phòng; thắng liền từ hai ván thì thêm ngọn lửa kèm số ván. */
function Score({ wins, streak }: { wins: number; streak: number }) {
  const t = useTranslations("games.room");
  return (
    <div className="min-w-7 flex-none text-center leading-none tabular-nums">
      <span className="sr-only">
        {t("wins", { count: wins })}
        {streak > 1 && `, ${t("streak", { count: streak })}`}
      </span>
      <p className="text-xl font-extrabold" aria-hidden="true">
        {wins}
      </p>
      {streak > 1 && (
        <p
          className="mt-0.5 flex items-center justify-center gap-0.5 text-sm font-semibold"
          title={t("streak", { count: streak })}
          aria-hidden="true"
        >
          <Flame className="size-3.5 fill-warning text-danger" />
          {streak}
        </p>
      )}
    </div>
  );
}

/** Đồng hồ lượt chạy bằng CSS: server gửi số ms còn lại, không phụ thuộc giờ máy khách. */
export function TurnClock({ game }: { game: RoomSnapshot["game"] }) {
  if (!game || game.turnMsLeft === null) return <div className="h-1" />;
  return (
    <div className="turn-clock">
      <span
        key={`${game.ply}-${game.turnMsLeft}`}
        style={
          {
            "--from": Math.min(1, game.turnMsLeft / game.turnMsTotal),
            animationDuration: `${game.turnMsLeft}ms`,
          } as CSSProperties
        }
      />
    </div>
  );
}
