import "server-only";
import type { GameId } from "@/games/catalog";
import type {
  FriendsChanged,
  InviteOutcome,
  LivePlay,
  Presence,
  RoomInvite,
  RoomListing,
} from "@/games/protocol";
import { env } from "@/lib/env";
import { GameMaintenanceError, GameServerDownError } from "@/lib/errors";
import { signInternal } from "@/lib/game-ticket";
import type { CreateRoomInput } from "@/schemas/game.schema";

/** Web gọi sang tiến trình Colyseus qua route nội bộ. */
export class GameServerService {
  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    try {
      const response = await fetch(new URL(path, env.GAME_SERVER_INTERNAL_URL), {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(4_000),
        headers: {
          authorization: `Bearer ${await signInternal()}`,
          "content-type": "application/json",
        },
      });
      if (response.status === 503) throw new GameMaintenanceError();
      if (!response.ok) throw new Error(`Game server trả ${response.status}`);
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof GameMaintenanceError) throw error;
      throw new GameServerDownError(error);
    }
  }

  async listRooms(gameId?: GameId): Promise<RoomListing[]> {
    const query = gameId ? `?gameId=${gameId}` : "";
    return (await this.call<{ rooms: RoomListing[] }>(`/internal/rooms${query}`)).rooms;
  }

  /** `null` khi không hỏi được game server: số liệu cũ vẫn phải xem được. */
  async livePlay(): Promise<LivePlay | null> {
    return this.call<LivePlay>("/internal/live").catch(() => null);
  }

  /** Phòng bất kỳ theo mã, kể cả phòng riêng. `null` khi phòng không còn. */
  async findRoom(roomId: string): Promise<RoomListing | null> {
    const path = `/internal/rooms/${encodeURIComponent(roomId)}`;
    return (await this.call<{ room: RoomListing | null }>(path)).room;
  }

  async createRoom(input: CreateRoomInput): Promise<string> {
    const { roomId } = await this.call<{ roomId: string }>("/internal/rooms", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return roomId;
  }

  async presenceOf(userIds: string[]): Promise<Record<string, Presence>> {
    const body = JSON.stringify({ userIds });
    return (
      await this.call<{ presence: Record<string, Presence> }>("/internal/presence", {
        method: "POST",
        body,
      })
    ).presence;
  }

  async notifyFriends(userId: string, { request }: FriendsChanged): Promise<void> {
    await this.call("/internal/friends/notify", {
      method: "POST",
      body: JSON.stringify({ userId, request }),
    });
  }

  async sendInvite(
    from: RoomInvite["from"],
    toUserId: string,
    roomId: string,
  ): Promise<InviteOutcome> {
    const { outcome } = await this.call<{ outcome: InviteOutcome }>("/internal/invites", {
      method: "POST",
      body: JSON.stringify({ from, toUserId, roomId }),
    });
    return outcome;
  }
}

export const gameServerService = new GameServerService();
