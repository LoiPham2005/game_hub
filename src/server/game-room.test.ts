import { Client, type Room } from "@colyseus/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { chooseBilliardsMove } from "@/games/billiards/bot";
import type { BilliardsView } from "@/games/billiards/game";
import type { TienLenView } from "@/games/tienlen/game";
import type { BomberView } from "@/games/bomber/game";
import type { ArtilleryView } from "@/games/artillery/game";
import type { ColorView } from "@/games/colorcards/game";
import type { BauCuaView } from "@/games/baucua/game";
import type { BadmintonView } from "@/games/badminton/game";
import type { ClaypotView } from "@/games/claypot/game";
import type { FootballView } from "@/games/football/game";
import type { LotoView } from "@/games/loto/game";
import type { LotoState } from "@/games/loto/logic";
import type { BrawlView } from "@/games/brawl/game";
import { ammoOf } from "@/games/shootout/fighter";
import { readShootout, type ShootoutFrame } from "@/games/shootout/wire";
import type { Frame as ArcheryFrame } from "@/games/archery/logic";
import type { Frame as FishingFrame } from "@/games/fishing/logic";
import type { Frame as BlocksFrame } from "@/games/blocks/logic";
import type { Frame as ZombieFrame } from "@/games/zombie/logic";
import type { Frame as HuntFrame } from "@/games/prophunt/logic";
import { readTanks, type TanksFrame } from "@/games/tanks/wire";
import type { SnakeView } from "@/games/snake/game";
import type { RacingView } from "@/games/racing/game";
import type { CaroView } from "@/games/caro/game";
import { GAME_REGISTRY } from "@/games/registry";
import type { TycoonView } from "@/games/tycoon/logic";
import type { WerewolfView } from "@/games/werewolf/game";
import {
  CLOSE_REPLACED,
  PRESENCE_ROOM_ID,
  type ChatMessage,
  type PrankEvent,
  type RoomSnapshot,
} from "@/games/protocol";
import { signInternal, signTicket, type GamePlayer } from "@/lib/game-ticket";

const record = vi.hoisted(() => vi.fn());
vi.mock("@/services/match.service", () => ({ matchService: { record } }));
const countPlay = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("@/services/play-stats.service", () => ({ playStatsService: { record: countPlay } }));

const PORT = 26_567;
const BASE = `http://127.0.0.1:${PORT}`;

const user = (id: string): GamePlayer => ({
  playerId: `user:${id}`,
  userId: id,
  name: id,
  avatar: "cat",
});

class Player {
  snapshot!: RoomSnapshot;
  errors: string[] = [];
  heard: ChatMessage[] = [];
  pranks: PrankEvent[] = [];
  closeCode: number | null = null;

  constructor(readonly room: Room) {
    room.reconnection.enabled = false;
    room.onMessage("room", (snapshot: RoomSnapshot) => (this.snapshot = snapshot));
    room.onMessage("error", ({ code }: { code: string }) => this.errors.push(code));
    room.onMessage("chat", (message: ChatMessage) => this.heard.push(message));
    room.onMessage("prank", (prank: PrankEvent) => this.pranks.push(prank));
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

/** Hai người vào phòng và bắt đầu. */
async function startGame(gameId = "caro", options?: Record<string, string | number>) {
  const roomId = await createRoom({ gameId, mode: "custom", options });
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
    const { startGameServer } = await import("./create-server");
    const server = await startGameServer(PORT);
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

  it("finds a private room by id for its invite link, without listing it", async () => {
    const headers = { authorization: `Bearer ${await signInternal()}` };
    const read = async (path: string) =>
      (await (await fetch(`${BASE}/internal/rooms${path}`, { headers })).json()) as unknown;
    const roomId = await createRoom({ gameId: "ludo", mode: "custom", visibility: "private" });
    await join(roomId, "an");
    await vi.waitFor(async () =>
      expect(await read(`/${roomId}`)).toMatchObject({
        room: { roomId, gameId: "ludo", hostName: "an", seated: 1 },
      }),
    );
    expect(await read("")).toEqual({ rooms: [] });
    expect(await read("/missing")).toEqual({ room: null });
    expect((await fetch(`${BASE}/internal/rooms/${roomId}`)).status).toBe(401);
  });

  it("counts the rounds and people playing right now, without bots or waiting rooms", async () => {
    const live = async () => {
      const headers = { authorization: `Bearer ${await signInternal()}` };
      return (await fetch(`${BASE}/internal/live`, { headers })).json() as Promise<{
        games: number;
        players: number;
      }>;
    };
    const before = await live();
    const { host } = await startGame();
    await join(await createRoom({ gameId: "caro", mode: "solo" }), "chi");
    await join(await createRoom({ gameId: "caro", mode: "custom" }), "dung");
    await vi.waitFor(async () =>
      expect(await live()).toEqual({ games: before.games + 2, players: before.players + 3 }),
    );
    await host.room.leave();
    await vi.waitFor(async () =>
      expect(await live()).toEqual({ games: before.games + 1, players: before.players + 1 }),
    );
    expect((await fetch(`${BASE}/internal/live`)).status).toBe(401);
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
    const { host, guest } = await startGame();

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

  it("waits for the balls to stop before the next turn and the final result", async () => {
    record.mockResolvedValue([0, 0]);
    const { host, guest } = await startGame("billiards");
    const players = [host, guest];
    const over = (s: RoomSnapshot) => s.game!.turnSeat === null;
    while (!over(host.snapshot)) {
      const { game } = host.snapshot;
      const view = game!.view as BilliardsView;
      if (view.lastShot) {
        // Đồng hồ cộng thêm quãng bi lăn (trừ chút trễ của máy chạy test).
        expect(game!.turnMsLeft! - game!.turnMsTotal).toBeGreaterThan(view.lastShot.durationMs);
      }
      players[view.turn]!.move(chooseBilliardsMove(view, "medium", Math.random));
      await Promise.all(players.map((p) => p.until((s) => s.game!.ply > game!.ply)));
    }
    expect(host.snapshot).toMatchObject({ status: "playing", result: null });

    // Người thua thoát ngay lúc bi còn lăn: vẫn là thua đủ ván, không phải bỏ cuộc.
    const { winner } = host.snapshot.game!.view as BilliardsView;
    await players[1 - winner!]!.room.leave(true);
    const final = await players[winner!]!.until((s) => s.status === "finished");
    expect(final.result).toMatchObject({ reason: "finished" });
    expect(final.result!.places[winner!]).toBe(1);
  }, 20_000);

  it("shows pranks to the whole room, but not too many at once", async () => {
    const { host, guest } = await startGame();
    host.room.send("prank", { type: "throw", item: "tomato", seat: 1 });
    guest.room.send("prank", { type: "face", face: "tongue" });
    await vi.waitFor(() => {
      for (const player of [host, guest]) {
        expect(player.pranks).toContainEqual(
          expect.objectContaining({ type: "throw", item: "tomato", from: 0, to: 1 }),
        );
        expect(player.pranks).toContainEqual(
          expect.objectContaining({ type: "face", face: "tongue", from: 1 }),
        );
      }
    });
    host.room.send("prank", { type: "throw", item: "egg", seat: 0 });
    await vi.waitFor(() => expect(host.errors).toEqual(["invalidMove"]));
    for (let i = 0; i < 9; i++) host.room.send("prank", { type: "face", face: "laugh" });
    await vi.waitFor(() => expect(host.errors).toContain("prankTooFast"));
  });

  it("runs a werewolf night with private chat, and lets the dead leave freely", async () => {
    const roomId = await createRoom({ gameId: "werewolf", mode: "custom", capacity: 5 });
    const players: Player[] = [];
    for (const id of ["an", "binh", "chi", "dung", "em"]) players.push(await join(roomId, id));
    for (const player of players.slice(1)) player.room.send("ready", { ready: true });
    await players[0]!.until((s) => s.seats.every((seat, i) => i === 0 || seat?.ready));
    players[0]!.room.send("start");
    await Promise.all(players.map((p) => p.until((s) => s.status === "playing")));

    const viewOf = (player: Player) => player.snapshot.game!.view as WerewolfView;
    const inPhase = (phase: string) => (s: RoomSnapshot) =>
      (s.game!.view as WerewolfView).phase === phase;
    for (const player of players) player.move({ type: "ready" });
    await Promise.all(players.map((p) => p.until(inPhase("night"), 8_000)));

    // Mỗi người chỉ thấy vai của mình.
    const wolf = players.find((p) => viewOf(p).role === "wolf")!;
    const others = players.filter((p) => p !== wolf);
    for (const player of players) {
      expect(viewOf(player).players.filter(({ role }) => role !== null)).toHaveLength(1);
    }
    wolf.room.send("chat", { text: "đói quá" });
    others[0]!.room.send("chat", { text: "có ai không" });
    await vi.waitFor(() => {
      expect(wolf.heard.map(({ channel }) => channel)).toEqual(["wolves"]);
      expect(others[0]!.errors).toEqual(["chatSilent"]);
    });
    expect(others.flatMap((p) => p.heard)).toEqual([]);

    const victim = others.find((p) => viewOf(p).role === "villager")!;
    wolf.move({ type: "pick", target: victim.snapshot.you.seat });
    for (const player of others) {
      const { role } = viewOf(player);
      if (role === "seer") player.move({ type: "pick", target: wolf.snapshot.you.seat });
      if (role === "guard") player.move({ type: "pick", target: player.snapshot.you.seat });
    }
    await Promise.all(players.map((p) => p.until(inPhase("dawn"), 12_000)));
    const seat = victim.snapshot.you.seat!;
    expect(viewOf(wolf).news).toMatchObject([{ seat, cause: "bite" }]);
    expect(victim.snapshot.seats[seat]!.out).toBe(true);

    victim.room.send("prank", { type: "face", face: "cry" });
    await vi.waitFor(() => expect(victim.errors).toContain("prankFromGrave"));
    await victim.room.leave(true);
    const after = await wolf.until((s) => s.seats[seat]?.connected === false);
    expect(after.status).toBe("playing");
    expect(after.seats[seat]!.forfeited).toBe(false);
  }, 30_000);

  it("lets only the host choose the werewolf roles, and blocks a deck that does not fit", async () => {
    const roomId = await createRoom({ gameId: "werewolf", mode: "custom", capacity: 6 });
    const players: Player[] = [];
    for (const id of ["an", "binh", "chi", "dung", "em"]) players.push(await join(roomId, id));
    const [host, guest] = players as [Player, Player];
    expect((await host.until((s) => s.seats.filter(Boolean).length === 5)).options).toMatchObject({
      roles: "balanced",
    });
    guest.room.send("options", { roles: "wolf.girl" });
    host.room.send("options", { roles: "wolf.dragon" });
    await vi.waitFor(() => {
      expect(guest.errors).toContain("notHost");
      expect(host.errors).toContain("invalidMove");
    });
    host.room.send("options", { roles: "wolf.shadow.seer" });
    await guest.until((s) => s.options.roles === "wolf.shadow.seer");
    for (const player of players.slice(1)) player.room.send("ready", { ready: true });
    await host.until((s) => s.seats.every((seat, i) => i === 0 || !seat || seat.ready));
    host.room.send("start");
    await vi.waitFor(() => expect(host.errors).toContain("badDeck"));

    host.room.send("options", { roles: "shadow.girl" });
    await host.until((s) => s.options.roles === "shadow.girl");
    host.room.send("start");
    const started = await guest.until((s) => s.status === "playing");
    expect((started.game!.view as WerewolfView).deck).toEqual([
      "shadow",
      "girl",
      "villager",
      "villager",
      "villager",
    ]);
    expect(started.options.discussSeconds).toBe(90);
    host.room.send("options", { roles: "balanced" });
    await vi.waitFor(() => expect(host.errors).toContain("gameInProgress"));
  }, 15_000);

  it("runs a bomb game live, and plays for whoever drops", async () => {
    const { host, guest } = await startGame("bomber");
    const frames: BomberView[] = [];
    host.room.onMessage("frame", (view: BomberView) => frames.push(view));
    const latest = () => frames.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });

    // Trong lúc đếm ngược chưa ai được đi.
    await reach(() => latest().tick < 0, 1_000);
    await reach(() => latest().tick >= 0, 5_000);
    const [startX] = [latest().players[0]!.x];
    const dir = startX === 0 ? 1 : 3;
    for (let seq = 1; seq <= 4; seq++) host.move({ seq, dir, bomb: false, ticks: 1 });
    await reach(() => latest().players[0]!.ack === 4, 1_000);
    expect(Math.abs(latest().players[0]!.x - startX)).toBe(80);
    host.move({ seq: 5, dir: 9, bomb: false, ticks: 1 });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    // Rớt mạng thì máy chơi hộ, ván vẫn chạy.
    const before = latest().players[1]!.ack;
    guest.room.connection.close();
    await reach(() => latest().players[1]!.moving || latest().bombs.length > 0, 5_000);
    expect(latest().players[1]!.ack).toBeGreaterThanOrEqual(before);

    // Đứng trên bom của mình cho nổ: bị loại, ván xong, mọi người thấy kết quả.
    host.move({ seq: 6, dir: null, bomb: true, ticks: 1 });
    const done = await host.until((s) => s.status === "finished", 12_000);
    expect(done.result?.places).toHaveLength(2);
    expect(done.game?.view).toMatchObject({ overAt: expect.any(Number) as number });
  }, 25_000);

  it("races live, keeps places, and a bot takes the wheel of whoever drops", async () => {
    const { host, guest } = await startGame("racing");
    const frames: RacingView[] = [];
    host.room.onMessage("frame", (view: RacingView) => frames.push(view));
    const latest = () => frames.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });

    // Đèn chưa xanh thì ga cũng không chạy.
    const gas = { steer: 0, gas: 1, drift: false, use: false };
    host.move({ seq: 1, ...gas });
    await reach(() => latest().tick >= 0, 7_000);
    const [start, idle] = latest().cars.map(({ progress }) => progress);
    expect(latest().cars[0]!.ack).toBe(0);
    for (let seq = 2; seq <= 11; seq++) host.move({ seq, ...gas });
    await reach(() => latest().cars[0]!.ack === 11, 2_000);
    expect(latest().cars[0]!.progress).toBeGreaterThan(start! + 1);
    expect(latest().cars[1]!.progress).toBeCloseTo(idle!, 1);
    expect(latest().cars[0]).not.toHaveProperty("queue");
    host.move({ seq: 12, ...gas, steer: 4 });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    guest.room.connection.close();
    await reach(() => latest().cars[1]!.progress > idle! + 10, 6_000);
  }, 20_000);

  it("runs a snake field live, steers on command, and a bot steers for whoever drops", async () => {
    const { host, guest } = await startGame("snake");
    const frames: SnakeView[] = [];
    host.room.onMessage("frame", (view: SnakeView) => frames.push(view));
    const latest = () => frames.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });

    // Trong lúc đếm ngược chưa ai được đi.
    await reach(() => latest().tick < 0, 1_000);
    const start = latest().snakes[0]!.at;
    host.move({ seq: 1, aim: 0, boost: false });
    await reach(() => latest().tick >= 1, 5_000);
    expect(latest().snakes[0]!.ack).toBe(0);
    const aim = start[2] / 1000 + 1.5;
    for (let seq = 2; seq <= 5; seq++) host.move({ seq, aim, boost: false });
    await reach(() => latest().snakes[0]!.ack === 5, 2_000);
    expect(latest().snakes[0]!.at).not.toEqual(start);
    expect(latest().snakes[0]).not.toHaveProperty("queue");
    host.move({ seq: 6, aim: 99, boost: false });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    const before = latest().snakes[1]!.ack;
    guest.room.connection.close();
    await reach(() => latest().snakes[1]!.ack > before + 5, 6_000);
  }, 20_000);

  it("keeps the yard hidden from the blindfolded player, and a bot walks when they drop", async () => {
    const { host, guest } = await startGame("claypot");
    const players = [host, guest];
    const frames: ClaypotView[][] = [[], []];
    players.forEach(({ room }, seat) =>
      room.onMessage("frame", (view: ClaypotView) => frames[seat]!.push(view)),
    );
    const latest = (seat: number) => frames[seat]!.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.every((list) => list.length > 0) && check()).toBe(true), {
        timeout,
        interval: 20,
      });

    await reach(() => latest(0).stage === "ready", 1_000);
    const { striker } = latest(0);
    const caller = 1 - striker;
    expect(latest(striker).pots.every(({ kind }) => kind === null)).toBe(true);
    expect(latest(caller).pots.filter(({ kind }) => kind === "gold")).toHaveLength(1);

    await reach(() => players.every((_, seat) => latest(seat).stage === "walk"), 8_000);
    expect(latest(striker)).toMatchObject({ isBlind: true, pots: [], roles: [null, null] });
    expect(latest(striker).pose).toEqual({ x: 0, z: 0, heading: 0 });
    expect(latest(caller).pose.z).toBeGreaterThan(4);
    expect(latest(caller).roles[caller]).toMatch(/^(friend|foe)$/);

    players[caller]!.move({ type: "call", word: "left" });
    await reach(() => latest(striker).calls.some(({ word }) => word === "left"), 1_000);
    players[striker]!.move({ type: "steer", turn: -1, walk: 0 });
    await reach(() => latest(striker).pose.heading < -0.2, 1_000);
    players[striker]!.move({ type: "steer", turn: 0, walk: 0 });
    players[striker]!.move({ type: "steer", turn: 5, walk: 0 });
    await vi.waitFor(() => expect(players[striker]!.errors).toContain("invalidMove"));

    const { pose } = latest(caller);
    players[striker]!.room.connection.close();
    await vi.waitFor(() => expect(latest(caller).pose).not.toEqual(pose), { timeout: 8_000 });
  }, 25_000);

  it("runs a football match live, hides command queues, and a bot plays for whoever drops", async () => {
    const { host, guest } = await startGame("football");
    const frames: FootballView[] = [];
    host.room.onMessage("frame", (view: FootballView) => frames.push(view));
    const latest = () => frames.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });
    const still = { x: 0, z: 0, sprint: false, pass: false, shoot: false };

    await reach(() => latest().stage === "play", 9_000);
    const mine = () => latest().runners[latest().seats[0]!.runner]!;
    const start = mine().z;
    for (let seq = 1; seq <= 8; seq++) host.move({ ...still, seq, z: 1 });
    await reach(() => latest().seats[0]!.ack === 8, 2_000);
    expect(mine().z).toBeGreaterThan(start);
    expect(latest().seats[0]).not.toHaveProperty("queue");
    host.move({ ...still, seq: 9, x: 7 });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    const before = latest().seats[1]!.ack;
    guest.room.connection.close();
    await reach(() => latest().seats[1]!.ack > before + 5, 6_000);
  }, 25_000);

  it("runs a badminton match live: serve on command, and a bot plays for whoever drops", async () => {
    const { host, guest } = await startGame("badminton");
    const players = [host, guest];
    const frames: BadmintonView[] = [];
    host.room.onMessage("frame", (view: BadmintonView) => frames.push(view));
    const latest = () => frames.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });

    await reach(() => latest().stage === "serve", 7_000);
    const { server } = latest();
    const receiver = 1 - server;
    players[server]!.move({ seq: 1, x: 0, z: 0, shot: "clear" });
    await reach(() => latest().stage === "rally", 2_000);
    expect(latest().turn).toBe(receiver);
    expect(latest().seats[server]).toEqual({ ack: 1 });
    players[server]!.move({ seq: 2, x: 0, z: 0, shot: "spin" });
    await vi.waitFor(() => expect(players[server]!.errors).toContain("invalidMove"));

    guest.room.connection.close();
    const before = latest().seats[1]!.ack;
    await reach(() => latest().seats[1]!.ack > before + 5, 12_000);
  }, 30_000);

  it("runs a shootout live: move and fire on command, and a bot plays for whoever drops", async () => {
    const { host, guest } = await startGame("shootout");
    const frames: ShootoutFrame[] = [];
    host.room.onMessage("frame", (frame: ShootoutFrame) => frames.push(frame));
    const latest = () => readShootout(frames.at(-1)!);
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });

    await reach(() => latest().stage === "play", 7_000);
    const start = latest().soldiers[0]!.body;
    const still = {
      at: latest().tick,
      x: 0,
      y: 0,
      yaw: start.yaw,
      pitch: 0,
      fire: false,
      aim: false,
      sprint: false,
      jump: false,
      roll: false,
      reload: false,
      grenade: false,
      swap: false,
      take: false,
    };
    for (let seq = 1; seq <= 8; seq++) host.move({ ...still, seq, y: 1, fire: true });
    await reach(() => latest().acks[0] === 8, 2_000);
    const { body } = latest().soldiers[0]!;
    expect(Math.hypot(body.x - start.x, body.z - start.z)).toBeGreaterThan(0.5);
    expect(ammoOf(body)).toBeLessThan(ammoOf(start));
    expect(frames.at(-1)).not.toHaveProperty("history");
    host.move({ ...still, seq: 9, x: 7 });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    const before = latest().acks[1]!;
    guest.room.connection.close();
    await reach(() => latest().acks[1]! > before + 5, 12_000);
  }, 30_000);

  it("broadcasts the cast without revealing the bite clock", async () => {
    const { host, guest } = await startGame("fishing", { water: "reef", duration: 150 });
    const frames: FishingFrame[] = [];
    guest.room.onMessage("frame", (f: FishingFrame) => frames.push(f));
    await vi.waitFor(() => expect(frames.at(-1)?.time).toBeGreaterThanOrEqual(0), {
      timeout: 5500,
    });
    host.move({ cast: 3 });
    await vi.waitFor(() => expect(frames.at(-1)?.players[0]?.phase).toBe("wait"));
    expect(frames.at(-1)).toMatchObject({ reef: true, end: 3000 });
    expect(frames.at(-1)).not.toHaveProperty("bites");
  }, 10000);
  it("synchronizes a single draw and release in the archery room", async () => {
    const { host, guest } = await startGame("archery");
    const frames: ArcheryFrame[] = [];
    guest.room.onMessage("frame", (f: ArcheryFrame) => frames.push(f));
    await vi.waitFor(() => expect(frames.at(-1)?.time).toBeGreaterThanOrEqual(0), {
      timeout: 5500,
    });
    for (const action of ["draw", "release"]) host.move({ round: 1, action, x: 0, y: 0.8 });
    await vi.waitFor(() => expect(frames.at(-1)?.players[0]?.history).toHaveLength(1), {
      timeout: 2500,
    });
    expect(frames.at(-1)?.players[1]?.shot).toBeNull();
  }, 10000);
  it("shows the opponent's well but never exposes future bags", async () => {
    const { host, guest } = await startGame("blocks", { pace: "blitz" });
    const frames: BlocksFrame[] = [];
    guest.room.onMessage("frame", (f: BlocksFrame) => frames.push(f));
    await vi.waitFor(() => expect(frames.at(-1)?.time).toBeGreaterThanOrEqual(0), {
      timeout: 5500,
    });
    host.move({ action: "drop" });
    await vi.waitFor(() => expect(frames.at(-1)?.players[0]?.score).toBe(5));
    expect(frames.at(-1)).not.toHaveProperty("stock");
    expect(frames.at(-1)?.players[0]?.next).toHaveLength(3);
  }, 10000);

  it("synchronizes weapons and movement across a zombie squad", async () => {
    const { host, guest } = await startGame("zombie");
    const frames: ZombieFrame[] = [];
    guest.room.onMessage("frame", (f: ZombieFrame) => frames.push(f));
    host.move({ x: 1, z: 0, action: "switch" });
    await vi.waitFor(() => expect(frames.at(-1)?.players[0]?.gun).toBe(1), { timeout: 2500 });
    expect(frames.at(-1)!.players[0]!.x).toBeGreaterThan(0);
    expect(frames.at(-1)!.waves).toBe(5);
  });

  it("sends a private market to the hider and blinds the hunter", async () => {
    const { host, guest } = await startGame("prophunt");
    const hidden: HuntFrame[] = [],
      blind: HuntFrame[] = [];
    host.room.onMessage("frame", (f: HuntFrame) => hidden.push(f));
    guest.room.onMessage("frame", (f: HuntFrame) => blind.push(f));
    await vi.waitFor(() => expect(hidden.length && blind.length).toBeTruthy());
    expect(hidden[0]!.board).toHaveLength(165);
    expect(blind[0]!.board).toEqual([]);
    host.move({ action: "main" });
    await vi.waitFor(() => expect(hidden.at(-1)!.me!.form).not.toBe(hidden[0]!.me!.form));
    expect(blind.at(-1)!.allies).toEqual([]);
  });

  it("holds a tank base together: a deserter loses alone and the match goes on", async () => {
    const { host, guest } = await startGame("tanks", { mode: "defend", minutes: 2 });
    const frames: TanksFrame[] = [];
    host.room.onMessage("frame", (frame: TanksFrame) => frames.push(frame));
    const latest = () => readTanks(frames.at(-1)!);
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });

    host.move({ type: "pick", kind: "scout" });
    guest.move({ type: "pick", kind: "heavy" });
    await reach(() => latest().stage === "play", 7_000);
    const start = latest().players[0]!.tank;
    expect(start.kind).toBe("scout");
    const still = { type: "drive", x: 0, z: 0, aim: 0, fire: false, skill: false };
    for (let seq = 1; seq <= 8; seq++) host.move({ ...still, seq, z: -1, fire: true });
    await reach(() => latest().acks[0] === 8, 2_000);
    const { tank } = latest().players[0]!;
    expect(Math.hypot(tank.x - start.x, tank.z - start.z)).toBeGreaterThan(0.5);
    expect(tank.reload).toBeGreaterThan(0);
    host.move({ ...still, seq: 9, x: 7 });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    // Đồng đội bỏ về thì máy lái thay, ván không kết thúc như đấu tay đôi.
    const before = latest().acks[1]!;
    await guest.room.leave();
    await reach(() => latest().acks[1]! > before + 5, 6_000);
    expect(host.snapshot).toMatchObject({ status: "playing", result: null });
    expect(host.snapshot.seats[1]).toMatchObject({ forfeited: true });
  }, 30_000);

  it("runs a brawl live: pick, fight on command, and a bot fights for whoever drops", async () => {
    const { host, guest } = await startGame("brawl");
    const frames: BrawlView[] = [];
    host.room.onMessage("frame", (view: BrawlView) => frames.push(view));
    const latest = () => frames.at(-1)!;
    const reach = (check: () => boolean, timeout: number) =>
      vi.waitFor(() => expect(frames.length > 0 && check()).toBe(true), { timeout, interval: 20 });
    const still = { type: "control", x: 0, up: false, down: false, block: false } as const;

    host.move({ type: "pick", fighter: "tiger" });
    guest.move({ type: "pick", fighter: "crane" });
    await reach(() => latest().phase === "intro", 1_000);
    expect(latest().picks).toEqual(["tiger", "crane"]);
    await reach(() => latest().phase === "fight", 5_000);
    const start = latest().fighters[0]!.x;
    for (let seq = 1; seq <= 5; seq++) host.move({ ...still, seq, x: 1, press: null, dash: 0 });
    await reach(() => latest().acks[0] === 5, 2_000);
    expect(latest().fighters[0]!.x).toBeGreaterThan(start);
    expect(latest()).not.toHaveProperty("controls");
    host.move({ ...still, seq: 6, x: 9, press: null, dash: 0 });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    const before = latest().acks[1]!;
    guest.room.connection.close();
    await reach(() => latest().acks[1]! > before + 5, 6_000);
  }, 20_000);

  it("plays an artillery shot out on the server and waits for the replay before the next turn", async () => {
    const { host, guest } = await startGame("artillery");
    const { snapshot } = host;
    const before = snapshot.game!.view as ArtilleryView;
    const { x } = before.players[0]!;
    guest.move({ x, angle: 90, power: 50, weapon: "shell" });
    await vi.waitFor(() => expect(guest.errors).toContain("notYourTurn"));
    host.move({ x, angle: 60, power: 101, weapon: "shell" });
    host.move({ x, angle: 60, power: 60, weapon: "storm" });
    await vi.waitFor(() => expect(host.errors).toEqual(["invalidMove", "invalidMove"]));

    host.move({ x: x + 20, angle: 80, power: 30, weapon: "triple" });
    const shot = await guest.until((s) => s.game!.ply > snapshot.game!.ply);
    const view = shot.game!.view as ArtilleryView;
    expect(view).toMatchObject({ seq: 1, show: { seat: 0, weapon: "triple" } });
    expect(view.show!.shells).toHaveLength(3);
    expect(shot.game!.turnMsLeft).toBeGreaterThan(30_000);
  });

  it("deals color cards face down for everyone else, and passes the turn after a draw", async () => {
    const { host, guest } = await startGame("colorcards");
    const mine = host.snapshot.game!.view as ColorView;
    const theirs = guest.snapshot.game!.view as ColorView;
    expect(mine.hand).toHaveLength(7);
    expect(theirs.hand).toHaveLength(7);
    expect(mine.hand.filter((card) => theirs.hand.includes(card))).toEqual([]);
    for (const { snapshot } of [host, guest]) {
      expect(snapshot.game!.view).not.toHaveProperty("hands");
      expect(snapshot.game!.view).not.toHaveProperty("pile");
      expect((snapshot.game!.view as ColorView).revealed).toBeNull();
    }
    const { ply } = host.snapshot.game!;
    host.move({ type: "draw" });
    const seen = (await guest.until((s) => s.game!.ply > ply)).game!.view as ColorView;
    expect(seen.handCounts).toEqual([8, 7]);
    expect(seen.drawn).toBeNull();
    expect(seen.hand).toEqual(theirs.hand);
  });

  it("hides the bầu cua dice under the bowl, and shows a peeked die to its owner only", async () => {
    const { host, guest } = await startGame("baucua");
    const viewOf = (player: Player) => player.snapshot.game!.view as BauCuaView;
    await host.until((s) => (s.game!.view as BauCuaView).stage === "bet", 6_000);
    host.move({ type: "peek" });
    await guest.until((s) => (s.game!.view as BauCuaView).peeked[0] !== null);
    await host.until((s) => (s.game!.view as BauCuaView).secret !== null);
    const { secret } = viewOf(host);
    expect(viewOf(host).dice).toBeNull();
    expect(viewOf(guest)).toMatchObject({ dice: null, secret: null });

    const bets = [0, 0, 0, 0, 0, 0].with(secret!, 50);
    host.move({ type: "bet", bets, done: true });
    // Nước mang ply cũ vẫn được nhận, vì cả bàn đặt cùng lúc.
    guest.room.send("move", { ply: 0, move: { type: "bet", bets, done: true } });
    const opened = await guest.until((s) => (s.game!.view as BauCuaView).dice !== null, 8_000);
    const view = opened.game!.view as BauCuaView;
    expect(view.dice).toContain(secret);
    expect(view.gains[0]).toBeGreaterThanOrEqual(50);
    expect(view.gains[1]).toBe(view.gains[0]);
  }, 25_000);

  it("never sends the loto bag, and still takes a mark for a number called earlier", async () => {
    const { createState } = GAME_REGISTRY.loto;
    // Ba số đầu đều nằm trong tờ số 0, để khỏi phải chờ may.
    const rig = vi.spyOn(GAME_REGISTRY.loto, "createState").mockImplementation((input) => {
      const state = createState(input) as LotoState;
      const first = state.sheets[0]!.filter(Boolean).slice(0, 3);
      return { ...state, bag: [...first, ...state.bag.filter((n) => !first.includes(n))] };
    });
    const { host, guest } = await startGame("loto");
    rig.mockRestore();
    expect(JSON.stringify([host.snapshot, guest.snapshot])).not.toContain('"bag"');
    host.move({ type: "pick", sheet: 0 });
    await guest.until((s) => (s.game!.view as LotoView).picks[0] === 0);
    guest.move({ type: "pick", sheet: 0 });
    await vi.waitFor(() => expect(guest.errors).toContain("sheetTaken"));
    guest.move({ type: "pick", sheet: 1 });

    const called = await host.until((s) => (s.game!.view as LotoView).called.length > 0, 15_000);
    const [number] = (called.game!.view as LotoView).called;
    guest.room.send("move", { ply: 0, move: { type: "claim" } });
    await vi.waitFor(() => expect(guest.errors).toContain("invalidMove"));
    host.room.send("move", { ply: 0, move: { type: "mark", number } });
    await guest.until((s) => (s.game!.view as LotoView).marks[0]!.includes(number!));
  }, 30_000);

  it("keeps the tycoon deck secret, and stops once every human is out", async () => {
    const { host, guest } = await startGame("tycoon");
    const { snapshot } = host;
    expect(snapshot.game!.turnSeat).toBe(0);
    expect(JSON.stringify([snapshot, guest.snapshot])).not.toContain("deck");
    guest.move({ type: "roll" });
    await vi.waitFor(() => expect(guest.errors).toContain("notYourTurn"));
    host.move({ type: "sell", tiles: [1] });
    await vi.waitFor(() => expect(host.errors).toContain("invalidMove"));

    host.move({ type: "roll" });
    const rolled = await guest.until((s) => s.game!.ply > snapshot.game!.ply);
    const view = rolled.game!.view as TycoonView;
    expect(view.events[0]).toMatchObject({ type: "roll", seat: 0 });
    // Người tới lượt có đủ 20 giây tính từ lúc chiếu xong nước vừa rồi.
    expect(rolled.game!.turnMsLeft).toBeGreaterThan(20_000);

    const out = vi.spyOn(GAME_REGISTRY.tycoon, "isOut").mockReturnValue(true);
    const mover = [host, guest][rolled.game!.turnSeat!]!;
    mover.move(view.phase === "buy" ? { type: "skip" } : { type: "roll" });
    const done = await host.until((s) => s.status === "finished", 15_000);
    out.mockRestore();
    expect(done.result?.reason).toBe("finished");
  }, 25_000);

  it("keeps a room score by player across rounds, seats and reloads", async () => {
    record.mockResolvedValue([0, 0]);
    const { roomId, host, guest } = await startGame();
    const scores = (s: RoomSnapshot) =>
      Object.fromEntries(s.seats.flatMap((p) => (p ? [[p.name, [p.wins, p.streak]]] : [])));
    /** `winner` đi năm quân thẳng hàng, người kia đi rải rác. */
    const playRound = async (players: Player[], winner: string) => {
      const start = players[0]!.snapshot.game!.ply;
      for (let ply = start; players[0]!.snapshot.status === "playing"; ply++) {
        const seat = players[0]!.snapshot.game!.turnSeat!;
        const mover = players.find((p) => p.snapshot.you.seat === seat)!;
        const turn = Math.floor((ply - start) / 2);
        const winning = mover.snapshot.you.playerId === `user:${winner}`;
        mover.move({ cell: winning ? turn : 100 + turn * 2 });
        await Promise.all(players.map((p) => p.until((s) => s.game!.ply > ply)));
      }
    };
    const rematch = async (players: Player[]) => {
      const [first, second] = players as [Player, Player];
      second.room.send("ready", { ready: true });
      await first.until((s) => s.seats.every((seat) => seat?.ready || seat?.name === "an"));
      first.room.send("start");
      await Promise.all(players.map((p) => p.until((s) => s.status === "playing")));
    };

    expect(scores(host.snapshot)).toEqual({ an: [0, 0], binh: [0, 0] });
    await playRound([host, guest], "an");
    expect(scores(host.snapshot)).toEqual({ an: [1, 1], binh: [0, 0] });
    await rematch([host, guest]);
    await playRound([host, guest], "an");
    expect(scores(guest.snapshot)).toEqual({ an: [2, 2], binh: [0, 0] });

    // Rời phòng rồi vào lại: tỉ số vẫn còn, ván sau thắng thì cắt chuỗi của người kia.
    await guest.room.leave(true);
    await host.until((s) => s.seats[1] === null);
    const back = await join(roomId, "binh");
    await rematch([host, back]);
    await playRound([host, back], "binh");
    expect(scores(host.snapshot)).toEqual({ an: [2, 0], binh: [1, 1] });

    // Bỏ cuộc cũng là thua.
    await rematch([host, back]);
    await back.room.leave(true);
    expect(scores(await host.until((s) => s.status === "finished"))).toEqual({ an: [3, 1] });
  });

  it("starts a replacement bot from zero", async () => {
    const roomId = await createRoom({ gameId: "caro", mode: "solo", botLevel: "easy" });
    const player = await join(roomId, "an");
    const watcher = await join(roomId, "chi");
    await player.room.leave(true);
    const lost = await watcher.until((s) => s.status === "finished");
    expect(lost.seats.find((seat) => seat?.isBot)).toMatchObject({ wins: 1, streak: 1 });

    const again = await join(roomId, "an");
    const seats = again.snapshot.seats;
    again.room.send("removeSeat", { seat: seats.findIndex((seat) => seat?.isBot) });
    const empty = await again.until((s) => s.seats.includes(null));
    again.room.send("addBot", { seat: empty.seats.indexOf(null), level: "hard" });
    const full = await again.until((s) => !s.seats.includes(null));
    expect(full.seats.find((seat) => seat?.isBot)).toMatchObject({ wins: 0, streak: 0 });
  });

  describe("presence", () => {
    async function internal<T>(path: string, body: unknown) {
      const response = await fetch(`${BASE}/internal${path}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${await signInternal()}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
      return (await response.json()) as T;
    }
    const statusOf = async (id: string) =>
      (await internal<{ presence: Record<string, unknown> }>("/presence", { userIds: [id] }))
        .presence[id];
    async function goOnline(id: string) {
      const room = await new Client(BASE).joinById(PRESENCE_ROOM_ID, {
        ticket: await signTicket(user(id)),
      });
      room.reconnection.enabled = false;
      const messages: [string, unknown][] = [];
      room.onMessage("invite", (data) => messages.push(["invite", data]));
      room.onMessage("friends", (data) => messages.push(["friends", data]));
      return { room, messages };
    }
    const inviteTo = async (from: string, toUserId: string, roomId: string) =>
      (
        await internal<{ outcome: string }>("/invites", {
          from: { userId: from, name: from, avatar: "cat" },
          toUserId,
          roomId,
        })
      ).outcome;

    it("is for accounts only, and its routes need the internal token", async () => {
      const guest = { playerId: "guest:1", userId: null, name: "Khách", avatar: "dog" as const };
      await expect(
        new Client(BASE).joinById(PRESENCE_ROOM_ID, { ticket: await signTicket(guest) }),
      ).rejects.toThrow();
      for (const path of ["presence", "invites", "friends/notify"]) {
        const body = { userIds: [], userId: "a", request: null, toUserId: "a", roomId: "a" };
        const response = await fetch(`${BASE}/internal/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...body, from: { userId: "a", name: "a", avatar: "cat" } }),
        });
        expect(response.status).toBe(401);
      }
    });

    it("tells who is online or playing, across several tabs", async () => {
      expect(await statusOf("binh")).toEqual({ status: "offline", gameId: null });
      const [first, second] = [await goOnline("binh"), await goOnline("binh")];
      await first.room.leave();
      expect(await statusOf("binh")).toEqual({ status: "online", gameId: null });
      const { guest } = await startGame();
      await vi.waitFor(async () =>
        expect(await statusOf("binh")).toEqual({ status: "playing", gameId: "caro" }),
      );
      await guest.room.leave(true);
      await vi.waitFor(async () =>
        expect(await statusOf("binh")).toMatchObject({ status: "online" }),
      );
      await second.room.leave();
      await vi.waitFor(async () =>
        expect(await statusOf("binh")).toMatchObject({ status: "offline" }),
      );
    });

    it("delivers an invite only from a seated player, to a free friend, while there is room", async () => {
      const roomId = await createRoom({ gameId: "caro", mode: "custom", visibility: "private" });
      await join(roomId, "an");
      await vi.waitFor(async () => expect(await inviteTo("an", "chi", roomId)).toBe("offline"));

      const chi = await goOnline("chi");
      const dung = await goOnline("dung");
      expect(await inviteTo("an", "chi", roomId)).toBe("sent");
      await vi.waitFor(() =>
        expect(chi.messages).toEqual([
          ["invite", { from: { userId: "an", name: "an", avatar: "cat" }, roomId, gameId: "caro" }],
        ]),
      );
      expect(dung.messages).toEqual([]);

      expect(await inviteTo("la", "chi", roomId)).toBe("notInRoom");
      expect(await inviteTo("an", "chi", "missing")).toBe("roomNotFound");
      await join(roomId, "binh");
      await vi.waitFor(async () => expect(await inviteTo("an", "chi", roomId)).toBe("roomFull"));

      const solo = await createRoom({ gameId: "caro", mode: "solo", botLevel: "easy" });
      await join(solo, "chi");
      const open = await createRoom({ gameId: "ludo", mode: "custom" });
      await join(open, "em");
      await vi.waitFor(async () => expect(await inviteTo("em", "chi", open)).toBe("busy"));

      await internal("/friends/notify", {
        userId: "dung",
        request: { userId: "an", name: "an", avatar: "cat" },
      });
      await vi.waitFor(() =>
        expect(dung.messages).toEqual([
          ["friends", { request: { userId: "an", name: "an", avatar: "cat" } }],
        ]),
      );
      await Promise.all([chi.room.leave(), dung.room.leave()]);
    });
  });

  it("gives the seat back on reload and closes the older tab", async () => {
    const { roomId, host } = await startGame();
    host.move({ cell: 100 });
    const renamed = await signTicket({ ...user("an"), name: "An mới", avatar: "dragon" });
    const again = new Player(await new Client(BASE).joinById(roomId, { ticket: renamed }));
    joined.push(again);
    await again.until(() => true);
    expect(again.snapshot).toMatchObject({ status: "playing", you: { seat: 0 } });
    expect(again.snapshot.seats[0]).toMatchObject({ name: "An mới", avatar: "dragon" });
    expect((again.snapshot.game!.view as CaroView).cells[100]).toBe(0);
    await vi.waitFor(() => expect(host.closeCode).toBe(CLOSE_REPLACED));
  });

  it("keeps the seat of a dropped player but forfeits a player who leaves", async () => {
    const { roomId, host, guest } = await startGame();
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
