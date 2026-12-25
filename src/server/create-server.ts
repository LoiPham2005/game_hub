import { defineRoom, defineServer, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME } from "@/games/protocol";
import { GameRoom } from "./game-room";
import { gameRoutes } from "./http";

export function createGameServer() {
  // Tạo phòng phải đi qua web để kiểm tham số và giới hạn tần suất; ở đây chỉ cho VÀO phòng.
  matchMaker.controller.exposedMethods = ["joinById"];

  return defineServer({
    greet: false,
    transport: new WebSocketTransport({ maxPayload: 4 * 1024, pingInterval: 5_000 }),
    rooms: { [ROOM_NAME]: defineRoom(GameRoom) },
    routes: gameRoutes,
  });
}
