export const CARO_SIZE = 15;
const CELL_COUNT = CARO_SIZE * CARO_SIZE;

export type CaroRule = "free" | "blocked";
export type CaroState = {
  /** -1 trống, còn lại là số ghế. */
  cells: number[];
  rule: CaroRule;
  turn: number;
  moveCount: number;
  lastMove: number | null;
  winner: number | null;
  winLine: number[];
};

export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

export function createCaroState(rule: CaroRule, startSeat: number): CaroState {
  return {
    cells: Array.from({ length: CELL_COUNT }, () => -1),
    rule,
    turn: startSeat,
    moveCount: 0,
    lastMove: null,
    winner: null,
    winLine: [],
  };
}

/**
 * Đường thắng đi qua `cell`, hoặc `null`. Luật "blocked" (chặn hai đầu): đúng 5 quân mà
 * cả hai đầu đều bị ĐỐI THỦ chặn thì không tính; mép bàn không phải là chặn.
 */
export function findWinLine(
  cells: ArrayLike<number>,
  cell: number,
  rule: CaroRule,
): number[] | null {
  const player = cells[cell]!;
  if (player < 0) return null;
  const row = Math.floor(cell / CARO_SIZE);
  const col = cell % CARO_SIZE;

  for (const [dr, dc] of DIRECTIONS) {
    const line = [cell];
    let blockedEnds = 0;
    for (const sign of [-1, 1]) {
      let r = row + dr * sign;
      let c = col + dc * sign;
      while (r >= 0 && r < CARO_SIZE && c >= 0 && c < CARO_SIZE) {
        const value = cells[r * CARO_SIZE + c]!;
        if (value !== player) {
          if (value >= 0) blockedEnds++;
          break;
        }
        line.push(r * CARO_SIZE + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length < 5) continue;
    if (rule === "blocked" && line.length === 5 && blockedEnds === 2) continue;
    return line.sort((a, b) => a - b);
  }
  return null;
}

export function placeStone(state: CaroState, seat: number, cell: number): CaroState {
  const cells = [...state.cells];
  cells[cell] = seat;
  const winLine = findWinLine(cells, cell, state.rule);
  return {
    ...state,
    cells,
    turn: 1 - seat,
    moveCount: state.moveCount + 1,
    lastMove: cell,
    winner: winLine ? seat : null,
    winLine: winLine ?? [],
  };
}

export function isCaroDraw(state: CaroState): boolean {
  return state.winner === null && state.moveCount >= CELL_COUNT;
}
