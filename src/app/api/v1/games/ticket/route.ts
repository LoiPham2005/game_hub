import { cookies } from "next/headers";
import { enforceRateLimit, getApiSession } from "@/lib/api/auth";
import { apiErrors, apiOk, handleApiError, parseJsonBody } from "@/lib/api/response";
import { env } from "@/lib/env";
import { guestFromCookie, playerFromUser } from "@/lib/game-player";
import {
  GUEST_COOKIE_NAME,
  GUEST_MAX_AGE_SECONDS,
  TICKET_TTL_SECONDS,
  signGuest,
  signTicket,
} from "@/lib/game-ticket";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { sessionCookieOptions } from "@/lib/session";
import { ticketSchema } from "@/schemas/game.schema";
import { userService } from "@/services/user.service";

export const dynamic = "force-dynamic";

/** Cấp vé vào phòng chơi cho tài khoản đang đăng nhập, hoặc cho khách. */
export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, "gameTicket", RATE_LIMITS.gameTicket);
    const { guestName } = await parseJsonBody(request, ticketSchema);
    const session = await getApiSession(request);

    let player;
    if (session) {
      const user = await userService.findById(session.sub);
      if (!user) throw apiErrors.unauthenticated();
      player = playerFromUser(user);
    } else {
      const store = await cookies();
      player = await guestFromCookie(store.get(GUEST_COOKIE_NAME)?.value, guestName);
      store.set(GUEST_COOKIE_NAME, await signGuest(player), {
        ...sessionCookieOptions,
        maxAge: GUEST_MAX_AGE_SECONDS,
      });
    }

    return apiOk({
      ticket: await signTicket(player),
      expiresIn: TICKET_TTL_SECONDS,
      serverUrl: env.GAME_SERVER_PUBLIC_URL,
      player: { playerId: player.playerId, name: player.name, isGuest: player.userId === null },
    });
  } catch (error) {
    return handleApiError(error, { route: "POST /api/v1/games/ticket", request });
  }
}
