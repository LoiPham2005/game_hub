import { encodeMove, hashTable, moveFrom, moveTo, type SearchPosition } from "../board-search";
import { seededRng } from "../rng";

export const COLS = 9;
export const ROWS = 10;
const CELLS = COLS * ROWS;

/** Tướng, sĩ, tượng, mã, xe, pháo, tốt. Quân đỏ số dương, đen số âm, 0 là ô trống. */
const [GENERAL, ADVISOR, ELEPHANT, HORSE, CHARIOT, CANNON, SOLDIER] = [1, 2, 3, 4, 5, 6, 7];
const LETTERS = ".KABNRCP";
const VALUES = [0, 0, 180, 190, 420, 900, 450, 90];

const toLetter = (piece: number) => (piece < 0 ? LETTERS[-piece]!.toLowerCase() : LETTERS[piece]!);
const fromLetter = (letter: string) => {
  const kind = LETTERS.indexOf(letter.toUpperCase());
  return letter === letter.toUpperCase() ? kind : -kind;
};

const onBoard = (row: number, col: number) => row >= 0 && row < ROWS && col >= 0 && col < COLS;
const rowOf = (cell: number) => Math.floor(cell / COLS);
/** Đỏ ở nửa dưới (hàng 5–9), đen ở nửa trên. */
const ownHalf = (row: number, side: number) => (side > 0 ? row >= 5 : row <= 4);
const inPalace = (row: number, col: number, side: number) =>
  col >= 3 && col <= 5 && (side > 0 ? row >= 7 : row <= 2);

const STRAIGHT = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
const DIAGONAL = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;

type Step = { to: number; block: number };
const perCell = <T>(build: (row: number, col: number) => T) =>
  Array.from({ length: CELLS }, (_, cell) => build(rowOf(cell), cell % COLS));

const RAYS = perCell((row, col) =>
  STRAIGHT.map(([dr, dc]) => {
    const ray: number[] = [];
    for (let r = row + dr, c = col + dc; onBoard(r, c); r += dr, c += dc) ray.push(r * COLS + c);
    return ray;
  }),
);
/** Mã đi từ ô này; `block` là ô cản chân. */
const HORSE_STEPS: Step[][] = perCell((row, col) =>
  STRAIGHT.flatMap(([dr, dc]) =>
    [-1, 1].flatMap((side) => {
      const r = row + dr * 2 + (dr === 0 ? side : 0);
      const c = col + dc * 2 + (dc === 0 ? side : 0);
      return onBoard(r, c) ? [{ to: r * COLS + c, block: (row + dr) * COLS + col + dc }] : [];
    }),
  ),
);
/** Ô mà mã đứng thì ăn được ô này. Chân bị cản nằm cạnh con mã nên không dùng chung bảng trên. */
const HORSE_ATTACKERS: Step[][] = perCell(() => []);
HORSE_STEPS.forEach((steps, from) => {
  for (const { to, block } of steps) HORSE_ATTACKERS[to]!.push({ to: from, block });
});

/** Bước của tướng, sĩ, tượng, tốt theo phe: `[đỏ, đen]`. */
const forSides = (build: (row: number, col: number, side: number) => Step[]) =>
  [1, -1].map((side) => perCell((row, col) => build(row, col, side)));
const palaceSteps = (deltas: readonly (readonly [number, number])[]) =>
  forSides((row, col, side) =>
    deltas
      .filter(([dr, dc]) => inPalace(row + dr, col + dc, side))
      .map(([dr, dc]) => ({ to: (row + dr) * COLS + col + dc, block: -1 })),
  );
const LIMITED_STEPS: Record<number, Step[][][]> = {
  [GENERAL]: palaceSteps(STRAIGHT),
  [ADVISOR]: palaceSteps(DIAGONAL),
  [ELEPHANT]: forSides((row, col, side) =>
    DIAGONAL.filter(
      ([dr, dc]) => onBoard(row + dr * 2, col + dc * 2) && ownHalf(row + dr * 2, side),
    ).map(([dr, dc]) => ({
      to: (row + dr * 2) * COLS + col + dc * 2,
      block: (row + dr) * COLS + col + dc,
    })),
  ),
  [SOLDIER]: forSides((row, col, side) =>
    [[-side, 0], ...(ownHalf(row, side) ? [] : [[0, -1] as const, [0, 1] as const])]
      .filter(([dr, dc]) => onBoard(row + dr, col + dc))
      .map(([dr, dc]) => ({ to: (row + dr) * COLS + col + dc, block: -1 })),
  ),
};

/** Điểm cộng theo ô, nhìn từ phía đỏ. */
function squareBonus(kind: number, row: number, col: number): number {
  const center = 4 - Math.abs(col - 4);
  const advance = 9 - row;
  switch (kind) {
    case GENERAL:
      return row === 9 ? center * 4 : -20;
    case ADVISOR:
      return row === 8 ? 12 : 4;
    case ELEPHANT:
      return row === 7 && col === 4 ? 20 : row === 9 ? 8 : 0;
    case HORSE:
      return center * 6 + Math.min(advance, 7) * 8 - (row === 9 ? 25 : 0) - (row === 0 ? 40 : 0);
    case CHARIOT:
      return center * 4 + (row === 9 ? -15 : 10) + (row <= 4 ? 12 : 0);
    case CANNON:
      return center * 5 + (row === 7 ? 10 : 0) + (row <= 1 ? 15 : 0);
    default:
      // Tốt qua sông mới đáng giá, tới đáy bàn thì hết tác dụng.
      if (row > 4) return row === 6 ? 0 : 12;
      return row === 0 ? 20 : 70 + center * 12 + (row <= 3 ? 25 : 0);
  }
}

const PIECE_SQUARE = Array.from({ length: 15 }, (_, index) => {
  const piece = index - 7;
  const kind = Math.abs(piece);
  return Int32Array.from({ length: CELLS }, (_, cell) => {
    if (piece === 0) return 0;
    const row = piece > 0 ? rowOf(cell) : ROWS - 1 - rowOf(cell);
    return Math.sign(piece) * (VALUES[kind]! + squareBonus(kind, row, cell % COLS));
  });
});
const HASH_A = hashTable(15 * CELLS, seededRng(21));
const HASH_B = hashTable(15 * CELLS, seededRng(22));

type Undo = { move: number; captured: number; score: number; hashA: number; hashB: number };

/** Ô 0 là góc trên bên trái phía đen, đỏ đi từ dưới lên. */
export class XiangqiPosition implements SearchPosition {
  readonly stalemateIsDraw = false;
  readonly cells = new Int8Array(CELLS);
  /** 1 là đỏ, -1 là đen. */
  turn: number;
  hashA = 0;
  hashB = 0;
  private score = 0;
  private readonly generals = { red: 0, black: 0 };
  private readonly undos: Undo[] = [];

  constructor(board: string, turn: 0 | 1) {
    this.turn = turn === 0 ? 1 : -1;
    for (let cell = 0; cell < CELLS; cell++) {
      const piece = fromLetter(board[cell]!);
      if (piece) this.put(cell, piece);
    }
  }

  get board(): string {
    return Array.from(this.cells, toLetter).join("");
  }
  signature(): string {
    return `${this.board} ${this.turn}`;
  }
  generalOf(side: number): number {
    return side > 0 ? this.generals.red : this.generals.black;
  }

  private count(cell: number, piece: number, sign: number): void {
    this.score += sign * PIECE_SQUARE[piece + 7]![cell]!;
    this.hashA ^= HASH_A[(piece + 7) * CELLS + cell]!;
    this.hashB ^= HASH_B[(piece + 7) * CELLS + cell]!;
  }
  private put(cell: number, piece: number): void {
    this.cells[cell] = piece;
    if (piece === GENERAL) this.generals.red = cell;
    if (piece === -GENERAL) this.generals.black = cell;
    this.count(cell, piece, 1);
  }

  /** Bên sắp đi có bị chiếu không; hai tướng nhìn thẳng mặt nhau cũng tính là bị chiếu. */
  inCheck(): boolean {
    return this.threatened(this.turn);
  }
  private threatened(side: number): boolean {
    const { cells } = this;
    const general = this.generalOf(side);
    for (const ray of RAYS[general]!) {
      let screened = false;
      for (const cell of ray) {
        const piece = cells[cell]! * -side;
        if (piece === 0) continue;
        if (!screened) {
          if (piece === CHARIOT || piece === GENERAL) return true;
          screened = true;
        } else {
          if (piece === CANNON) return true;
          break;
        }
      }
    }
    for (const { to, block } of HORSE_ATTACKERS[general]!) {
      if (cells[to] === -side * HORSE && cells[block] === 0) return true;
    }
    const soldier = -side * SOLDIER;
    // Tốt đối phương đứng ngang hoặc đứng ngay phía trước tướng.
    return (
      cells[general - 1] === soldier ||
      cells[general + 1] === soldier ||
      cells[general - side * COLS] === soldier
    );
  }

  moves(capturesOnly: boolean): number[] {
    const { cells, turn } = this;
    const out: number[] = [];
    const add = (from: number, to: number) => {
      const target = cells[to]!;
      if (target === 0 ? !capturesOnly : target * turn < 0) out.push(encodeMove(from, to));
    };
    for (let from = 0; from < CELLS; from++) {
      const kind = cells[from]! * turn;
      if (kind <= 0) continue;
      if (kind === CHARIOT) {
        for (const ray of RAYS[from]!) {
          for (const to of ray) {
            add(from, to);
            if (cells[to] !== 0) break;
          }
        }
      } else if (kind === CANNON) {
        for (const ray of RAYS[from]!) {
          let screened = false;
          for (const to of ray) {
            const empty = cells[to] === 0;
            if (!screened) {
              if (empty) add(from, to);
              else screened = true;
            } else if (!empty) {
              add(from, to);
              break;
            }
          }
        }
      } else {
        const steps =
          kind === HORSE ? HORSE_STEPS[from]! : LIMITED_STEPS[kind]![turn > 0 ? 0 : 1]![from]!;
        for (const { to, block } of steps) if (block < 0 || cells[block] === 0) add(from, to);
      }
    }
    return out;
  }

  captureOrder(move: number): number {
    const captured = Math.abs(this.cells[moveTo(move)]!);
    return captured && VALUES[captured]! * 10 + 10 - Math.abs(this.cells[moveFrom(move)]!);
  }

  make(move: number): boolean {
    const from = moveFrom(move);
    const to = moveTo(move);
    const { cells, turn, score, hashA, hashB } = this;
    const piece = cells[from]!;
    const captured = cells[to]!;
    this.count(from, piece, -1);
    if (captured) this.count(to, captured, -1);
    cells[from] = 0;
    this.put(to, piece);
    this.turn = -turn;
    this.hashA ^= 0x5bd1e995;
    this.hashB ^= 0x1b873593;
    this.undos.push({ move, captured, score, hashA, hashB });
    if (!this.threatened(turn)) return true;
    this.undo();
    return false;
  }

  undo(): void {
    const { move, captured, score, hashA, hashB } = this.undos.pop()!;
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = this.cells[to]!;
    this.cells[from] = piece;
    this.cells[to] = captured;
    if (piece === GENERAL) this.generals.red = from;
    if (piece === -GENERAL) this.generals.black = from;
    this.turn = -this.turn;
    Object.assign(this, { score, hashA, hashB });
  }

  evaluate(): number {
    return this.score * this.turn;
  }
}
