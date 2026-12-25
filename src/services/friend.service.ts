import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Person, Presence } from "@/games/protocol";
import {
  FriendInviteError,
  FriendLimitError,
  NotFriendsError,
  RoomNotFoundError,
  SelfFriendError,
  UserNotFoundError,
} from "@/lib/errors";
import { avatarOf } from "@/lib/avatars";
import { playerFromUser } from "@/lib/game-player";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { MAX_FRIENDS } from "@/schemas/friend.schema";
import { gameServerService, type GameServerService } from "./game-server.service";

export type FriendList = {
  friends: (Person & Presence)[];
  /** Người ta xin kết bạn với mình. */
  incoming: Person[];
  /** Mình đã xin, đang chờ. */
  outgoing: Person[];
};
export type FriendStatus = "pending" | "accepted";

const ACTIVE_USER = { deletedAt: null, status: "ACTIVE" } as const;
const PERSON_SELECT = {
  id: true,
  username: true,
  profile: { select: { fullName: true, avatar: true } },
} satisfies Prisma.UserSelect;

function toPerson(user: Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>): Person {
  // Cùng một cách lấy tên với lúc ngồi trong phòng.
  const { name, avatar } = playerFromUser({
    ...user,
    fullName: user.profile?.fullName ?? null,
    avatar: avatarOf(user.profile?.avatar, user.id),
  });
  return { userId: user.id, name, avatar };
}

const pairOf = (a: string, b: string) =>
  a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };

export class FriendService {
  constructor(
    private readonly db: PrismaClient = prisma,
    private readonly gameServer: GameServerService = gameServerService,
  ) {}

  async list(userId: string): Promise<FriendList> {
    const rows = await this.db.friendship.findMany({
      where: {
        OR: [{ userLowId: userId }, { userHighId: userId }],
        userLow: ACTIVE_USER,
        userHigh: ACTIVE_USER,
      },
      orderBy: { createdAt: "desc" },
      select: {
        requestedById: true,
        acceptedAt: true,
        userLow: { select: PERSON_SELECT },
        userHigh: { select: PERSON_SELECT },
      },
    });
    const people = rows.map((row) => ({
      ...row,
      person: toPerson(row.userLow.id === userId ? row.userHigh : row.userLow),
    }));
    const friends = people.filter((row) => row.acceptedAt).map((row) => row.person);
    const waiting = people.filter((row) => !row.acceptedAt);
    const presence = await this.presenceOf(friends.map((friend) => friend.userId));
    const rank = { playing: 1, online: 0, offline: 2 };

    return {
      friends: friends
        .map((friend) => ({
          ...friend,
          ...(presence[friend.userId] ?? { status: "offline" as const, gameId: null }),
        }))
        .sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name, "vi")),
      incoming: waiting.filter((row) => row.requestedById !== userId).map((row) => row.person),
      outgoing: waiting.filter((row) => row.requestedById === userId).map((row) => row.person),
    };
  }

  /** Xin kết bạn; nếu người kia đã xin trước thì thành đồng ý luôn. */
  async add(userId: string, targetId: string): Promise<FriendStatus> {
    if (userId === targetId) throw new SelfFriendError();
    const target = await this.db.user.findFirst({
      where: { id: targetId, ...ACTIVE_USER },
      select: { id: true },
    });
    if (!target) throw new UserNotFoundError();

    if (await this.accept(userId, targetId)) return "accepted";
    const pair = pairOf(userId, targetId);
    const existing = await this.db.friendship.findUnique({
      where: { userLowId_userHighId: pair },
      select: { acceptedAt: true },
    });
    if (existing) return existing.acceptedAt ? "accepted" : "pending";

    const total = await this.db.friendship.count({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
    });
    if (total >= MAX_FRIENDS) throw new FriendLimitError(MAX_FRIENDS);

    try {
      await this.db.friendship.create({ data: { ...pair, requestedById: userId } });
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
      // Người kia vừa bấm cùng lúc: lời mời của họ đã vào trước, mình thành người đồng ý.
      return (await this.accept(userId, targetId)) ? "accepted" : "pending";
    }
    await this.notify(targetId, await this.personOf(userId));
    return "pending";
  }

  /** Huỷ kết bạn, từ chối, hoặc rút lời mời — đều là bỏ dòng quan hệ. */
  async remove(userId: string, targetId: string): Promise<boolean> {
    const { count } = await this.db.friendship.deleteMany({ where: pairOf(userId, targetId) });
    if (count > 0) await this.notify(targetId);
    return count > 0;
  }

  async invite(userId: string, friendId: string, roomId: string): Promise<void> {
    const friendship = await this.db.friendship.findFirst({
      where: { ...pairOf(userId, friendId), acceptedAt: { not: null } },
      select: { userLowId: true },
    });
    if (!friendship) throw new NotFriendsError();
    const outcome = await this.gameServer.sendInvite(await this.personOf(userId), friendId, roomId);
    if (outcome === "roomNotFound") throw new RoomNotFoundError();
    if (outcome !== "sent") throw new FriendInviteError(outcome);
  }

  private async accept(userId: string, requesterId: string): Promise<boolean> {
    const { count } = await this.db.friendship.updateMany({
      where: { ...pairOf(userId, requesterId), requestedById: requesterId, acceptedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (count > 0) await this.notify(requesterId);
    return count > 0;
  }

  private async personOf(userId: string): Promise<Person> {
    const user = await this.db.user.findFirst({
      where: { id: userId, ...ACTIVE_USER },
      select: PERSON_SELECT,
    });
    if (!user) throw new UserNotFoundError();
    return toPerson(user);
  }

  /** Game server tắt thì vẫn xem được danh sách, chỉ là ai cũng hiện ngoại tuyến. */
  private async presenceOf(userIds: string[]): Promise<Record<string, Presence>> {
    if (userIds.length === 0) return {};
    try {
      return await this.gameServer.presenceOf(userIds);
    } catch (error) {
      logger.warn("Không hỏi được ai đang online", { error: String(error) });
      return {};
    }
  }

  /** Quan hệ đã lưu xong; không báo được thì người kia thấy ở lần tải danh sách sau. */
  private async notify(userId: string, request: Person | null = null): Promise<void> {
    try {
      await this.gameServer.notifyFriends(userId, { request });
    } catch (error) {
      logger.warn("Không báo được thay đổi bạn bè", { error: String(error) });
    }
  }
}

export const friendService = new FriendService();
