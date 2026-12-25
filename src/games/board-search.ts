import { randomInt, shuffle } from "./rng";
import type { BotLevel, Rng } from "./types";

/** Nước đi gói trong một số: ô đi, ô đến, quân phong cấp. */
export const encodeMove = (from: number, to: number, promotion = 0) =>
  from | (to << 7) | (promotion << 14);
export const moveFrom = (move: number) => move & 127;
export const moveTo = (move: number) => (move >> 7) & 127;
export const movePromotion = (move: number) => move >> 14;

/** Bàn cờ mà bộ tìm nước cần: cờ vua và cờ tướng dùng chung. Đi và lùi ngay tại chỗ cho nhanh. */
export interface SearchPosition {
  /** Hết nước mà không bị chiếu: cờ vua là hoà, cờ tướng là thua. */
  readonly stalemateIsDraw: boolean;
  hashA: number;
  hashB: number;
  /** Nước đi chưa xét chuyện để tướng bị ăn; `make` mới loại các nước đó. */
  moves(capturesOnly: boolean): number[];
  /** Giá trị quân ăn được, để xét nước ăn quân lớn trước; 0 nếu không ăn. */
  captureOrder(move: number): number;
  /** Trả `false` và giữ nguyên bàn nếu nước này để tướng mình bị ăn. */
  make(move: number): boolean;
  undo(): void;
  inCheck(): boolean;
  /** Điểm nhìn từ bên sắp đi, một tốt khoảng 100. */
  evaluate(): number;
  /** Chuỗi nhận diện thế cờ, để biết thế nào đã lặp. */
  signature(): string;
}

/** Mọi nước hợp lệ của bên sắp đi. */
export function legalMoves(position: SearchPosition): number[] {
  return position.moves(false).filter((move) => {
    if (!position.make(move)) return false;
    position.undo();
    return true;
  });
}

/** Số ngẫu nhiên cố định cho từng cặp (quân, ô), dùng để băm thế cờ. */
export function hashTable(size: number, rng: Rng): Int32Array {
  return Int32Array.from({ length: size }, () => randomInt(rng, 2 ** 32) | 0);
}

const MATE = 1_000_000;
const MATE_BOUND = MATE - 1_000;
const MAX_PLY = 64;
const TABLE_SIZE = 1 << 17;
const [EXACT, LOWER, UPPER] = [1, 2, 3];

class Search {
  private readonly keys = new Int32Array(TABLE_SIZE);
  private readonly tableMoves = new Int32Array(TABLE_SIZE);
  private readonly values = new Int32Array(TABLE_SIZE);
  private readonly depths = new Int8Array(TABLE_SIZE);
  private readonly bounds = new Int8Array(TABLE_SIZE);
  private readonly killers = new Int32Array(MAX_PLY);
  private readonly history = new Int32Array(1 << 14);
  private nodes = 0;
  private maxPly = 0;
  stopped = false;

  constructor(
    private readonly position: SearchPosition,
    private readonly deadline: number,
  ) {}

  private outOfTime(): boolean {
    if ((++this.nodes & 511) === 0 && performance.now() > this.deadline) this.stopped = true;
    return this.stopped;
  }

  private sorted(moves: number[], first: number, ply: number): number[] {
    const { position, history } = this;
    const killer = this.killers[ply];
    const scores = new Map<number, number>();
    for (const move of moves) {
      const capture = position.captureOrder(move);
      scores.set(
        move,
        move === first
          ? 1e9
          : capture > 0
            ? 1e8 + capture
            : move === killer
              ? 1e7
              : history[move & 16383]!,
      );
    }
    return moves.sort((a, b) => scores.get(b)! - scores.get(a)!);
  }

  /** Đổi quân cho tới khi yên rồi mới chấm điểm, để máy không dừng nghĩ ở giữa một pha ăn qua lại. */
  private quiesce(alpha: number, beta: number, ply: number): number {
    if (this.outOfTime()) return 0;
    const { position } = this;
    const still = position.evaluate();
    if (still >= beta || ply >= MAX_PLY - 1) return still;
    let best = still;
    if (still > alpha) alpha = still;
    for (const move of this.sorted(position.moves(true), 0, ply)) {
      if (!position.make(move)) continue;
      const value = -this.quiesce(-beta, -alpha, ply + 1);
      position.undo();
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta || this.stopped) break;
    }
    return best;
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number): number {
    if (this.outOfTime()) return 0;
    const { position } = this;
    if (depth <= 0) {
      // Đang bị chiếu thì chưa được dừng: nghĩ thêm một nước xem có thoát không.
      if (ply >= this.maxPly || !position.inCheck()) return this.quiesce(alpha, beta, ply);
      depth = 1;
    }

    const slot = position.hashA & (TABLE_SIZE - 1);
    const known = this.keys[slot] === position.hashB && this.bounds[slot] !== 0;
    if (known && this.depths[slot]! >= depth) {
      const value = this.values[slot]!;
      const bound = this.bounds[slot];
      if (bound === EXACT) return value;
      if (bound === LOWER && value >= beta) return value;
      if (bound === UPPER && value <= alpha) return value;
    }

    const floor = alpha;
    let best = -Infinity;
    let bestMove = 0;
    const [hashA, hashB] = [position.hashA, position.hashB];
    for (const move of this.sorted(
      position.moves(false),
      known ? this.tableMoves[slot]! : 0,
      ply,
    )) {
      if (!position.make(move)) continue;
      const value = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      position.undo();
      if (this.stopped) return 0;
      if (value > best) {
        best = value;
        bestMove = move;
      }
      if (value > alpha) alpha = value;
      if (alpha >= beta) {
        if (position.captureOrder(move) === 0) {
          this.killers[ply] = move;
          this.history[move & 16383]! += depth * depth;
        }
        break;
      }
    }
    if (best === -Infinity) {
      return position.stalemateIsDraw && !position.inCheck() ? 0 : ply - MATE;
    }
    // Điểm chiếu hết phụ thuộc còn mấy nước nên không dùng lại được ở độ sâu khác.
    if (Math.abs(best) < MATE_BOUND) {
      this.keys[slot] = hashB;
      this.tableMoves[hashA & (TABLE_SIZE - 1)] = bestMove;
      this.values[slot] = best;
      this.depths[slot] = depth;
      this.bounds[slot] = best <= floor ? UPPER : best >= beta ? LOWER : EXACT;
    }
    return best;
  }

  /** Điểm của một nước ở gốc, nhìn từ bên đi. `null` nếu hết giờ giữa chừng. */
  score(move: number, depth: number, alpha: number): number | null {
    this.maxPly = Math.min(MAX_PLY - 2, depth + 6);
    this.position.make(move);
    const value = -this.negamax(depth - 1, -MATE, -alpha, 1);
    this.position.undo();
    return this.stopped ? null : value;
  }
}

/** `noise`: điểm bị nhiễu ngẫu nhiên tới ngần này, nên máy yếu đi mà vẫn không đi bừa. */
const LEVELS: Record<BotLevel, { depth: number; noise: number }> = {
  easy: { depth: 1, noise: 170 },
  medium: { depth: 2, noise: 25 },
  hard: { depth: 20, noise: 0 },
};

/**
 * Nước máy chọn. `seen` là các thế đã gặp trong ván: đi vào thế cũ được coi như hoà, để máy đang
 * thắng không loanh quanh rồi hoà vì lặp nước.
 */
export function chooseBoardMove(
  position: SearchPosition,
  seen: ReadonlySet<string>,
  level: BotLevel,
  rng: Rng,
  budgetMs = 900,
): number {
  const { depth: maxDepth, noise } = LEVELS[level];
  const search = new Search(position, performance.now() + budgetMs);
  let ranked = shuffle(legalMoves(position), rng).map((move) => {
    position.make(move);
    const repeats = seen.has(position.signature());
    position.undo();
    return { move, repeats, value: 0 };
  });
  if (ranked.length === 1) return ranked[0]!.move;

  for (let depth = 1; depth <= maxDepth; depth++) {
    let alpha = -MATE;
    const scored: typeof ranked = [];
    for (const entry of ranked) {
      // Có nhiễu thì cần điểm thật của mọi nước, không cắt nhánh ở gốc.
      const value = entry.repeats ? 0 : search.score(entry.move, depth, noise ? -MATE : alpha);
      if (value === null) break;
      scored.push({ ...entry, value });
      alpha = Math.max(alpha, value);
    }
    // Độ sâu dở dang vẫn dùng được: nước tốt nhất của lượt trước luôn được xét đầu tiên.
    if (scored.length > 0) {
      scored.sort((a, b) => b.value - a.value);
      const done = new Set(scored.map(({ move }) => move));
      ranked = [...scored, ...ranked.filter(({ move }) => !done.has(move))];
    }
    if (search.stopped || Math.abs(ranked[0]!.value) >= MATE_BOUND) break;
  }
  if (!noise || ranked[0]!.value >= MATE_BOUND) return ranked[0]!.move;
  const noisy = ranked.map(({ move, value }) => ({ move, value: value + rng() * noise }));
  return noisy.reduce((a, b) => (b.value > a.value ? b : a)).move;
}
