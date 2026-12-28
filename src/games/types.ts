import type { z } from "zod";

export type BotLevel = "easy" | "medium" | "hard";
export const BOT_LEVELS = ["easy", "medium", "hard"] as const satisfies readonly BotLevel[];

/** Số thực trong [0, 1). Server truyền nguồn ngẫu nhiên an toàn, test truyền nguồn cố định. */
export type Rng = () => number;

export type GameResult = {
  /** Hạng theo ghế, bắt đầu từ 1. Hoà thì cùng hạng. */
  places: number[];
};

/** Nước đi trái luật. `code` là khoá dịch trong `games.moveErrors`. */
export class IllegalMoveError extends Error {
  constructor(readonly code: MoveErrorCode) {
    super(code);
    this.name = "IllegalMoveError";
  }
}

export type MoveErrorCode =
  | "notYourTurn"
  | "cellTaken"
  | "invalidMove"
  | "invalidCombo"
  | "mustIncludeLowest"
  | "cannotBeat"
  | "sameGuard"
  | "sameSilence"
  | "silenced"
  | "saidEnough"
  | "sheetTaken"
  | "tooLate";

/** Một chặng mà nhiều người cùng làm việc (đêm, bỏ phiếu). */
export type GamePhase = {
  /** Đổi mỗi khi sang chặng mới. */
  id: number;
  durationMs: number;
  /** Mọi người xong sớm thì vẫn chờ tới mốc này. */
  minMs: number;
  /** Ghế còn việc chưa làm. */
  pending: number[];
  /** Không làm gì cũng được, đừng coi là vắng mặt. */
  optional: boolean;
  /** Nước gửi từ chặng trước, tới trễ một nhịp, vẫn được nhận (vẫn qua `applyMove`). */
  isOpen?: boolean;
};

export type ChatChannel = "all" | "wolves" | "dead";
/** Ai nghe được lời của một ghế; `null` là không được nói. Kênh "all" thì cả phòng nghe. */
export type ChatRule =
  | { channel: "all" }
  | { channel: Exclude<ChatChannel, "all">; seats: number[]; spectators?: boolean }
  | null;

/**
 * Khuôn chung của mọi game. Thêm game = viết một object thoả khuôn này rồi khai báo
 * trong `registry.ts` + `catalog.ts`; phòng chơi, bot, lưu kết quả không phải sửa.
 *
 * Mọi hàm đều THUẦN: không đọc đồng hồ, không gọi mạng, `state` là JSON và không bị
 * sửa tại chỗ (state được gửi sang worker tính nước cho máy).
 */
export interface GameDefinition<State, Move, View, Options> {
  id: string;
  minPlayers: number;
  maxPlayers: number;
  turnSeconds: number;
  optionsSchema: z.ZodType<Options>;
  moveSchema: z.ZodType<Move>;

  createState(input: { playerCount: number; options: Options; startSeat: number; rng: Rng }): State;
  /** Tuỳ chọn không hợp số người đang ngồi: trả mã lỗi để chặn nút bắt đầu. */
  optionsProblem?(options: Options, playerCount: number): "badDeck" | null;
  /** Ghế đang tới lượt, `null` khi ván đã xong. */
  currentSeat(state: State): number | null;
  /** Ném `IllegalMoveError` nếu trái luật. */
  applyMove(state: State, seat: number, move: Move, rng: Rng): State;
  /**
   * Thứ DUY NHẤT được gửi xuống trình duyệt. Game có thông tin kín (bài trên tay)
   * phải giấu ở đây; `seat = null` là người xem.
   */
  viewFor(state: State, seat: number | null): View;
  chooseMove(input: { state: State; seat: number; level: BotLevel; rng: Rng }): Move;
  result(state: State): GameResult | null;
  /** Số ms trình duyệt cần để chiếu xong nước vừa rồi; lượt sau và kết quả ván chờ hết quãng này. */
  settleMs?(state: State): number;

  /**
   * Game cả bàn cùng chơi một lúc: có `phase` thì phòng chạy theo chặng, không theo `currentSeat`.
   * `applyMove` chỉ ghi nhận việc của từng người; `endPhase` mới chuyển chặng.
   */
  phase?(state: State): GamePhase;
  endPhase?(state: State, rng: Rng): State;
  /** Đã bị loại: rời phòng không tính là bỏ cuộc. */
  isOut?(state: State, seat: number): boolean;
  chatRule?(state: State, seat: number | null): ChatRule;
  /** Game đi lần lượt: người thật bị loại hết thì chốt ván luôn, khỏi ngồi xem máy đánh với nhau. */
  stop?(state: State): State;

  /**
   * Game chạy liên tục: phòng gọi `tick` đều đặn, không có lượt. `applyMove` chỉ xếp lệnh vào hàng
   * chờ; mỗi nhịp phòng gửi `viewFor(state, null)` cho mọi người, trừ khi `hasSecrets`.
   */
  realtime?: {
    tickMs: number;
    tick(state: State, rng: Rng): State;
    /** Ghế đang cần lệnh mới; ghế nào do máy giữ thì phòng hỏi `chooseMove`. */
    idleSeats(state: State): number[];
    /** Không còn người thật nào trong cuộc: kết thúc ván cho nhanh. */
    hurry(state: State): State;
    /** Có thông tin kín: mỗi người nhận khung hình `viewFor` của riêng ghế mình. */
    hasSecrets?: boolean;
    /** Ghế này đang được phép ngồi yên, đừng coi im lặng là vắng mặt. */
    isResting?(state: State, seat: number): boolean;
  };
}

export type AnyGame = GameDefinition<unknown, unknown, unknown, unknown>;
