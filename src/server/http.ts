import { createEndpoint, createRouter, matchMaker, type IRoomCache } from "@colyseus/core";
import { ROOM_NAME, type LivePlay, type RoomListing } from "@/games/protocol";
import { verifyInternal } from "@/lib/game-ticket";
import { createRoomSchema, listRoomsSchema, type CreateRoomInput } from "@/schemas/game.schema";
import {
  notifyFriendsSchema,
  presenceQuerySchema,
  sendInviteSchema,
} from "@/schemas/friend.schema";
import { isDraining } from "./drain";
import type { RoomMetadata } from "./game-room";
import { notifyFriends, presenceOf, sendInvite } from "./presence-room";

/**
 * Route nội bộ, chỉ web gọi được (token ký bằng SESSION_SECRET). Trình duyệt và app đi qua
 * `/api/v1/games/*` của web, nơi đã có rate limit và định dạng lỗi chung.
 */
const denied = () => Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });

const isInternal = (headers: Headers | undefined) =>
  verifyInternal(headers?.get("authorization")?.replace(/^Bearer /i, ""));

async function openRooms(): Promise<{ roomId: string; metadata: RoomMetadata }[]> {
  const rooms = (await matchMaker.query({ name: ROOM_NAME })) as IRoomCache<RoomMetadata>[];
  return rooms.flatMap(({ roomId, metadata }) =>
    metadata?.visibility === "public" ? [{ roomId, metadata }] : [],
  );
}

const toListing = (roomId: string, metadata: RoomMetadata): RoomListing => {
  const { visibility: _v, mode: _m, userIds: _u, humans: _h, ...rest } = metadata;
  return { roomId, ...rest };
};

// Xếp hàng để hai người bấm "tìm người chơi" cùng lúc không mở ra hai phòng.
let quickQueue: Promise<unknown> = Promise.resolve();

async function findOrCreate(input: CreateRoomInput): Promise<string> {
  if (input.mode === "quick") {
    const sameOptions = (metadata: RoomMetadata) =>
      Object.entries(input.options).every(([key, value]) => metadata.options[key] === value);
    const waiting = (await openRooms()).find(
      ({ metadata }) =>
        metadata.mode === "quick" &&
        metadata.gameId === input.gameId &&
        metadata.status === "waiting" &&
        metadata.seated < metadata.capacity &&
        sameOptions(metadata),
    );
    if (waiting) return waiting.roomId;
  }
  return (await matchMaker.createRoom(ROOM_NAME, input)).roomId;
}

export const gameRoutes = createRouter({
  health: createEndpoint("/health", { method: "GET" }, () =>
    Promise.resolve(Response.json({ status: "ok" })),
  ),

  listRooms: createEndpoint(
    "/internal/rooms",
    { method: "GET", query: listRoomsSchema },
    async ({ headers, query }) => {
      if (!(await isInternal(headers))) return denied();
      const rooms: RoomListing[] = (await openRooms())
        .filter(({ metadata }) => !query.gameId || metadata.gameId === query.gameId)
        .map(({ roomId, metadata }) => toListing(roomId, metadata))
        // Sắp bảo trì thì phòng chờ không chơi được nữa, chỉ còn ván đang chơi để xem.
        .filter((room) => room.seated > 0 && (room.status === "playing" || !isDraining()))
        // Phòng còn chỗ lên trước.
        .sort((a, b) => Number(a.status === "playing") - Number(b.status === "playing"))
        .slice(0, 50);
      return Response.json({ rooms });
    },
  ),

  live: createEndpoint("/internal/live", { method: "GET" }, async ({ headers }) => {
    if (!(await isInternal(headers))) return denied();
    const rooms = (await matchMaker.query({ name: ROOM_NAME })) as IRoomCache<RoomMetadata>[];
    const playing = rooms.filter(({ metadata }) => metadata?.status === "playing");
    const live: LivePlay = {
      games: playing.length,
      players: playing.reduce((sum, { metadata }) => sum + metadata!.humans, 0),
    };
    return Response.json(live);
  }),

  findRoom: createEndpoint(
    "/internal/rooms/:roomId",
    { method: "GET" },
    async ({ headers, params }) => {
      if (!(await isInternal(headers))) return denied();
      const [room] = (await matchMaker.query({
        name: ROOM_NAME,
        roomId: params.roomId,
      })) as IRoomCache<RoomMetadata>[];
      return Response.json({
        room: room?.metadata ? toListing(room.roomId, room.metadata) : null,
      });
    },
  ),

  createRoom: createEndpoint(
    "/internal/rooms",
    { method: "POST", body: createRoomSchema },
    async ({ headers, body }) => {
      if (!(await isInternal(headers))) return denied();
      if (isDraining()) return Response.json({ error: "MAINTENANCE" }, { status: 503 });
      const task = quickQueue.then(() => findOrCreate(body));
      quickQueue = task.catch(() => undefined);
      return Response.json({ roomId: await task }, { status: 201 });
    },
  ),

  presence: createEndpoint(
    "/internal/presence",
    { method: "POST", body: presenceQuerySchema },
    async ({ headers, body }) => {
      if (!(await isInternal(headers))) return denied();
      return Response.json({ presence: await presenceOf(body.userIds) });
    },
  ),

  notifyFriends: createEndpoint(
    "/internal/friends/notify",
    { method: "POST", body: notifyFriendsSchema },
    async ({ headers, body }) => {
      if (!(await isInternal(headers))) return denied();
      notifyFriends(body.userId, { request: body.request });
      return Response.json({});
    },
  ),

  sendInvite: createEndpoint(
    "/internal/invites",
    { method: "POST", body: sendInviteSchema },
    async ({ headers, body }) => {
      if (!(await isInternal(headers))) return denied();
      return Response.json({ outcome: await sendInvite(body.from, body.toUserId, body.roomId) });
    },
  ),
});
