import type { PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FriendInviteError,
  FriendLimitError,
  GameServerDownError,
  NotFriendsError,
  RoomNotFoundError,
  SelfFriendError,
  UserNotFoundError,
} from "@/lib/errors";
import { MAX_FRIENDS } from "@/schemas/friend.schema";
import { FriendService } from "./friend.service";
import type { GameServerService } from "./game-server.service";

type Row = {
  userLowId: string;
  userHighId: string;
  requestedById: string;
  acceptedAt: Date | null;
};
type Where = Partial<Row> & { OR?: Partial<Row>[] };

const person = (id: string) => ({
  id,
  username: id,
  profile: { fullName: `Tên ${id}`, avatar: "cat" },
});

/** Bảng `friendships` thu nhỏ trong RAM, đủ các phép mà service dùng. */
function setup(users = ["a", "b", "c"]) {
  const rows: Row[] = [];
  const matches = (row: Row, where: Where) =>
    row.userLowId === where.userLowId &&
    row.userHighId === where.userHighId &&
    (where.requestedById === undefined || row.requestedById === where.requestedById);
  const db = {
    user: {
      findFirst: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(users.includes(where.id) ? person(where.id) : null),
      ),
    },
    friendship: {
      findMany: vi.fn(() =>
        Promise.resolve(
          rows.map((row) => ({
            ...row,
            userLow: person(row.userLowId),
            userHigh: person(row.userHighId),
          })),
        ),
      ),
      findUnique: vi.fn(({ where }: { where: { userLowId_userHighId: Where } }) =>
        Promise.resolve(rows.find((row) => matches(row, where.userLowId_userHighId)) ?? null),
      ),
      findFirst: vi.fn(({ where: { acceptedAt: _accepted, ...where } }: { where: Where }) =>
        Promise.resolve(rows.find((row) => matches(row, where) && row.acceptedAt) ?? null),
      ),
      count: vi.fn(() => Promise.resolve(rows.length)),
      create: vi.fn(({ data }: { data: Omit<Row, "acceptedAt"> }) => {
        if (rows.some((row) => matches(row, { ...data, requestedById: undefined })))
          return Promise.reject(Object.assign(new Error("unique"), { code: "P2002" }));
        rows.push({ ...data, acceptedAt: null });
        return Promise.resolve(data);
      }),
      updateMany: vi.fn(({ where, data }: { where: Where; data: Partial<Row> }) => {
        const found = rows.filter((row) => matches(row, where) && !row.acceptedAt);
        for (const row of found) Object.assign(row, data);
        return Promise.resolve({ count: found.length });
      }),
      deleteMany: vi.fn(({ where }: { where: Where }) => {
        const index = rows.findIndex((row) => matches(row, where));
        if (index >= 0) rows.splice(index, 1);
        return Promise.resolve({ count: index >= 0 ? 1 : 0 });
      }),
    },
  };
  const gameServer = {
    presenceOf: vi.fn().mockResolvedValue({}),
    notifyFriends: vi.fn().mockResolvedValue(undefined),
    sendInvite: vi.fn().mockResolvedValue("sent"),
  };
  const service = new FriendService(
    db as unknown as PrismaClient,
    gameServer as unknown as GameServerService,
  );
  return { rows, db, gameServer, service };
}

describe("FriendService", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => (ctx = setup()));

  it("sends one request per pair and tells the other person who asked", async () => {
    expect(await ctx.service.add("b", "a")).toBe("pending");
    expect(await ctx.service.add("b", "a")).toBe("pending");
    expect(ctx.rows).toEqual([
      { userLowId: "a", userHighId: "b", requestedById: "b", acceptedAt: null },
    ]);
    expect(ctx.gameServer.notifyFriends).toHaveBeenCalledOnce();
    expect(ctx.gameServer.notifyFriends).toHaveBeenCalledWith("a", {
      request: { userId: "b", name: "Tên b", avatar: "cat" },
    });
  });

  it("becomes friends when the other person adds back, never by asking twice", async () => {
    await ctx.service.add("a", "b");
    await ctx.service.add("a", "b");
    expect(ctx.rows[0]!.acceptedAt).toBeNull();
    expect(await ctx.service.add("b", "a")).toBe("accepted");
    expect(ctx.rows[0]!.acceptedAt).toBeInstanceOf(Date);
    expect(await ctx.service.add("a", "b")).toBe("accepted");
  });

  it("accepts when both press at the same moment", async () => {
    ctx.db.friendship.findUnique.mockImplementationOnce(() => {
      ctx.rows.push({ userLowId: "a", userHighId: "b", requestedById: "b", acceptedAt: null });
      return Promise.resolve(null);
    });
    expect(await ctx.service.add("a", "b")).toBe("accepted");
    expect(ctx.rows).toHaveLength(1);
  });

  it("rejects yourself, unknown people and an overlong list", async () => {
    await expect(ctx.service.add("a", "a")).rejects.toThrow(SelfFriendError);
    await expect(ctx.service.add("a", "zz")).rejects.toThrow(UserNotFoundError);
    ctx.db.friendship.count.mockResolvedValueOnce(MAX_FRIENDS);
    await expect(ctx.service.add("a", "b")).rejects.toThrow(FriendLimitError);
  });

  it("splits friends and requests, with people online first", async () => {
    const accepted = new Date();
    ctx.rows.push(
      { userLowId: "a", userHighId: "b", requestedById: "a", acceptedAt: accepted },
      { userLowId: "a", userHighId: "c", requestedById: "c", acceptedAt: accepted },
      { userLowId: "a", userHighId: "d", requestedById: "d", acceptedAt: null },
      { userLowId: "a", userHighId: "e", requestedById: "a", acceptedAt: null },
    );
    ctx.gameServer.presenceOf.mockResolvedValue({ c: { status: "playing", gameId: "caro" } });
    expect(await ctx.service.list("a")).toEqual({
      friends: [
        { userId: "c", name: "Tên c", avatar: "cat", status: "playing", gameId: "caro" },
        { userId: "b", name: "Tên b", avatar: "cat", status: "offline", gameId: null },
      ],
      incoming: [{ userId: "d", name: "Tên d", avatar: "cat" }],
      outgoing: [{ userId: "e", name: "Tên e", avatar: "cat" }],
    });
  });

  it("still works while the game server is down", async () => {
    const down = new GameServerDownError();
    ctx.gameServer.presenceOf.mockRejectedValue(down);
    ctx.gameServer.notifyFriends.mockRejectedValue(down);
    await ctx.service.add("a", "b");
    await ctx.service.add("b", "a");
    expect((await ctx.service.list("a")).friends).toMatchObject([
      { userId: "b", status: "offline" },
    ]);
  });

  it("only invites accepted friends and explains why an invite failed", async () => {
    await expect(ctx.service.invite("a", "b", "room")).rejects.toThrow(NotFriendsError);
    await ctx.service.add("a", "b");
    await expect(ctx.service.invite("a", "b", "room")).rejects.toThrow(NotFriendsError);
    expect(ctx.gameServer.sendInvite).not.toHaveBeenCalled();
    await ctx.service.add("b", "a");

    await ctx.service.invite("a", "b", "room");
    expect(ctx.gameServer.sendInvite).toHaveBeenCalledWith(
      { userId: "a", name: "Tên a", avatar: "cat" },
      "b",
      "room",
    );
    ctx.gameServer.sendInvite.mockResolvedValueOnce("busy");
    await expect(ctx.service.invite("a", "b", "room")).rejects.toThrow(FriendInviteError);
    ctx.gameServer.sendInvite.mockResolvedValueOnce("roomNotFound");
    await expect(ctx.service.invite("a", "b", "room")).rejects.toThrow(RoomNotFoundError);
  });

  it("removes the relation from either side", async () => {
    await ctx.service.add("a", "b");
    expect(await ctx.service.remove("b", "a")).toBe(true);
    expect(ctx.rows).toEqual([]);
    expect(await ctx.service.remove("b", "a")).toBe(false);
  });
});
