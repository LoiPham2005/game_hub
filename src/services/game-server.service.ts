import "server-only";
import type { GameId } from "@/games/catalog";
import type { RoomListing } from "@/games/protocol";
import { env } from "@/lib/env";
import { GameServerDownError } from "@/lib/errors";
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
      if (!response.ok) throw new Error(`Game server trả ${response.status}`);
      return (await response.json()) as T;
    } catch (error) {
      throw new GameServerDownError(error);
    }
  }

  async listRooms(gameId?: GameId): Promise<RoomListing[]> {
    const query = gameId ? `?gameId=${gameId}` : "";
    return (await this.call<{ rooms: RoomListing[] }>(`/internal/rooms${query}`)).rooms;
  }

  async createRoom(input: CreateRoomInput): Promise<string> {
    const { roomId } = await this.call<{ roomId: string }>("/internal/rooms", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return roomId;
  }
}

export const gameServerService = new GameServerService();
