import { requireApiUser } from "@/lib/api/auth";
import { apiOk, handleApiError } from "@/lib/api/response";
import { NotFriendsError } from "@/lib/errors";
import { friendService } from "@/services/friend.service";

/** Huỷ kết bạn, từ chối lời mời, hoặc rút lời mời đã gửi. */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const session = await requireApiUser(request);
    const { userId } = await params;
    if (!(await friendService.remove(session.sub, userId))) throw new NotFriendsError();
    return apiOk({ id: userId });
  } catch (error) {
    return handleApiError(error, { route: "DELETE /api/v1/friends/[userId]", request });
  }
}
