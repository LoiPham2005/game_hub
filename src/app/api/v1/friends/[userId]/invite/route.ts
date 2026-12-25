import { enforceRateLimit, requireApiUser } from "@/lib/api/auth";
import { apiOk, handleApiError, parseJsonBody } from "@/lib/api/response";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { inviteFriendSchema } from "@/schemas/friend.schema";
import { friendService } from "@/services/friend.service";

/** Mời một người bạn đang online vào phòng mình đang ngồi. */
export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const session = await requireApiUser(request);
    await enforceRateLimit(request, "friendAction", RATE_LIMITS.friendAction);
    const { roomId } = await parseJsonBody(request, inviteFriendSchema);
    const { userId } = await params;
    await friendService.invite(session.sub, userId, roomId);
    return apiOk({ id: userId });
  } catch (error) {
    return handleApiError(error, { route: "POST /api/v1/friends/[userId]/invite", request });
  }
}
