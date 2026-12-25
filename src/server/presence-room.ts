import { matchMaker, Room, type Client, type IRoomCache } from "@colyseus/core";
import { z } from "zod";
import {
  PRESENCE_MESSAGES,
  PRESENCE_ROOM_ID,
  ROOM_NAME,
  type FriendsChanged,
  type InviteOutcome,
  type Presence,
  type RoomInvite,
} from "@/games/protocol";
import { verifyTicket, type GamePlayer } from "@/lib/game-ticket";
import type { RoomMetadata } from "./game-room";

export const PRESENCE_ROOM_NAME = "presence";

/**
 * Mọi tài khoản đang mở web đều nối vào đây (khách thì không: họ không có bạn bè). Phòng này chỉ
 * phát tin; ai là bạn của ai do web kiểm trong database trước khi gọi sang.
 */
export class PresenceRoom extends Room {
  override autoDispose = false;
  override patchRate = null;
  override maxMessagesPerSecond = 5;

  static override async onAuth(_token: string, options: unknown): Promise<GamePlayer | false> {
    const ticket = z.object({ ticket: z.string() }).safeParse(options);
    const player = ticket.success ? await verifyTicket(ticket.data.ticket) : null;
    return player?.userId ? player : false;
  }

  override onCreate(): void {
    this.roomId = PRESENCE_ROOM_ID;
  }

  /** Một người mở nhiều tab thì có nhiều kết nối. */
  clientsOf(userId: string): Client[] {
    return this.clients.filter((client) => (client.auth as GamePlayer).userId === userId);
  }

  onlineUsers(): Set<string | null> {
    return new Set(this.clients.map((client) => (client.auth as GamePlayer).userId));
  }
}

export const openPresenceRoom = () => matchMaker.createRoom(PRESENCE_ROOM_NAME, {});

const presenceRoom = () =>
  matchMaker.getLocalRoomById(PRESENCE_ROOM_ID) as unknown as PresenceRoom | undefined;

const allRooms = async () =>
  (await matchMaker.query({ name: ROOM_NAME })) as IRoomCache<RoomMetadata>[];

export async function presenceOf(userIds: string[]): Promise<Record<string, Presence>> {
  const online = presenceRoom()?.onlineUsers() ?? new Set();
  const result: Record<string, Presence> = {};
  for (const id of userIds) {
    result[id] = { status: online.has(id) ? "online" : "offline", gameId: null };
  }
  for (const { metadata } of await allRooms()) {
    for (const id of metadata?.userIds ?? []) {
      if (!result[id] || result[id].status === "playing") continue;
      result[id] =
        metadata!.status === "playing"
          ? { status: "playing", gameId: metadata!.gameId }
          : { status: "online", gameId: null };
    }
  }
  return result;
}

export function notifyFriends(userId: string, change: FriendsChanged): void {
  for (const client of presenceRoom()?.clientsOf(userId) ?? []) {
    client.send(PRESENCE_MESSAGES.friends, change);
  }
}

/** Chỉ người đang ngồi trong phòng còn chỗ mới mời được, và chỉ mời người đang rảnh. */
export async function sendInvite(
  from: RoomInvite["from"],
  toUserId: string,
  roomId: string,
): Promise<InviteOutcome> {
  const metadata = (await allRooms()).find((room) => room.roomId === roomId)?.metadata;
  if (!metadata) return "roomNotFound";
  if (!metadata.userIds.includes(from.userId)) return "notInRoom";
  if (metadata.status === "playing" || metadata.seated >= metadata.capacity) return "roomFull";
  if ((await presenceOf([toUserId]))[toUserId]?.status === "playing") return "busy";

  const clients = presenceRoom()?.clientsOf(toUserId) ?? [];
  const invite: RoomInvite = { from, roomId, gameId: metadata.gameId };
  for (const client of clients) client.send(PRESENCE_MESSAGES.invite, invite);
  return clients.length > 0 ? "sent" : "offline";
}
