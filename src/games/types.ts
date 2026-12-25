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
  "notYourTurn" | "cellTaken" | "invalidMove" | "invalidCombo" | "mustIncludeLowest" | "cannotBeat";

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
}

export type AnyGame = GameDefinition<unknown, unknown, unknown, unknown>;
