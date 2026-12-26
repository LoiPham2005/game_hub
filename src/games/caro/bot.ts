import type { BotLevel, Rng } from "../types";
import { CARO_SIZE, DIRECTIONS, findWinLine, type CaroRule, type CaroState } from "./logic";

const CELL_COUNT = CARO_SIZE * CARO_SIZE;
/** Điểm của một dãy 5 ô chỉ có quân của một bên, theo số quân. */
const WINDOW_SCORE = [0, 1, 14, 160, 1800, 0];
const WIN = 1_000_000;

/** Mọi dãy 5 ô liền nhau trên bàn, và các dãy đi qua từng ô. */
const windowsByCell: number[][] = Array.from({ length: CELL_COUNT }, () => []);
let windowCount = 0;
for (let row = 0; row < CARO_SIZE; row++) {
  for (let col = 0; col < CARO_SIZE; col++) {
    for (const [dr, dc] of DIRECTIONS) {
      const endRow = row + dr * 4;
      const endCol = col + dc * 4;
      if (endRow >= CARO_SIZE || endCol < 0 || endCol >= CARO_SIZE) continue;
      for (let i = 0; i < 5; i++) {
        windowsByCell[(row + dr * i) * CARO_SIZE + col + dc * i]!.push(windowCount);
      }
      windowCount++;
    }
  }
}

const neighbours: number[][] = Array.from({ length: CELL_COUNT }, (_, cell) => {
  const row = Math.floor(cell / CARO_SIZE);
  const col = cell % CARO_SIZE;
  const out: number[] = [];
  for (let r = Math.max(0, row - 2); r <= Math.min(CARO_SIZE - 1, row + 2); r++)
    for (let c = Math.max(0, col - 2); c <= Math.min(CARO_SIZE - 1, col + 2); c++)
      if (r !== row || c !== col) out.push(r * CARO_SIZE + c);
  return out;
});

class OutOfTime extends Error {}

/** Alpha-beta, điểm thế cờ cập nhật dần theo từng quân nên không phải quét lại cả bàn. */
class CaroSearch {
  readonly cells: Int8Array;
  private readonly counts = [new Uint8Array(windowCount), new Uint8Array(windowCount)] as const;
  private readonly nearby = new Uint8Array(CELL_COUNT);
  /** Điểm nhìn từ ghế 0. */
  private score = 0;
  private nodes = 0;
  deadline = Infinity;

  constructor(
    cells: readonly number[],
    private readonly rule: CaroRule,
  ) {
    this.cells = new Int8Array(CELL_COUNT).fill(-1);
    cells.forEach((player, cell) => {
      if (player >= 0) this.place(cell, player);
    });
  }

  private windowValue(index: number): number {
    const a = this.counts[0][index]!;
    const b = this.counts[1][index]!;
    if (a && b) return 0;
    return a ? WINDOW_SCORE[a]! : -WINDOW_SCORE[b]!;
  }

  place(cell: number, player: number): void {
    this.cells[cell] = player;
    const counts = this.counts[player as 0 | 1];
    for (const index of windowsByCell[cell]!) {
      this.score -= this.windowValue(index);
      counts[index]!++;
      this.score += this.windowValue(index);
    }
    for (const other of neighbours[cell]!) this.nearby[other]!++;
  }

  remove(cell: number): void {
    const counts = this.counts[this.cells[cell] as 0 | 1];
    this.cells[cell] = -1;
    for (const index of windowsByCell[cell]!) {
      this.score -= this.windowValue(index);
      counts[index]!--;
      this.score += this.windowValue(index);
    }
    for (const other of neighbours[cell]!) this.nearby[other]!--;
  }

  wins(cell: number, player: number): boolean {
    this.cells[cell] = player;
    const won = findWinLine(this.cells, cell, this.rule) !== null;
    this.cells[cell] = -1;
    return won;
  }

  /** Độ đáng đi của một ô: phần mình được cộng phần chặn được của đối thủ. */
  private urgency(cell: number, player: number): number {
    const own = this.counts[player as 0 | 1];
    const opp = this.counts[(1 - player) as 0 | 1];
    let attack = 0;
    let defend = 0;
    for (const index of windowsByCell[cell]!) {
      const mine = own[index]!;
      const theirs = opp[index]!;
      if (!theirs) attack += mine === 4 ? 100_000 : WINDOW_SCORE[mine + 1]! - WINDOW_SCORE[mine]!;
      if (!mine)
        defend += theirs === 4 ? 40_000 : WINDOW_SCORE[theirs + 1]! - WINDOW_SCORE[theirs]!;
    }
    return attack * 1.1 + defend;
  }

  candidates(player: number, limit: number): { cell: number; urgency: number }[] {
    const out: { cell: number; urgency: number }[] = [];
    for (let cell = 0; cell < CELL_COUNT; cell++) {
      if (this.cells[cell] !== -1 || !this.nearby[cell]) continue;
      out.push({ cell, urgency: this.urgency(cell, player) });
    }
    out.sort((a, b) => b.urgency - a.urgency);
    return out.slice(0, limit);
  }

  negamax(player: number, depth: number, alpha: number, beta: number): number {
    if ((++this.nodes & 255) === 0 && performance.now() > this.deadline) throw new OutOfTime();
    // Bên sắp đi có lợi thế một nhịp: nhân nhẹ phần điểm của họ.
    if (depth === 0) return player === 0 ? this.score : -this.score;

    const moves = this.candidates(player, 10);
    if (moves.length === 0) return 0;
    // `urgency` >= 100000 nghĩa là có dãy 4 đang chờ thành 5.
    for (const { cell, urgency } of moves) {
      if (urgency >= 100_000 && this.wins(cell, player)) return WIN + depth;
    }

    let best = -Infinity;
    for (const { cell } of moves) {
      this.place(cell, player);
      let value: number;
      try {
        value = -this.negamax(1 - player, depth - 1, -beta, -alpha);
      } finally {
        this.remove(cell);
      }
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** Tìm sâu dần tới `maxDepth` hoặc hết giờ, trả nước tốt nhất của độ sâu hoàn tất cuối. */
  best(player: number, maxDepth: number, budgetMs: number): number {
    let moves = this.candidates(player, 14).map((move) => ({ cell: move.cell, value: 0 }));
    for (const { cell } of moves) if (this.wins(cell, player)) return cell;

    this.deadline = performance.now() + budgetMs;
    for (let depth = 1; depth <= maxDepth; depth++) {
      try {
        let alpha = -Infinity;
        const scored: typeof moves = [];
        for (const { cell } of moves) {
          this.place(cell, player);
          let value: number;
          try {
            value = -this.negamax(1 - player, depth - 1, -Infinity, -alpha);
          } finally {
            this.remove(cell);
          }
          scored.push({ cell, value });
          alpha = Math.max(alpha, value);
        }
        moves = scored.sort((a, b) => b.value - a.value);
        if (Math.abs(moves[0]!.value) >= WIN) break;
      } catch (error) {
        if (!(error instanceof OutOfTime)) throw error;
        break;
      }
    }
    return moves[0]!.cell;
  }
}

export function chooseCaroMove(
  state: CaroState,
  seat: number,
  level: BotLevel,
  rng: Rng,
  budgetMs = 500,
): number {
  const center = Math.floor(CELL_COUNT / 2);
  if (state.moves.length === 0) return center;

  const search = new CaroSearch(state.cells, state.rule);
  if (level === "easy") {
    const moves = search.candidates(seat, 6);
    if (moves.length === 0) return state.cells.indexOf(-1);
    for (const { cell } of moves) if (search.wins(cell, seat)) return cell;
    // Dễ: thấy được đòn trước mắt nhưng hay chọn nước hạng hai, hạng ba.
    const pool = rng() < 0.55 ? 1 : moves.length;
    return moves[Math.floor(rng() * pool)]!.cell;
  }

  if (search.candidates(seat, 1).length === 0) return state.cells.indexOf(-1);
  return level === "medium" ? search.best(seat, 2, budgetMs) : search.best(seat, 8, budgetMs);
}
