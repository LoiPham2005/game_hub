import { defineRoom, defineServer, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME } from "@/games/protocol";
import { GameRoom } from "./game-room";
import { gameRoutes } from "./http";
import { openPresenceRoom, PRESENCE_ROOM_NAME, PresenceRoom } from "./presence-room";

function createGameServer() {
  // Tạo phòng phải đi qua web để kiểm tham số và giới hạn tần suất; ở đây chỉ cho VÀO phòng.
  matchMaker.controller.exposedMethods = ["joinById"];

  return defineServer({
    greet: false,
    // `index.ts` tự bắt tín hiệu tắt để chờ ván đang chơi xong.
    gracefullyShutdown: false,
    transport: new WebSocketTransport({ maxPayload: 4 * 1024, pingInterval: 5_000 }),
    rooms: {
      [ROOM_NAME]: defineRoom(GameRoom),
      [PRESENCE_ROOM_NAME]: defineRoom(PresenceRoom),
    },
    routes: gameRoutes,
  });
}

export async function startGameServer(port: number) {
  const server = createGameServer();
  await server.listen(port);
  await openPresenceRoom();
  return server;
}
