import { randomInt } from "node:crypto";
import { CloseCode, Room, type Client } from "@colyseus/core";
import { z } from "zod";
import { GAME_CATALOG, isCoop, type GameId } from "@/games/catalog";
import {
  CHAT_MAX_LENGTH,
  CLIENT_MESSAGES,
  CLOSE_REPLACED,
  FACES,
  SERVER_MESSAGES,
  THROWABLES,
  type ChatMessage,
  type Prank,
  type RoomErrorCode,
  type RoomListing,
  type RoomMode,
  type RoomResult,
  type RoomSnapshot,
  type RoomStatus,
  type RoomVisibility,
  type SeatView,
} from "@/games/protocol";
import { GAME_REGISTRY } from "@/games/registry";
import {
  BOT_LEVELS,
  IllegalMoveError,
  type AnyGame,
  type BotLevel,
  type ChatRule,
  type MoveErrorCode,
} from "@/games/types";
import { AVATAR_IDS } from "@/lib/avatars";
import { verifyTicket, type GamePlayer } from "@/lib/game-ticket";
import { logger } from "@/lib/logger";
import { createRoomSchema } from "@/schemas/game.schema";
import { matchService, type FinishedMatch } from "@/services/match.service";
import { playStatsService } from "@/services/play-stats.service";
import { thinkMove } from "./bot-pool";
import { drainMsLeft, isDraining, type DrainableRoom } from "./drain";

const RECONNECT_PLAYING_MS = 60_000;
const RECONNECT_WAITING_MS = 15_000;
const EMPTY_ROOM_MS = 90_000;
/** Bù trễ mạng: đồng hồ trên màn hình về 0 rồi server mới đánh hộ. */
const TURN_GRACE_MS = 700;
const QUICK_WAIT_MS = 20_000;
const QUICK_FULL_MS = 3_000;
const MISSED_TURNS_UNTIL_AWAY = 2;
/** Sắp bảo trì: ván xong thì để người chơi xem kết quả ngần này rồi mới đóng phòng. */
const RESULT_VIEW_MS = 8_000;
/** Game chạy liên tục: ngần này không bấm gì thì máy chơi hộ. */
const IDLE_UNTIL_AWAY_MS = 15_000;
/** Server bị nghẽn thì chạy bù tối đa ngần này nhịp, hơn nữa thì bỏ. */
const MAX_CATCH_UP_TICKS = 5;
const MAX_CONNECTIONS = 24;
const CHAT_HISTORY = 30;
const CHAT_LIMIT = { count: 5, windowMs: 8_000 };
const PRANK_LIMIT = { count: 8, windowMs: 5_000 };
/** Tên theo con giáp, khớp thứ tự với `AVATAR_IDS`. */
const BOT_NAMES = [
  "Tí",
  "Sửu",
  "Dần",
  "Mão",
  "Thìn",
  "Tỵ",
  "Ngọ",
  "Mùi",
  "Thân",
  "Dậu",
  "Tuất",
  "Hợi",
];

type RoomScore = Pick<SeatView, "wins" | "streak">;

type SeatState = Omit<SeatView, keyof RoomScore | "out"> & {
  userId: string | null;
  client: Client | null;
  missedTurns: number;
  leaveTimer: NodeJS.Timeout | undefined;
  /** Đã rời phòng sau khi bị loại: không phải bỏ cuộc, nhưng xong ván thì trả ghế. */
  left: boolean;
  lastMoveAt: number;
};

/** `heardBy`: người nghe được; `null` là cả phòng. */
type ChatEntry = { message: ChatMessage; heardBy: Set<string> | null };

export type RoomMetadata = Omit<RoomListing, "roomId"> & {
  visibility: RoomVisibility;
  mode: RoomMode;
  /** Tài khoản đang ngồi trong phòng, để bạn bè biết họ đang chơi. Không đưa ra ngoài. */
  userIds: string[];
  /** Số người thật đang chơi, kể cả khách. Không đưa ra ngoài. */
  humans: number;
};

const seatIndexSchema = z.object({ seat: z.number().int().min(0).max(11) });
const cryptoRng = () => randomInt(2 ** 32) / 2 ** 32;

export class GameRoom extends Room<{ metadata: RoomMetadata }> implements DrainableRoom {
  // Vòng đời phòng tự quản: F5 là mất kết nối trong tích tắc, tự huỷ thì mất luôn ván.
  override autoDispose = false;
  override maxClients = MAX_CONNECTIONS;
  override patchRate = null;
  /** Game chạy liên tục gửi một lệnh mỗi nhịp (20 lần một giây), chừa chỗ cho mạng dồn cục. */
  override maxMessagesPerSecond = 60;

  private gameId!: GameId;
  private game!: AnyGame;
  private mode!: RoomMode;
  private visibility!: RoomVisibility;
  private options!: Record<string, string | number>;

  private status: RoomStatus = "waiting";
  private seats: (SeatState | null)[] = [];
  private hostId: string | null = null;
  private readonly kicked = new Set<string>();

  private gameState: unknown = null;
  private ply = 0;
  private turnEndsAt: number | null = null;
  private turnTimer: NodeJS.Timeout | undefined;
  /** Chỉ dùng cho game chạy theo chặng (`game.phase`). */
  private phaseStartedAt = 0;
  private phaseMs = 0;
  private readonly phaseBots = new Map<number, NodeJS.Timeout>();
  private tickLoop: NodeJS.Timeout | undefined;
  private startedAt = new Date();
  private roundCount = 0;
  private result: RoomResult | null = null;
  private finishedAt = 0;
  private isSaving = false;
  /** Theo người chứ không theo ghế: rời ghế rồi ngồi lại vẫn còn tỉ số. */
  private readonly scores = new Map<string, RoomScore>();

  private autoStartAt: number | null = null;
  private autoStartTimer: NodeJS.Timeout | undefined;
  private emptyTimer: NodeJS.Timeout | undefined;

  private chat: ChatEntry[] = [];
  private chatId = 0;
  private prankId = 0;
  private readonly sentTimes = new Map<string, number[]>();
  private disposed = false;

  static override async onAuth(_token: string, options: unknown): Promise<GamePlayer | false> {
    const ticket = z.object({ ticket: z.string() }).safeParse(options);
    return (ticket.success && (await verifyTicket(ticket.data.ticket))) || false;
  }

  // --- Vòng đời ---------------------------------------------------------------

  override onCreate(raw: unknown): void {
    const input = createRoomSchema.parse(raw);
    this.gameId = input.gameId;
    this.game = GAME_REGISTRY[input.gameId];
    this.mode = input.mode;
    this.visibility = input.mode === "solo" ? "private" : input.visibility;
    this.options = this.game.optionsSchema.parse(input.options) as Record<string, string | number>;

    const capacity =
      input.capacity ?? GAME_CATALOG[input.gameId].defaultPlayers ?? this.game.maxPlayers;
    this.seats = Array.from({ length: capacity }, () => null);
    if (input.mode === "solo") {
      for (let seat = 1; seat < capacity; seat++) this.seats[seat] = this.createBot(input.botLevel);
    }

    this.registerMessages();
    this.watchEmptyRoom();
    this.publishListing();
  }

  override onJoin(client: Client, _options: unknown, auth: GamePlayer): void {
    clearTimeout(this.emptyTimer);
    const index = this.seatOf(auth.playerId);

    if (index !== null) {
      // Mở lại trang hoặc mở tab thứ hai: tab mới nhận ghế, tab cũ bị ngắt.
      const seat = this.seats[index]!;
      const previous = seat.client;
      clearTimeout(seat.leaveTimer);
      const { name, avatar } = auth;
      Object.assign(seat, { name, avatar, client, connected: true, away: false });
      Object.assign(seat, { missedTurns: 0, left: false, lastMoveAt: Date.now() });
      if (previous && previous !== client) previous.leave(CLOSE_REPLACED);
      this.rescheduleTurn(index);
    } else if (this.status !== "playing" && !this.kicked.has(auth.playerId)) {
      const empty = this.seats.indexOf(null);
      if (empty >= 0) this.takeSeat(empty, client, auth);
    }

    for (const { message, heardBy } of this.chat) {
      if (!heardBy || heardBy.has(auth.playerId)) client.send(SERVER_MESSAGES.chat, message);
    }
    if (this.mode === "solo" && this.status === "waiting" && index === null && !isDraining()) {
      this.startGame();
      return;
    }
    this.updateAutoStart();
    this.sync();
  }

  override onLeave(client: Client, code?: number): void {
    if (this.disposed) return;
    this.watchEmptyRoom();
    const index = this.seats.findIndex((seat) => seat?.client === client);
    if (index < 0) {
      this.sync();
      return;
    }
    const seat = this.seats[index]!;
    seat.client = null;
    seat.connected = false;

    if (code === CloseCode.CONSENTED) {
      this.vacate(seat.playerId);
      return;
    }
    const wait = this.status === "playing" ? RECONNECT_PLAYING_MS : RECONNECT_WAITING_MS;
    seat.leaveTimer = setTimeout(() => this.vacate(seat.playerId), wait);
    this.sync();
  }

  override onDispose(): void {
    this.disposed = true;
    this.stopClocks();
    clearTimeout(this.autoStartTimer);
    clearTimeout(this.emptyTimer);
    for (const seat of this.seats) clearTimeout(seat?.leaveTimer);
  }

  override onUncaughtException(error: Error, method: string): void {
    logger.error("Lỗi trong phòng chơi", error, { roomId: this.roomId, method });
  }

  // --- Sắp bảo trì (`drain.ts`) -------------------------------------------------

  isBusy(): boolean {
    if (this.status === "playing" || this.isSaving) return true;
    const isWatched = this.clients.length > 0;
    return isWatched && Date.now() - this.finishedAt < RESULT_VIEW_MS;
  }

  announceDrain(): void {
    this.updateAutoStart();
    this.sync();
  }

  private watchEmptyRoom(): void {
    clearTimeout(this.emptyTimer);
    this.emptyTimer = setTimeout(() => {
      if (this.clients.length === 0) void this.disconnect();
    }, EMPTY_ROOM_MS);
  }

  // --- Ghế ngồi ---------------------------------------------------------------

  private seatOf(playerId: string): number | null {
    const index = this.seats.findIndex((seat) => seat?.playerId === playerId);
    return index < 0 ? null : index;
  }

  private createBot(level: BotLevel): SeatState {
    const used = new Set(this.seats.map((seat) => seat?.name));
    const name = BOT_NAMES.find((candidate) => !used.has(candidate)) ?? "Máy";
    return {
      playerId: `bot:${name}`,
      userId: null,
      name,
      avatar: AVATAR_IDS[BOT_NAMES.indexOf(name)] ?? AVATAR_IDS[0],
      isBot: true,
      level,
      ready: true,
      connected: true,
      away: false,
      forfeited: false,
      client: null,
      missedTurns: 0,
      leaveTimer: undefined,
      left: false,
      lastMoveAt: 0,
    };
  }

  private takeSeat(index: number, client: Client, player: GamePlayer): void {
    this.seats[index] = {
      ...player,
      isBot: false,
      level: null,
      ready: false,
      connected: true,
      away: false,
      forfeited: false,
      client,
      missedTurns: 0,
      leaveTimer: undefined,
      left: false,
      lastMoveAt: 0,
    };
    this.hostId ??= player.playerId;
  }

  /** Người chơi rời hẳn: đang chơi thì xử thua, không thì trả ghế. */
  private vacate(playerId: string): void {
    const index = this.seatOf(playerId);
    if (this.disposed || index === null) return;
    const seat = this.seats[index]!;
    clearTimeout(seat.leaveTimer);

    if (this.hostId === playerId) {
      const next = this.seats.find((s) => s && !s.isBot && s.connected && s !== seat);
      this.hostId = next?.playerId ?? null;
    }

    if (this.status !== "playing") {
      this.seats[index] = null;
      this.updateAutoStart();
      this.sync();
      return;
    }

    // Ván đã ngã ngũ, chỉ đang chờ chiếu nốt nước cuối: rời lúc này không đổi kết quả.
    if (this.concludeIfOver()) return this.vacate(playerId);

    if (this.game.isOut?.(this.gameState, index)) {
      seat.left = true;
      this.sync();
      return;
    }

    seat.forfeited = true;
    const remaining = this.seats.filter((s) => s && !s.forfeited);
    // Cùng phe thì bạn bỏ về vẫn chơi tiếp được, máy lái thay.
    const isAlone = remaining.length === 1 && !this.isCoop;
    if (isAlone || remaining.every((s) => s!.isBot || s!.left)) {
      const places = this.seats.flatMap((s) => (s ? [s.forfeited ? remaining.length + 1 : 1] : []));
      void this.finish(places, "forfeit");
      return;
    }
    // Còn từ hai người: máy đánh thay để ván của người khác không vỡ.
    this.rescheduleTurn(index);
    this.sync();
  }

  // --- Tin nhắn từ trình duyệt --------------------------------------------------

  private registerMessages(): void {
    const on = <T>(
      type: string,
      schema: z.ZodType<T>,
      handler: (seat: number | null, data: T, client: Client) => void,
    ) => {
      this.onMessage(type, (client: Client, raw: unknown) => {
        const parsed = schema.safeParse(raw ?? {});
        if (!parsed.success) return this.fail(client, "invalidMove");
        handler(this.seatOf((client.auth as GamePlayer).playerId), parsed.data, client);
      });
    };
    const idle = (client: Client) => {
      if (this.status !== "playing") return true;
      this.fail(client, "gameInProgress");
      return false;
    };
    const asHost = (client: Client) => {
      if ((client.auth as GamePlayer).playerId !== this.hostId) {
        this.fail(client, "notHost");
        return false;
      }
      return idle(client);
    };

    on(CLIENT_MESSAGES.ready, z.object({ ready: z.boolean() }), (seat, { ready }, client) => {
      if (seat === null || !idle(client)) return;
      this.seats[seat]!.ready = ready;
      this.sync();
    });

    on(CLIENT_MESSAGES.start, z.object({}), (_seat, _data, client) => {
      if (!asHost(client)) return;
      if (isDraining()) return this.fail(client, "maintenance");
      const players = this.seats.filter((seat) => seat !== null);
      if (players.length < this.game.minPlayers) return this.fail(client, "notEnoughPlayers");
      if (players.some((seat) => !seat.ready && seat.playerId !== this.hostId)) {
        return this.fail(client, "notReady");
      }
      const problem = this.game.optionsProblem?.(this.options, players.length);
      if (problem) return this.fail(client, problem);
      this.startGame();
    });

    // Chủ phòng đổi cách chơi khi chưa vào ván; phòng ghép nhanh giữ kiểu chung.
    on(CLIENT_MESSAGES.options, z.record(z.string(), z.unknown()), (_seat, data, client) => {
      if (!asHost(client) || this.mode === "quick") return;
      const parsed = this.game.optionsSchema.safeParse({ ...this.options, ...data });
      if (!parsed.success) return this.fail(client, "invalidMove");
      this.options = parsed.data as Record<string, string | number>;
      this.sync();
    });

    on(
      CLIENT_MESSAGES.addBot,
      seatIndexSchema.extend({ level: z.enum(BOT_LEVELS) }),
      (_seat, { seat, level }, client) => {
        if (!asHost(client)) return;
        if (this.seats[seat] !== null) return this.fail(client, "seatTaken");
        this.seats[seat] = this.createBot(level);
        this.updateAutoStart();
        this.sync();
      },
    );

    on(CLIENT_MESSAGES.removeSeat, seatIndexSchema, (_seat, { seat }, client) => {
      const target = this.seats[seat];
      if (!asHost(client) || !target || target.playerId === this.hostId) return;
      if (target.isBot) {
        // Máy thêm sau có thể trùng tên máy này nên phải tính lại từ đầu.
        this.scores.delete(target.playerId);
      } else {
        this.kicked.add(target.playerId);
      }
      clearTimeout(target.leaveTimer);
      this.seats[seat] = null;
      this.updateAutoStart();
      this.sync();
    });

    on(CLIENT_MESSAGES.sit, seatIndexSchema, (current, { seat }, client) => {
      const player = client.auth as GamePlayer;
      if (!idle(client) || current !== null || this.kicked.has(player.playerId)) return;
      if (this.seats[seat] !== null) return this.fail(client, "seatTaken");
      this.takeSeat(seat, client, player);
      this.updateAutoStart();
      this.sync();
    });

    on(
      CLIENT_MESSAGES.move,
      z.object({ ply: z.number().int(), move: z.unknown() }),
      (seat, { ply, move }, client) => {
        if (seat === null || this.status !== "playing") return;
        const isOpen = this.game.phase?.(this.gameState).isOpen ?? false;
        if (ply !== this.ply && !isOpen) return this.fail(client, "staleMove");
        const player = this.seats[seat]!;
        const error = this.play(seat, move);
        if (error) return this.fail(client, error);
        player.missedTurns = 0;
        player.lastMoveAt = Date.now();
        if (this.game.realtime && player.away) {
          player.away = false;
          this.sync();
        }
      },
    );

    on(CLIENT_MESSAGES.back, z.object({}), (seat) => {
      if (seat === null) return;
      Object.assign(this.seats[seat]!, { away: false, missedTurns: 0, lastMoveAt: Date.now() });
      this.rescheduleTurn(seat);
      this.sync();
    });

    on(
      CLIENT_MESSAGES.chat,
      z.object({ text: z.string().trim().min(1).max(CHAT_MAX_LENGTH) }),
      (seat, { text }, client) => {
        const { playerId, name } = client.auth as GamePlayer;
        const rule = this.chatRule(seat);
        if (!rule) return this.fail(client, "chatSilent");
        if (!this.allowRate(`chat:${playerId}`, CHAT_LIMIT))
          return this.fail(client, "chatTooFast");

        const listeners =
          rule.channel === "all"
            ? this.clients.slice()
            : this.clients.filter((other) => {
                const index = this.seatOf((other.auth as GamePlayer).playerId);
                return index === null ? rule.spectators === true : rule.seats.includes(index);
              });
        const message = { id: ++this.chatId, playerId, name, text, channel: rule.channel };
        const heardBy =
          rule.channel === "all"
            ? null
            : new Set([
                ...listeners.map((other) => (other.auth as GamePlayer).playerId),
                // Ai đang mất mạng thì vào lại vẫn đọc được.
                ...rule.seats.flatMap((index) => this.seats[index]?.playerId ?? []),
              ]);
        this.chat = [...this.chat, { message, heardBy }].slice(-CHAT_HISTORY);
        for (const other of listeners) other.send(SERVER_MESSAGES.chat, message);
      },
    );

    const prankSchema = z.discriminatedUnion("type", [
      seatIndexSchema.extend({ type: z.literal("throw"), item: z.enum(THROWABLES) }),
      z.object({ type: z.literal("face"), face: z.enum(FACES) }),
    ]);
    on(CLIENT_MESSAGES.prank, prankSchema, (from, data, client) => {
      if (from === null) return;
      // Người chết trong Ma Sói phải im; game khác thì bị loại vẫn được ném đồ cho vui.
      if (this.isOut(from) && this.game.chatRule) return this.fail(client, "prankFromGrave");
      const { playerId } = client.auth as GamePlayer;
      if (data.type === "face") {
        if (!this.allowRate(`prank:${playerId}`, PRANK_LIMIT)) {
          return this.fail(client, "prankTooFast");
        }
        return this.sendPrank({ type: "face", from, face: data.face });
      }
      const target = this.seats[data.seat];
      if (!target || data.seat === from) return this.fail(client, "invalidMove");
      if (!this.allowRate(`prank:${playerId}`, PRANK_LIMIT)) {
        return this.fail(client, "prankTooFast");
      }
      this.sendPrank({ type: "throw", from, to: data.seat, item: data.item });
      if (target.isBot) this.answerPrank(target.playerId, playerId, data.item === "rose");
    });
  }

  /** Giới hạn số lần gửi của một người trong một quãng ngắn. */
  private allowRate(key: string, { count, windowMs }: typeof CHAT_LIMIT): boolean {
    const now = Date.now();
    const recent = (this.sentTimes.get(key) ?? []).filter((time) => now - time < windowMs);
    if (recent.length >= count) return false;
    this.sentTimes.set(key, [...recent, now]);
    return true;
  }

  private chatRule(seat: number | null): ChatRule {
    if (this.status !== "playing" || !this.game.chatRule) return { channel: "all" };
    return this.game.chatRule(this.gameState, seat);
  }

  private isOut(seat: number): boolean {
    return this.status === "playing" && this.game.isOut?.(this.gameState, seat) === true;
  }

  private sendPrank(prank: Prank): void {
    this.broadcast(SERVER_MESSAGES.prank, { ...prank, id: ++this.prankId });
  }

  /** Máy bị ném thì thường ném lại, được tặng hoa thì hôn gió. */
  private answerPrank(botId: string, playerId: string, pleased: boolean): void {
    if (randomInt(100) >= 65) return;
    setTimeout(
      () => {
        const from = this.seatOf(botId);
        const to = this.seatOf(playerId);
        if (this.disposed || from === null || to === null) return;
        if (this.isOut(from) && this.game.chatRule) return;
        if (pleased) return this.sendPrank({ type: "face", from, face: "kiss" });
        if (randomInt(100) < 35) return this.sendPrank({ type: "face", from, face: "tongue" });
        const item = THROWABLES[randomInt(THROWABLES.indexOf("rose"))]!;
        this.sendPrank({ type: "throw", from, to, item });
      },
      1_300 + randomInt(1_200),
    ).unref();
  }

  private fail(client: Client, code: RoomErrorCode | MoveErrorCode): void {
    client.send(SERVER_MESSAGES.error, { code });
  }

  // --- Ván đấu ------------------------------------------------------------------

  /** Ghép nhanh: đủ người thì đếm 3 giây, chưa đủ thì chờ 20 giây rồi cho máy ngồi vào. */
  private updateAutoStart(): void {
    clearTimeout(this.autoStartTimer);
    const hasHuman = this.seats.some((seat) => seat && !seat.isBot);
    if (this.mode !== "quick" || this.status !== "waiting" || !hasHuman || isDraining()) {
      this.autoStartAt = null;
      return;
    }
    const now = Date.now();
    const waitUntil = this.autoStartAt ?? now + QUICK_WAIT_MS;
    this.autoStartAt = this.seats.includes(null)
      ? Math.max(waitUntil, now + QUICK_FULL_MS)
      : Math.min(waitUntil, now + QUICK_FULL_MS);
    this.autoStartTimer = setTimeout(() => {
      this.seats.forEach((seat, index) => {
        if (!seat) this.seats[index] = this.createBot("medium");
      });
      this.startGame();
    }, this.autoStartAt - now);
  }

  private startGame(): void {
    // Dồn ghế trống về cuối: từ đây số ghế trong phòng trùng số ghế trong luật game.
    const players = this.seats.filter((seat) => seat !== null);
    const empty = this.seats.length - players.length;
    this.seats = [...players, ...Array.from({ length: empty }, () => null)];
    for (const seat of players) {
      Object.assign(seat, { away: false, missedTurns: 0, forfeited: false, ready: seat.isBot });
      seat.left = false;
      seat.lastMoveAt = Date.now();
    }

    this.gameState = this.game.createState({
      playerCount: players.length,
      options: this.options,
      startSeat: this.roundCount % players.length,
      rng: cryptoRng,
    });
    this.roundCount++;
    this.ply++;
    this.status = "playing";
    this.result = null;
    this.startedAt = new Date();
    // Ván đầu ghép tự động, các ván sau chủ phòng tự bấm.
    if (this.mode === "quick") this.mode = "custom";
    this.updateAutoStart();
    // Ai rớt mạng trong lúc chờ thì có đủ 60 giây như người rớt giữa ván.
    for (const seat of players) {
      if (seat.isBot || seat.connected) continue;
      clearTimeout(seat.leaveTimer);
      seat.leaveTimer = setTimeout(() => this.vacate(seat.playerId), RECONNECT_PLAYING_MS);
    }
    if (this.game.realtime) this.beginTicking();
    else if (this.game.phase) this.beginPhase();
    else this.beginTurn();
    this.sync();
  }

  /** Đi một nước; trả mã lỗi nếu trái luật. */
  private play(seat: number, rawMove: unknown): MoveErrorCode | null {
    const move = this.game.moveSchema.safeParse(rawMove);
    if (!move.success) return "invalidMove";
    try {
      this.gameState = this.game.applyMove(this.gameState, seat, move.data, cryptoRng);
    } catch (error) {
      if (error instanceof IllegalMoveError) return error.code;
      throw error;
    }
    if (this.game.stop && !this.humansLeft()) this.gameState = this.game.stop(this.gameState);
    // Lệnh chỉ mới xếp hàng, nhịp sau mới chạy và gửi khung hình mới.
    if (this.game.realtime) return null;
    if (this.game.phase) {
      if (this.game.phase(this.gameState).pending.length === 0) this.closePhaseSoon();
      this.sync();
      return null;
    }
    this.ply++;
    const settleMs = this.settleMs();
    if (this.game.result(this.gameState) && settleMs > 0) {
      clearTimeout(this.turnTimer);
      this.turnEndsAt = null;
      this.turnTimer = setTimeout(() => this.concludeIfOver(), settleMs);
      this.sync();
    } else if (!this.concludeIfOver()) {
      this.beginTurn();
      this.sync();
    }
    return null;
  }

  private settleMs(): number {
    return this.game.settleMs?.(this.gameState) ?? 0;
  }

  private concludeIfOver(): boolean {
    const result = this.game.result(this.gameState);
    if (!result) return false;
    void this.finish(this.demoteForfeited(result.places), "finished");
    return true;
  }

  /** Người bỏ cuộc luôn xếp sau người ở lại, dù máy đánh thay có về trước. */
  private demoteForfeited(places: number[]): number[] {
    if (this.isCoop) return places.map((place, seat) => (this.seats[seat]!.forfeited ? 2 : place));
    const key = (seat: number) => places[seat]! + (this.seats[seat]!.forfeited ? 100 : 0);
    const keys = places.map((_, seat) => key(seat));
    return keys.map((own) => 1 + keys.filter((other) => other < own).length);
  }

  // --- Game chạy theo chặng -------------------------------------------------------

  private stopClocks(): void {
    clearTimeout(this.turnTimer);
    clearInterval(this.tickLoop);
    for (const timer of this.phaseBots.values()) clearTimeout(timer);
    this.phaseBots.clear();
  }

  private beginPhase(): void {
    this.stopClocks();
    const { durationMs, minMs, pending } = this.game.phase!(this.gameState);
    this.phaseStartedAt = Date.now();
    this.phaseMs = durationMs;
    this.turnEndsAt = this.phaseStartedAt + durationMs;
    // Chặng chỉ để xem thì không ai bấm gì, khỏi bù trễ mạng.
    const grace = durationMs > minMs ? TURN_GRACE_MS : 0;
    this.turnTimer = setTimeout(() => this.closePhase(), durationMs + grace);
    for (const seat of pending) this.schedulePhaseBot(seat);
  }

  /** Mọi người đã xong: kết thúc chặng, nhưng không sớm hơn `minMs`. */
  private closePhaseSoon(): void {
    const { minMs } = this.game.phase!(this.gameState);
    const wait = Math.max(500, this.phaseStartedAt + minMs - Date.now());
    clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => this.closePhase(), wait);
  }

  private closePhase(): void {
    const { pending, optional } = this.game.phase!(this.gameState);
    for (const index of optional ? [] : pending) {
      const seat = this.seats[index]!;
      if (seat.isBot || seat.away || seat.forfeited) continue;
      seat.missedTurns++;
      if (seat.missedTurns >= MISSED_TURNS_UNTIL_AWAY) seat.away = true;
    }
    this.gameState = this.game.endPhase!(this.gameState, cryptoRng);
    this.ply++;
    if (this.concludeIfOver()) return;
    this.beginPhase();
    this.sync();
  }

  private isAutomated(seat: number): boolean {
    const player = this.seats[seat];
    if (!player) return false;
    // Game chạy liên tục không chờ ai: rớt mạng là máy giữ hộ ngay.
    const absent = this.game.realtime !== undefined && !player.connected;
    return player.isBot || player.away || player.forfeited || absent;
  }

  private schedulePhaseBot(seat: number): void {
    clearTimeout(this.phaseBots.get(seat));
    if (!this.isAutomated(seat)) return;
    // Mỗi máy nghĩ một lúc khác nhau, cho giống người và để đọc kịp lời nhau.
    const delay = 1_500 + randomInt(Math.max(1, Math.min(7_000, Math.floor(this.phaseMs * 0.3))));
    const ply = this.ply;
    this.phaseBots.set(
      seat,
      setTimeout(() => void this.playPhaseAsBot(seat, ply), delay),
    );
  }

  private async playPhaseAsBot(seat: number, ply: number): Promise<void> {
    const isStale = () =>
      this.disposed ||
      this.status !== "playing" ||
      this.ply !== ply ||
      !this.isAutomated(seat) ||
      !this.game.phase!(this.gameState).pending.includes(seat);
    if (isStale()) return;
    try {
      const level = this.seats[seat]!.level ?? "medium";
      const move = await thinkMove({ gameId: this.gameId, state: this.gameState, seat, level });
      if (isStale()) return;
      const error = this.play(seat, move);
      if (error) throw new Error(`Máy đi trái luật: ${error}`);
    } catch (error) {
      logger.error("Máy không đi được", error, { roomId: this.roomId, gameId: this.gameId });
    }
    // Còn việc (nói thêm, hoặc lượt vừa rồi hỏng) thì hẹn lần sau; hết giờ thì chặng tự đóng.
    if (!isStale()) this.schedulePhaseBot(seat);
  }

  // --- Game chạy liên tục ---------------------------------------------------------

  private beginTicking(): void {
    this.stopClocks();
    const { tickMs } = this.game.realtime!;
    let ticked = 0;
    let startedAt = Date.now();
    let endsAt: number | null = null;
    // Đếm theo đồng hồ chứ không theo số lần gọi: `setInterval` trễ dần, để vậy ván sẽ chạy chậm.
    this.tickLoop = setInterval(() => {
      const now = Date.now();
      let due = Math.floor((now - startedAt) / tickMs) - ticked;
      if (due > MAX_CATCH_UP_TICKS) {
        startedAt += (due - MAX_CATCH_UP_TICKS) * tickMs;
        due = MAX_CATCH_UP_TICKS;
      }
      if (due <= 0) return;
      ticked += due;
      for (let i = 0; i < due; i++) this.tick();
      this.sendFrame();

      if (endsAt === null && this.game.result(this.gameState)) endsAt = now + this.settleMs();
      if (endsAt !== null && now >= endsAt) this.concludeIfOver();
    }, tickMs);
  }

  private sendFrame(): void {
    const { game } = this;
    if (!game.realtime?.hasSecrets) {
      this.broadcast(SERVER_MESSAGES.frame, game.viewFor(this.gameState, null));
      return;
    }
    for (const client of this.clients) {
      const seat = this.seatOf((client.auth as GamePlayer).playerId);
      client.send(SERVER_MESSAGES.frame, game.viewFor(this.gameState, seat));
    }
  }

  private tick(): void {
    const { realtime } = this.game;
    if (!realtime) return;
    const now = Date.now();
    let changed = false;
    this.seats.forEach((seat, index) => {
      if (!seat || seat.isBot || seat.away || this.isOut(index)) return;
      // Lúc không ai phải bấm gì thì đồng hồ đứng lại, chứ không đếm lại từ đầu: game có những pha ngắn
      // như cầu lông mà đếm lại thì người bỏ đi không bao giờ bị phát hiện.
      if (realtime.isResting?.(this.gameState, index))
        seat.lastMoveAt = Math.min(now, seat.lastMoveAt + realtime.tickMs);
      if (now - seat.lastMoveAt < IDLE_UNTIL_AWAY_MS) return;
      seat.away = true;
      changed = true;
    });
    for (const seat of realtime.idleSeats(this.gameState)) {
      if (!this.isAutomated(seat)) continue;
      const move = this.game.chooseMove({
        state: this.gameState,
        seat,
        level: this.seats[seat]!.level ?? "medium",
        rng: cryptoRng,
      });
      this.gameState = this.game.applyMove(this.gameState, seat, move, cryptoRng);
    }
    const outBefore = this.countOut();
    this.gameState = realtime.tick(this.gameState, cryptoRng);
    if (this.countOut() !== outBefore) {
      changed = true;
      if (!this.humansLeft()) this.gameState = realtime.hurry(this.gameState);
    }
    if (changed) this.sync();
  }

  private humansLeft(): boolean {
    return this.seats.some((seat, index) => seat && !seat.isBot && !this.isOut(index));
  }

  private countOut(): number {
    return this.seats.filter((_, index) => this.isOut(index)).length;
  }

  // --- Game đi lần lượt -------------------------------------------------------------

  /** `settleMs`: chờ trình duyệt chiếu xong nước vừa đi rồi mới tính giờ. */
  private beginTurn(settleMs = this.settleMs()): void {
    clearTimeout(this.turnTimer);
    const seat = this.game.currentSeat(this.gameState);
    if (seat === null) return;
    const player = this.seats[seat]!;
    const ply = this.ply;

    if (player.isBot || player.away || player.forfeited) {
      this.turnEndsAt = null;
      const delay = settleMs + 550 + randomInt(500);
      this.turnTimer = setTimeout(() => void this.playAsBot(seat, ply), delay);
      return;
    }
    const total = this.game.turnSeconds * 1000;
    this.turnEndsAt = Date.now() + settleMs + total;
    this.turnTimer = setTimeout(
      () => {
        player.missedTurns++;
        if (player.missedTurns >= MISSED_TURNS_UNTIL_AWAY) player.away = true;
        void this.playAsBot(seat, ply);
      },
      settleMs + total + TURN_GRACE_MS,
    );
  }

  /** Trạng thái của người đang tới lượt vừa đổi (vào lại, rời đi) thì đặt lại đồng hồ. */
  private rescheduleTurn(seat: number): void {
    if (this.game.realtime) return;
    if (this.status === "playing" && this.game.phase) {
      if (this.game.phase(this.gameState).pending.includes(seat)) this.schedulePhaseBot(seat);
      return;
    }
    if (this.status !== "playing" || this.game.currentSeat(this.gameState) !== seat) return;
    const player = this.seats[seat]!;
    const automated = player.isBot || player.away || player.forfeited;
    // Đang chạy đồng hồ của người thật thì giữ nguyên — F5 không được cộng thêm giờ.
    if (!automated && this.turnEndsAt !== null) return;
    this.beginTurn(0);
  }

  private async playAsBot(seat: number, ply: number): Promise<void> {
    try {
      const level = this.seats[seat]?.level ?? "medium";
      const move = await thinkMove({ gameId: this.gameId, state: this.gameState, seat, level });
      // Trong lúc máy nghĩ, người chơi có thể đã quay lại đánh hoặc ván đã kết thúc.
      if (this.disposed || this.status !== "playing" || this.ply !== ply) return;
      const error = this.play(seat, move);
      if (error) throw new Error(`Máy đi trái luật: ${error}`);
    } catch (error) {
      logger.error("Máy không đi được", error, { roomId: this.roomId, gameId: this.gameId });
      if (!this.disposed && this.status === "playing" && this.ply === ply) {
        this.turnTimer = setTimeout(() => void this.playAsBot(seat, ply), 2_000);
      }
    }
  }

  /** Cả phòng cùng một phe. */
  private get isCoop(): boolean {
    return isCoop(this.gameId, this.options);
  }

  /**
   * Chỉ người nhất một mình mới được tính thắng: hoà, hoặc nhiều máy cùng ở lại, thì không ai.
   * Game theo phe thì cả phe thắng.
   */
  private countRound(players: SeatState[], { places, reason }: RoomResult): void {
    const counted = GAME_CATALOG[this.gameId].party
      ? reason === "finished" && (this.isCoop || places.some((place) => place !== 1))
      : places.filter((place) => place === 1).length === 1;
    players.forEach(({ playerId }, index) => {
      const { wins, streak } = this.scoreOf(playerId);
      const won = counted && places[index] === 1;
      this.scores.set(playerId, { wins: wins + Number(won), streak: won ? streak + 1 : 0 });
    });
  }

  private scoreOf(playerId: string): RoomScore {
    return this.scores.get(playerId) ?? { wins: 0, streak: 0 };
  }

  private async finish(places: number[], reason: RoomResult["reason"]): Promise<void> {
    this.stopClocks();
    this.turnEndsAt = null;
    this.status = "finished";
    this.finishedAt = Date.now();
    const players = this.seats.filter((seat) => seat !== null);
    const result: RoomResult = {
      names: players.map((seat) => seat.name),
      places,
      reason,
      ratingDeltas: places.map(() => null),
    };
    this.result = result;
    this.countRound(players, result);
    const record = {
      gameId: this.gameId,
      options: this.options,
      startedAt: this.startedAt,
      players: players.map((seat, index) => ({
        userId: seat.userId,
        displayName: seat.name,
        isBot: seat.isBot,
        place: places[index]!,
        forfeited: seat.forfeited,
      })),
    };
    // Ai bỏ cuộc và không còn ở đây thì trả ghế cho ván sau.
    this.seats = this.seats.map((seat) =>
      seat && (seat.forfeited || seat.left) && !seat.connected ? null : seat,
    );
    this.sync();

    this.isSaving = true;
    await Promise.all([
      this.saveMatch(record, result),
      playStatsService
        .record({
          gameId: this.gameId,
          startedAt: this.startedAt,
          humans: players.filter((seat) => !seat.isBot).length,
          abandoned: reason === "forfeit",
        })
        .catch((error: unknown) =>
          logger.error("Không đếm được lượt chơi", error, { roomId: this.roomId }),
        ),
    ]);
    this.isSaving = false;
  }

  private async saveMatch(record: FinishedMatch, result: RoomResult): Promise<void> {
    // Ván chỉ có khách và máy thì không ai xem lại được, khỏi lưu.
    if (!record.players.some((player) => player.userId)) return;
    try {
      result.ratingDeltas = await matchService.record(record);
      if (this.result === result) this.sync();
    } catch (error) {
      logger.error("Không lưu được kết quả ván", error, { roomId: this.roomId });
    }
  }

  // --- Đồng bộ xuống trình duyệt --------------------------------------------------

  private sync(): void {
    if (this.disposed) return;
    for (const client of this.clients) client.send(SERVER_MESSAGES.room, this.snapshotFor(client));
    this.publishListing();
  }

  private snapshotFor(client: Client): RoomSnapshot {
    const { playerId } = client.auth as GamePlayer;
    const seat = this.seatOf(playerId);
    const now = Date.now();
    const seated = new Set(this.seats.map((s) => s?.client).filter(Boolean));
    return {
      roomId: this.roomId,
      gameId: this.gameId,
      mode: this.mode,
      visibility: this.visibility,
      status: this.status,
      options: this.options,
      minPlayers: this.game.minPlayers,
      hostId: this.hostId,
      seats: this.seats.map(
        (s, index) =>
          s && {
            playerId: s.playerId,
            name: s.name,
            avatar: s.avatar,
            isBot: s.isBot,
            level: s.level,
            ready: s.ready,
            connected: s.connected,
            away: s.away,
            forfeited: s.forfeited,
            out: this.isOut(index),
            ...this.scoreOf(s.playerId),
          },
      ),
      spectatorCount: this.clients.filter((c) => !seated.has(c)).length,
      you: { playerId, seat },
      autoStartMs: this.autoStartAt === null ? null : Math.max(0, this.autoStartAt - now),
      maintenanceMs: drainMsLeft(),
      game:
        this.gameState === null
          ? null
          : {
              view: this.game.viewFor(this.gameState, seat),
              ply: this.ply,
              turnSeat: this.status === "playing" ? this.game.currentSeat(this.gameState) : null,
              turnMsLeft: this.turnEndsAt === null ? null : Math.max(0, this.turnEndsAt - now),
              turnMsTotal: this.game.phase ? this.phaseMs : this.game.turnSeconds * 1000,
            },
      result: this.result,
    };
  }

  private publishListing(): void {
    const host = this.seats.find((seat) => seat?.playerId === this.hostId);
    const present = this.seats.filter(
      (seat) => seat && !seat.isBot && seat.connected && !seat.forfeited,
    );
    const metadata: RoomMetadata = {
      gameId: this.gameId,
      mode: this.mode,
      visibility: this.visibility,
      status: this.status,
      hostName: host?.name ?? null,
      seated: this.seats.filter(Boolean).length,
      capacity: this.seats.length,
      options: this.options,
      userIds: present.flatMap((seat) => seat?.userId ?? []),
      humans: present.length,
    };
    void this.setMetadata(metadata).catch((error: unknown) =>
      logger.error("Không cập nhật được danh sách phòng", error),
    );
  }
}
