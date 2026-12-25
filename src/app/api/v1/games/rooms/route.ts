import { localizeZodError } from "@/i18n/validation";
import { enforceRateLimit } from "@/lib/api/auth";
import { apiErrors, apiOk, handleApiError, parseJsonBody } from "@/lib/api/response";
import { localeFromRequest } from "@/lib/preferences";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { createRoomSchema, listRoomsSchema } from "@/schemas/game.schema";
import { gameServerService } from "@/services/game-server.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const parsed = listRoomsSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success)
      throw apiErrors.validation(localizeZodError(parsed.error, localeFromRequest(request)));
    return apiOk({ rooms: await gameServerService.listRooms(parsed.data.gameId) });
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/games/rooms", request });
  }
}

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, "gameRoom", RATE_LIMITS.gameRoom);
    const input = await parseJsonBody(request, createRoomSchema);
    return apiOk({ roomId: await gameServerService.createRoom(input) });
  } catch (error) {
    return handleApiError(error, { route: "POST /api/v1/games/rooms", request });
  }
}
