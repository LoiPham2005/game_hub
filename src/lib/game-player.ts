import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { PLAYER_NAME_MAX, verifyGuest, type GamePlayer } from "@/lib/game-ticket";
import type { PublicUser } from "@/schemas/user.schema";

export function playerFromUser(user: Pick<PublicUser, "id" | "fullName" | "username">): GamePlayer {
  // Không lùi về email: tên này hiện cho người lạ trong phòng.
  const name = (user.fullName ?? user.username ?? "").trim() || "Người chơi";
  return { playerId: `user:${user.id}`, userId: user.id, name: name.slice(0, PLAYER_NAME_MAX) };
}

/** Khách giữ nguyên danh tính theo cookie, nên F5 giữa ván vẫn về đúng ghế. */
export async function guestFromCookie(
  cookie: string | undefined,
  rename?: string,
): Promise<GamePlayer> {
  const guest = (await verifyGuest(cookie)) ?? {
    playerId: `guest:${randomUUID()}`,
    userId: null,
    name: `Khách ${randomInt(1000, 10_000)}`,
  };
  return rename ? { ...guest, name: rename } : guest;
}
