import { apiOk, handleApiError } from "@/lib/api/response";
import { RoomNotFoundError } from "@/lib/errors";
import { gameServerService } from "@/services/game-server.service";

export const dynamic = "force-dynamic";

/** Ai có link là xem được, kể cả phòng riêng: có link thì vào phòng cũng thấy từng này thông tin. */
export async function GET(request: Request, { params }: { params: Promise<{ roomId: string }> }) {
  try {
    const room = await gameServerService.findRoom((await params).roomId);
    if (!room) throw new RoomNotFoundError();
    return apiOk({ room });
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/games/rooms/[roomId]", request });
  }
}
