import { useEffect, useRef, useState } from "react";
import type { RoomSnapshot } from "@/games/protocol";

/** Chặng hiện tại đã chạy được bao lâu. */
export const elapsedOf = (game: NonNullable<RoomSnapshot["game"]>) =>
  game.turnMsLeft === null ? game.turnMsTotal : game.turnMsTotal - game.turnMsLeft;

/** `true` sau `delayMs` kể từ đầu chặng; vào giữa chừng thì chỉ chờ nốt phần còn lại. */
export function useReached(
  phaseId: number,
  delayMs: number,
  game: NonNullable<RoomSnapshot["game"]>,
) {
  const [reached, setReached] = useState(-1);
  const latest = useRef(game);
  useEffect(() => {
    latest.current = game;
  });
  useEffect(() => {
    const wait = Math.max(0, delayMs - elapsedOf(latest.current));
    const timer = setTimeout(() => setReached(phaseId), wait);
    return () => clearTimeout(timer);
  }, [phaseId, delayMs]);
  return reached === phaseId;
}
