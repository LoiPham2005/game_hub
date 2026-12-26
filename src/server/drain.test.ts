import { Client, type Room } from "@colyseus/sdk";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { CLOSE_UPDATED, type RoomSnapshot } from "@/games/protocol";
import { signInternal, signTicket } from "@/lib/game-ticket";

vi.mock("@/services/match.service", () => ({ matchService: { record: vi.fn() } }));
const countPlay = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("@/services/play-stats.service", () => ({ playStatsService: { record: countPlay } }));

const PORT = 26_568;
const BASE = `http://127.0.0.1:${PORT}`;

async function internal(path: string, body?: unknown) {
  return fetch(`${BASE}/internal${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${await signInternal()}`,
      "content-type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function openRoom(mode: "custom" | "solo") {
  const response = await internal("/rooms", { gameId: "caro", mode });
  return ((await response.json()) as { roomId: string }).roomId;
}

async function join(roomId: string, id: string) {
  const ticket = await signTicket({
    playerId: `guest:${id}`,
    userId: null,
    name: id,
    avatar: "cat",
  });
  const room: Room = await new Client(BASE).joinById(roomId, { ticket });
  room.reconnection.enabled = false;
  const player = {
    room,
    snapshot: undefined as RoomSnapshot | undefined,
    errors: [] as string[],
    closeCode: 0,
  };
  room.onMessage("room", (snapshot: RoomSnapshot) => (player.snapshot = snapshot));
  room.onMessage("error", ({ code }: { code: string }) => player.errors.push(code));
  room.onLeave((code) => (player.closeCode = code));
  await vi.waitFor(() => expect(player.snapshot).toBeDefined());
  return player;
}

let stop: () => Promise<void>;
beforeAll(async () => {
  const { startGameServer } = await import("./create-server");
  const server = await startGameServer(PORT);
  stop = () => server.gracefullyShutdown(false);
});
afterAll(() => stop());

it("lets the running game finish, refuses new ones, then closes every room", async () => {
  const { drain } = await import("./drain");
  const playing = await join(await openRoom("solo"), "an");
  await vi.waitFor(() => expect(playing.snapshot!.status).toBe("playing"));
  const waiting = await join(await openRoom("custom"), "binh");
  waiting.room.send("addBot", { seat: 1, level: "easy" });
  await vi.waitFor(() => expect(waiting.snapshot!.seats[1]).toBeTruthy());

  const drained = vi.fn();
  const done = drain(60_000).then(drained);
  await vi.waitFor(() => expect(playing.snapshot!.maintenanceMs).toBeGreaterThan(0));

  // Không mở phòng mới, không bắt đầu ván mới, không mời ai vào phòng chờ.
  expect((await internal("/rooms", { gameId: "caro", mode: "solo" })).status).toBe(503);
  waiting.room.send("start");
  await vi.waitFor(() => expect(waiting.errors).toEqual(["maintenance"]));

  // Ván đang chơi vẫn đi được, và rớt mạng vẫn vào lại được.
  const before = playing.snapshot!.game!.ply;
  await vi.waitFor(() => expect(playing.snapshot!.game!.turnSeat).toBe(0));
  playing.room.send("move", { ply: playing.snapshot!.game!.ply, move: { cell: 0 } });
  await playing.room.leave(false);
  const back = await join(playing.snapshot!.roomId, "an");
  expect(back.snapshot!.you.seat).toBe(0);
  expect(back.snapshot!.game!.ply).toBeGreaterThanOrEqual(before);
  expect(drained).not.toHaveBeenCalled();

  await back.room.leave();
  await done;
  expect(countPlay).toHaveBeenCalledWith(
    expect.objectContaining({ gameId: "caro", humans: 1, abandoned: true }),
  );
  await vi.waitFor(() => expect(waiting.closeCode).toBe(CLOSE_UPDATED));
});
