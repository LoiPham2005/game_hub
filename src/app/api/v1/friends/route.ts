import { enforceRateLimit, requireApiUser } from "@/lib/api/auth";
import { apiOk, handleApiError, parseJsonBody } from "@/lib/api/response";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { addFriendSchema } from "@/schemas/friend.schema";
import { friendService } from "@/services/friend.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await requireApiUser(request);
    return apiOk(await friendService.list(session.sub));
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/friends", request });
  }
}

/** Xin kết bạn, hoặc đồng ý nếu người kia đã xin trước. */
export async function POST(request: Request) {
  try {
    const session = await requireApiUser(request);
    await enforceRateLimit(request, "friendAction", RATE_LIMITS.friendAction);
    const { userId } = await parseJsonBody(request, addFriendSchema);
    return apiOk({ status: await friendService.add(session.sub, userId) });
  } catch (error) {
    return handleApiError(error, { route: "POST /api/v1/friends", request });
  }
}
