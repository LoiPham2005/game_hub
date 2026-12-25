import { Client, type Room } from "@colyseus/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { TienLenView } from "@/games/tienlen/game";
import type { CaroView } from "@/games/caro/game";
import { CLOSE_REPLACED, type RoomSnapshot } from "@/games/protocol";
import { signInternal, signTicket, type GamePlayer } from "@/lib/game-ticket";

const record = vi.hoisted(() => vi.fn());
vi.mock("@/services/match.service", () => ({ matchService: { record } }));

const PORT = 26_567;
const BASE = `http://127.0.0.1:${PORT}`;

const user = (id: string): GamePlayer => ({ playerId: `user:${id}`, userId: id, name: id });

class Player {
  snapshot!: RoomSnapshot;
  errors: string[] = [];
  closeCode: number | null = null;

  constructor(readonly room: Room) {
    room.reconnection.enabled = false;
    room.onMessage("room", (snapshot: RoomSnapshot) => (this.snapshot = snapshot));
    room.onMessage("error", ({ code }: { code: string }) => this.errors.push(code));
    room.onMessage("chat", () => undefined);
    room.onLeave((code) => (this.closeCode = code));
  }

  until(check: (snapshot: RoomSnapshot) => boolean, timeout = 4000) {
    return vi.waitFor(
      () => {
        if (!this.snapshot || !check(this.snapshot)) throw new Error("chưa đạt trạng thái chờ");
        return this.snapshot;
      },
      { timeout, interval: 10 },
    );
  }

  move(move: unknown) {
    this.room.send("move", { ply: this.snapshot.game!.ply, move });
  }
}

const joined: Player[] = [];

async function createRoom(body: Record<string, unknown>) {
  const response = await fetch(`${BASE}/internal/rooms`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${await signInternal()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { roomId: string }).roomId;
}

async function join(roomId: string, id: string) {
  const ticket = await signTicket(user(id));
  const player = new Player(await new Client(BASE).joinById(roomId, { ticket }));
  joined.push(player);
  await player.until(() => true);
  return player;
}

/** Hai người vào phòng caro và bắt đầu. */
async function startCaro() {
  const roomId = await createRoom({ gameId: "caro", mode: "custom" });
  const host = await join(roomId, "an");
  const guest = await join(roomId, "binh");
  guest.room.send("ready", { ready: true });
  await host.until((s) => s.seats[1]?.ready === true);
  host.room.send("start");
  await Promise.all([host, guest].map((p) => p.until((s) => s.status === "playing")));
  return { roomId, host, guest };
}

describe("game room", () => {
  let stop: () => Promise<void>;

  beforeAll(async () => {
    const { createGameServer } = await import("./create-server");
    const server = createGameServer();
    await server.listen(PORT);
    stop = () => server.gracefullyShutdown(false);
  });
  afterEach(async () => {
    for (const p of joined.splice(0)) if (p.closeCode === null) await p.room.leave();
    record.mockReset();
  });
  afterAll(() => stop());

  it("rejects internal routes without a signed token and joins without a ticket", async () => {
    expect((await fetch(`${BASE}/internal/rooms`)).status).toBe(401);
    const roomId = await createRoom({ gameId: "caro", mode: "custom" });
    await expect(new Client(BASE).joinById(roomId, { ticket: "bad" })).rejects.toThrow();
    const ticket = await signTicket(user("an"));
    await expect(
      new Client(BASE).create("game", { ticket, gameId: "caro", mode: "custom" }),
    ).rejects.toThrow();
  });

  it("only lets the host start, and only when everyone is ready", async () => {
    const roomId = await createRoom({ gameId: "caro", mode: "custom" });
    const host = await join(roomId, "an");
    host.room.send("start");
    await vi.waitFor(() => expect(host.errors).toEqual(["notEnoughPlayers"]));
    const guest = await join(roomId, "binh");
    guest.room.send("start");
    host.room.send("start");
    await vi.waitFor(() => {
      expect(guest.errors).toEqual(["notHost"]);
      expect(host.errors).toEqual(["notEnoughPlayers", "notReady"]);
    });
  });

  it("plays a rated caro game to the end and records it", async () => {
    record.mockResolvedValue([16, -16]);
    const { host, guest } = await startCaro();

    guest.move({ cell: 0 });
    await vi.waitFor(() => expect(guest.errors).toEqual(["notYourTurn"]));

    for (let i = 0; i < 5; i++) {
      host.move({ cell: i });
      if (i === 4) break;
      await guest.until((s) => s.game?.turnSeat === 1);
      guest.move({ cell: 30 + i });
      await host.until((s) => s.game?.turnSeat === 0);
    }
    const final = await guest.until((s) => s.result?.ratingDeltas[0] === 16);
    expect(final.result).toMatchObject({ places: [1, 2], reason: "finished" });
    expect((final.game!.view as CaroView).winLine).toEqual([0, 1, 2, 3, 4]);
    expect(record).toHaveBeenCalledOnce();
    expect(record.mock.calls[0]![0]).toMatchObject({
      gameId: "caro",
      players: [
        { userId: "an", place: 1 },
        { userId: "binh", place: 2 },
      ],
    });
  });

  it("gives the seat back on reload and closes the older tab", async () => {
    const { roomId, host } = await startCaro();
    host.move({ cell: 100 });
    const again = await join(roomId, "an");
    expect(again.snapshot).toMatchObject({ status: "playing", you: { seat: 0 } });
    expect((again.snapshot.game!.view as CaroView).cells[100]).toBe(0);
    await vi.waitFor(() => expect(host.closeCode).toBe(CLOSE_REPLACED));
  });

  it("keeps the seat of a dropped player but forfeits a player who leaves", async () => {
    const { roomId, host, guest } = await startCaro();
    void guest.room.leave(false);
    await host.until((s) => s.seats[1]?.connected === false && s.status === "playing");
    const back = await join(roomId, "binh");
    await host.until((s) => s.seats[1]?.connected === true);

    await back.room.leave(true);
    const final = await host.until((s) => s.status === "finished");
    expect(final.result).toMatchObject({
      places: [1, 2],
      reason: "forfeit",
      names: ["an", "binh"],
    });
    expect(final.seats[1]).toBeNull();
  });

  it("never sends another player's cards, and bots play on their own", async () => {
    const roomId = await createRoom({ gameId: "tienlen", mode: "solo", botLevel: "easy" });
    const player = await join(roomId, "an");
    const watcher = await join(roomId, "chi");
    const { hand, handCounts } = player.snapshot.game!.view as TienLenView;
    expect(handCounts).toHaveLength(4);
    expect(hand.length).toBeGreaterThan(0);

    const seen = watcher.snapshot;
    expect(seen.you.seat).toBeNull();
    expect((seen.game!.view as TienLenView).hand).toEqual([]);
    expect(JSON.stringify(seen)).not.toContain('"hands"');

    const first = player.snapshot.game!;
    if (first.turnSeat !== 0) {
      await player.until((s) => s.game!.ply > first.ply);
    }
  });

  it("matches two quick players into the same room", async () => {
    const [a, b] = await Promise.all([
      createRoom({ gameId: "caro", mode: "quick" }),
      createRoom({ gameId: "caro", mode: "quick" }),
    ]);
    expect(a).toBe(b);
    const first = await join(a, "an");
    await join(b, "binh");
    const full = await first.until((s) => s.seats.every(Boolean));
    expect(full.autoStartMs).toBeLessThanOrEqual(3000);
    await first.until((s) => s.status === "playing");
  });
});
