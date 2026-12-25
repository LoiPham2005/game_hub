"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { GAME_CATALOG } from "@/games/catalog";
import { FACES, THROWABLES, type Face, type RoomSnapshot, type Throwable } from "@/games/protocol";
import type { useGameRoom } from "./use-game-room";

export const THROWABLE_EMOJI: Record<Throwable, string> = {
  tomato: "🍅",
  banana: "🍌",
  egg: "🥚",
  poop: "💩",
  shoe: "👟",
  rose: "🌹",
};
export const FACE_EMOJI: Record<Face, string> = {
  tongue: "😜",
  laugh: "😂",
  angry: "😡",
  cry: "😭",
  shock: "😱",
  kiss: "😘",
};

const BUTTON =
  "grid h-11 cursor-pointer place-items-center rounded-token-md text-2xl transition-transform hover:bg-elevated active:scale-90 aria-pressed:bg-elevated aria-pressed:outline-2 aria-pressed:outline-brand";

/** Ném đồ và làm mặt, có ở mọi game. Chỉ một đối thủ thì bấm là ném luôn, khỏi chọn người. */
export function PrankBar({
  snapshot: { gameId, seats, you },
  send,
}: {
  snapshot: RoomSnapshot;
  send: ReturnType<typeof useGameRoom>["send"];
}) {
  const t = useTranslations("games.pranks");
  const [item, setItem] = useState<Throwable | null>(null);
  const me = you.seat === null ? null : seats[you.seat];
  // Người chết trong Ma Sói phải im; game khác thì bị loại vẫn trêu được.
  if (!me || (me.out && GAME_CATALOG[gameId].party)) return null;

  const targets = seats.flatMap((seat, index) => (seat && index !== you.seat ? [index] : []));
  const throwAt = (seat: number, thrown: Throwable) =>
    send("prank", { type: "throw", seat, item: thrown });

  return (
    <section className="panel order-3 !p-3 sm:!p-4 lg:col-start-2">
      {targets.length > 0 && (
        <>
          <h2 className="mb-1 font-bold">{t("throw")}</h2>
          <div className="grid grid-cols-6 gap-1">
            {THROWABLES.map((id) => (
              <button
                key={id}
                type="button"
                className={BUTTON}
                title={t(`items.${id}`)}
                aria-label={t(`items.${id}`)}
                aria-pressed={targets.length > 1 ? item === id : undefined}
                onClick={() =>
                  targets.length === 1 ? throwAt(targets[0]!, id) : setItem(item === id ? null : id)
                }
              >
                {THROWABLE_EMOJI[id]}
              </button>
            ))}
          </div>
        </>
      )}
      {item && targets.length > 1 && (
        <div className="mt-2 rounded-token-md bg-elevated p-2">
          <p className="mb-1.5 text-sm font-semibold">
            {t("chooseTarget", { item: t(`items.${item}`) })}
          </p>
          <div className="flex flex-wrap gap-1">
            {targets.map((seat) => (
              <button
                key={seat}
                type="button"
                className="flex min-h-10 max-w-32 cursor-pointer items-center gap-1.5 rounded-token-md bg-surface py-1 pr-2.5 pl-1 text-sm font-semibold active:scale-95"
                onClick={() => throwAt(seat, item)}
              >
                <Avatar id={seats[seat]!.avatar} className="size-7" />
                <span className="truncate">{seats[seat]!.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <h2 className="mt-2 mb-1 font-bold">{t("face")}</h2>
      <div className="grid grid-cols-6 gap-1">
        {FACES.map((id) => (
          <button
            key={id}
            type="button"
            className={BUTTON}
            title={t(`faces.${id}`)}
            aria-label={t(`faces.${id}`)}
            onClick={() => send("prank", { type: "face", face: id })}
          >
            {FACE_EMOJI[id]}
          </button>
        ))}
      </div>
    </section>
  );
}
