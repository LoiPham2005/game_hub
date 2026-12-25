import {
  encodeMove,
  hashTable,
  moveFrom,
  movePromotion,
  moveTo,
  type SearchPosition,
} from "../board-search";
import { seededRng } from "../rng";

/** Loại quân; quân trắng số dương, đen số âm, 0 là ô trống. */
export const [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] = [1, 2, 3, 4, 5, 6] as const;
const LETTERS = ".PNBRQK";
const VALUES = [0, 100, 320, 330, 500, 900, 0];

export const toLetter = (piece: number) =>
  piece < 0 ? LETTERS[-piece]!.toLowerCase() : LETTERS[piece]!;
const fromLetter = (letter: string) => {
  const kind = LETTERS.indexOf(letter.toUpperCase());
  return letter === letter.toUpperCase() ? kind : -kind;
};

const onBoard = (row: number, col: number) => row >= 0 && row < 8 && col >= 0 && col < 8;
const stepsFrom = (deltas: readonly (readonly [number, number])[]) =>
  Array.from({ length: 64 }, (_, cell) =>
    deltas
      .map(([dr, dc]) => [(cell >> 3) + dr, (cell & 7) + dc] as const)
      .filter(([row, col]) => onBoard(row, col))
      .map(([row, col]) => row * 8 + col),
  );
/** Bốn hướng thẳng rồi tới bốn hướng chéo. */
const DIRECTIONS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;
const KING_STEPS = stepsFrom(DIRECTIONS);
const KNIGHT_STEPS = stepsFrom([
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
]);
const RAYS = Array.from({ length: 64 }, (_, cell) =>
  DIRECTIONS.map(([dr, dc]) => {
    const ray: number[] = [];
    let [row, col] = [(cell >> 3) + dr, (cell & 7) + dc];
    for (; onBoard(row, col); row += dr, col += dc) ray.push(row * 8 + col);
    return ray;
  }),
);

/** Điểm cộng theo ô (Simplified Evaluation Function), nhìn từ phía trắng, hàng 8 trước. */
const SQUARES: Record<number, readonly number[]> = {
  [PAWN]: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5,
    10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20,
    -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  [KNIGHT]: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10,
    0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10,
    5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  [BISHOP]: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0,
    -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10,
    -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  [ROOK]: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0,
    0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0,
    5, 5, 0, 0, 0,
  ],
  [QUEEN]: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0,
    0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20,
  ],
};
const KING_MIDDLE = [
  -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40,
  -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30,
  -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0,
  10, 30, 20,
];

/** `PIECE_SQUARE[quân + 6][ô]`: giá trị quân tại ô đó, dương cho trắng. */
const PIECE_SQUARE = Array.from({ length: 13 }, (_, index) => {
  const piece = index - 6;
  const kind = Math.abs(piece);
  return Int32Array.from({ length: 64 }, (_, cell) => {
    if (piece === 0) return 0;
    const bonus = SQUARES[kind]?.[piece > 0 ? cell : cell ^ 56] ?? 0;
    return Math.sign(piece) * (VALUES[kind]! + bonus);
  });
});

const HASH_A = hashTable(13 * 64 + 16 + 65, seededRng(11));
const HASH_B = hashTable(13 * 64 + 16 + 65, seededRng(12));
const CASTLING_KEY = 13 * 64;
const EN_PASSANT_KEY = CASTLING_KEY + 16;

/** Quyền nhập thành mất khi có quân rời khỏi hoặc đi vào ô này. */
const CASTLING_LOSS: Record<number, number> = { 60: 3, 63: 1, 56: 2, 4: 12, 7: 4, 0: 8 };
const CASTLING_LETTERS = "KQkq";

type Undo = {
  move: number;
  captured: number;
  capturedAt: number;
  castling: number;
  enPassant: number;
  score: number;
  force: number;
  hashA: number;
  hashB: number;
};

/** Ô 0 là a8, ô 63 là h1. */
export class ChessPosition implements SearchPosition {
  readonly stalemateIsDraw = true;
  readonly cells = new Int8Array(64);
  /** 1 là trắng, -1 là đen. */
  turn: number;
  castling = 0;
  /** Ô mà tốt có thể ăn qua đường, -1 nếu không có. */
  enPassant: number;
  hashA = 0;
  hashB = 0;
  private score = 0;
  /** Tổng giá trị quân không phải tốt của hai bên: ít thì là cờ tàn. */
  private force = 0;
  private readonly kings = { white: 0, black: 0 };
  private readonly undos: Undo[] = [];

  constructor(board: string, turn: 0 | 1, castling: string, enPassant: number | null) {
    this.turn = turn === 0 ? 1 : -1;
    for (const letter of castling) this.castling |= 1 << CASTLING_LETTERS.indexOf(letter);
    this.enPassant = enPassant ?? -1;
    for (let cell = 0; cell < 64; cell++) {
      const piece = fromLetter(board[cell]!);
      if (piece) this.put(cell, piece);
    }
    this.toggleKeys();
  }

  get board(): string {
    return Array.from(this.cells, toLetter).join("");
  }
  get castlingRights(): string {
    return [...CASTLING_LETTERS].filter((_, bit) => this.castling & (1 << bit)).join("");
  }
  signature(): string {
    return `${this.board} ${this.turn} ${this.castling} ${this.enPassant}`;
  }

  private toggle(index: number): void {
    this.hashA ^= HASH_A[index]!;
    this.hashB ^= HASH_B[index]!;
  }
  private toggleKeys(): void {
    this.toggle(CASTLING_KEY + this.castling);
    if (this.enPassant >= 0) this.toggle(EN_PASSANT_KEY + this.enPassant);
  }
  private put(cell: number, piece: number): void {
    this.cells[cell] = piece;
    this.score += PIECE_SQUARE[piece + 6]![cell]!;
    const kind = Math.abs(piece);
    if (kind !== PAWN) this.force += VALUES[kind]!;
    if (kind === KING) this.kings[piece > 0 ? "white" : "black"] = cell;
    this.toggle((piece + 6) * 64 + cell);
  }
  private take(cell: number): number {
    const piece = this.cells[cell]!;
    this.cells[cell] = 0;
    this.score -= PIECE_SQUARE[piece + 6]![cell]!;
    const kind = Math.abs(piece);
    if (kind !== PAWN) this.force -= VALUES[kind]!;
    this.toggle((piece + 6) * 64 + cell);
    return piece;
  }

  kingOf(side: number): number {
    return side > 0 ? this.kings.white : this.kings.black;
  }

  /** Ô có đang bị bên `side` tấn công không. */
  attacked(cell: number, side: number): boolean {
    const { cells } = this;
    for (const from of KNIGHT_STEPS[cell]!) if (cells[from] === KNIGHT * side) return true;
    for (const from of KING_STEPS[cell]!) if (cells[from] === KING * side) return true;
    // Tốt trắng ăn lên trên (số hàng giảm) nên đứng ở hàng dưới ô bị ăn.
    const row = (cell >> 3) + side;
    const col = cell & 7;
    if (row >= 0 && row < 8) {
      if (col > 0 && cells[row * 8 + col - 1] === PAWN * side) return true;
      if (col < 7 && cells[row * 8 + col + 1] === PAWN * side) return true;
    }
    const rays = RAYS[cell]!;
    for (let direction = 0; direction < 8; direction++) {
      const slider = direction < 4 ? ROOK : BISHOP;
      for (const from of rays[direction]!) {
        const piece = cells[from]!;
        if (piece === 0) continue;
        if (piece === slider * side || piece === QUEEN * side) return true;
        break;
      }
    }
    return false;
  }
  inCheck(): boolean {
    return this.attacked(this.kingOf(this.turn), -this.turn);
  }

  moves(capturesOnly: boolean): number[] {
    const { cells, turn } = this;
    const out: number[] = [];
    const add = (from: number, to: number) => {
      const target = cells[to]!;
      if (target === 0 ? !capturesOnly : target * turn < 0) out.push(encodeMove(from, to));
    };
    for (let from = 0; from < 64; from++) {
      const piece = cells[from]! * turn;
      if (piece <= 0) continue;
      if (piece === PAWN) this.pawnMoves(from, capturesOnly, out);
      else if (piece === KNIGHT) for (const to of KNIGHT_STEPS[from]!) add(from, to);
      else if (piece === KING) for (const to of KING_STEPS[from]!) add(from, to);
      else {
        const rays = RAYS[from]!;
        const first = piece === BISHOP ? 4 : 0;
        const last = piece === ROOK ? 4 : 8;
        for (let direction = first; direction < last; direction++) {
          for (const to of rays[direction]!) {
            add(from, to);
            if (cells[to] !== 0) break;
          }
        }
      }
    }
    if (!capturesOnly) this.castlingMoves(out);
    return out;
  }

  private pawnMoves(from: number, capturesOnly: boolean, out: number[]): void {
    const { cells, turn } = this;
    const row = from >> 3;
    const col = from & 7;
    const ahead = from - 8 * turn;
    const promotes = row === (turn > 0 ? 1 : 6);
    const add = (to: number) => {
      if (!promotes) out.push(encodeMove(from, to));
      else for (const kind of [QUEEN, ROOK, BISHOP, KNIGHT]) out.push(encodeMove(from, to, kind));
    };
    if (cells[ahead] === 0 && (!capturesOnly || promotes)) {
      add(ahead);
      const doubled = ahead - 8 * turn;
      if (!capturesOnly && row === (turn > 0 ? 6 : 1) && cells[doubled] === 0) add(doubled);
    }
    if (col > 0 && this.pawnTakes(ahead - 1)) add(ahead - 1);
    if (col < 7 && this.pawnTakes(ahead + 1)) add(ahead + 1);
  }
  private pawnTakes(to: number): boolean {
    return this.cells[to]! * this.turn < 0 || to === this.enPassant;
  }

  private castlingMoves(out: number[]): void {
    const { cells, turn } = this;
    const home = turn > 0 ? 60 : 4;
    const rights = turn > 0 ? this.castling & 3 : this.castling >> 2;
    if (!rights || this.attacked(home, -turn)) return;
    // Ô vua đi qua phải an toàn; ô vua đến thì `make` kiểm.
    if (rights & 1 && !cells[home + 1] && !cells[home + 2] && !this.attacked(home + 1, -turn)) {
      out.push(encodeMove(home, home + 2));
    }
    const queenside = !cells[home - 1] && !cells[home - 2] && !cells[home - 3];
    if (rights & 2 && queenside && !this.attacked(home - 1, -turn)) {
      out.push(encodeMove(home, home - 2));
    }
  }

  captureOrder(move: number): number {
    const captured = Math.abs(this.cells[moveTo(move)]!);
    const gain = VALUES[captured]! + VALUES[movePromotion(move)]!;
    return gain && gain * 10 - Math.abs(this.cells[moveFrom(move)]!);
  }

  make(move: number): boolean {
    const from = moveFrom(move);
    const to = moveTo(move);
    const promotion = movePromotion(move);
    const { turn, castling, enPassant, score, force, hashA, hashB } = this;
    this.toggleKeys();

    const piece = this.take(from);
    const kind = Math.abs(piece);
    const capturedAt = kind === PAWN && to === enPassant ? to + 8 * turn : to;
    const captured = this.cells[capturedAt] ? this.take(capturedAt) : 0;
    this.put(to, promotion ? promotion * turn : piece);
    if (kind === KING && Math.abs(to - from) === 2) {
      const rookFrom = to > from ? to + 1 : to - 2;
      this.put((from + to) >> 1, this.take(rookFrom));
    }

    this.castling &= ~((CASTLING_LOSS[from] ?? 0) | (CASTLING_LOSS[to] ?? 0));
    this.enPassant = -1;
    if (kind === PAWN && Math.abs(to - from) === 16) {
      const col = to & 7;
      const enemyPawn = -PAWN * turn;
      // Chỉ ghi khi có tốt đứng cạnh, để hai thế giống nhau không bị coi là khác nhau.
      if (
        (col > 0 && this.cells[to - 1] === enemyPawn) ||
        (col < 7 && this.cells[to + 1] === enemyPawn)
      ) {
        this.enPassant = (from + to) >> 1;
      }
    }
    this.toggleKeys();
    this.toggleTurn();
    this.undos.push({
      move,
      captured,
      capturedAt,
      castling,
      enPassant,
      score,
      force,
      hashA,
      hashB,
    });
    if (!this.attacked(this.kingOf(turn), -turn)) return true;
    this.undo();
    return false;
  }

  private toggleTurn(): void {
    this.turn = -this.turn;
    this.hashA ^= 0x5bd1e995;
    this.hashB ^= 0x1b873593;
  }

  undo(): void {
    const last = this.undos.pop()!;
    const from = moveFrom(last.move);
    const to = moveTo(last.move);
    this.turn = -this.turn;
    const { cells, turn } = this;
    const piece = movePromotion(last.move) ? PAWN * turn : cells[to]!;
    cells[to] = 0;
    cells[from] = piece;
    if (last.captured) cells[last.capturedAt] = last.captured;
    if (Math.abs(piece) === KING) {
      this.kings[turn > 0 ? "white" : "black"] = from;
      if (Math.abs(to - from) === 2) {
        const passed = (from + to) >> 1;
        cells[to > from ? to + 1 : to - 2] = cells[passed]!;
        cells[passed] = 0;
      }
    }
    this.castling = last.castling;
    this.enPassant = last.enPassant;
    this.score = last.score;
    this.force = last.force;
    this.hashA = last.hashA;
    this.hashB = last.hashB;
  }

  evaluate(): number {
    const { white, black } = this.kings;
    let { score } = this;
    if (this.force > 2600) {
      score += KING_MIDDLE[white]! - KING_MIDDLE[black ^ 56]!;
    } else {
      // Cờ tàn: vua ra giữa bàn; bên hơn quân dồn vua kia ra mép và áp sát.
      score += (edgeDistance(white) - edgeDistance(black)) * 12;
      if (Math.abs(score) > 300) score += Math.sign(score) * (14 - distance(white, black)) * 6;
    }
    return score * this.turn;
  }
}

const edgeDistance = (cell: number) =>
  Math.min(cell >> 3, 7 - (cell >> 3)) + Math.min(cell & 7, 7 - (cell & 7));
const distance = (a: number, b: number) =>
  Math.abs((a >> 3) - (b >> 3)) + Math.abs((a & 7) - (b & 7));
