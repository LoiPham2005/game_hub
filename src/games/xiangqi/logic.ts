import { chooseBoardMove, encodeMove, legalMoves, moveFrom, moveTo } from "../board-search";
import type { BotLevel, Rng } from "../types";
import { XiangqiPosition } from "./position";

export type XiangqiMove = { from: number; to: number };
export type XiangqiEnding = "checkmate" | "stalemate" | "perpetual" | "repetition" | "quiet";

export type XiangqiState = {
  /** 90 ký tự từ góc trên bên trái: chữ hoa là đỏ, chữ thường là đen, "." là trống. */
  board: string;
  /** 0 là đỏ, 1 là đen. */
  turn: 0 | 1;
  redSeat: number;
  /** Các thế từ lần ăn quân gần nhất; `check` là bên sắp đi đang bị chiếu. */
  history: { key: string; check: boolean }[];
  lastMove: XiangqiMove | null;
  /** Mọi nước từ đầu ván, gói bằng `encodeMove`, để xem lại ván. */
  moves: number[];
  ending: { reason: XiangqiEnding; winnerSeat: number | null } | null;
};

export const XIANGQI_START = [
  "rnbakabnr",
  ".........",
  ".c.....c.",
  "p.p.p.p.p",
  ".........",
  ".........",
  "P.P.P.P.P",
  ".C.....C.",
  ".........",
  "RNBAKABNR",
].join("");
/** 60 nước mỗi bên không ăn quân thì hoà. */
const QUIET_LIMIT = 120;

export function createXiangqiState(redSeat: number): XiangqiState {
  const key = new XiangqiPosition(XIANGQI_START, 0).signature();
  return {
    board: XIANGQI_START,
    turn: 0,
    redSeat,
    history: [{ key, check: false }],
    lastMove: null,
    moves: [],
    ending: null,
  };
}

const positionOf = (state: XiangqiState) => new XiangqiPosition(state.board, state.turn);

export const seatOfSide = (state: Pick<XiangqiState, "redSeat">, side: 0 | 1) =>
  side === 0 ? state.redSeat : 1 - state.redSeat;

function endingOf(state: XiangqiState, position: XiangqiPosition): XiangqiState["ending"] {
  const { history, turn } = state;
  const mover = seatOfSide(state, turn);
  const other = 1 - mover;
  if (legalMoves(position).length === 0) {
    return { reason: position.inCheck() ? "checkmate" : "stalemate", winnerSeat: other };
  }
  const current = history.at(-1)!;
  const repeats = history.flatMap(({ key }, index) => (key === current.key ? [index] : []));
  if (repeats.length >= 3) {
    // Từ lần gặp đầu tới giờ, bên nào nước nào cũng chiếu thì bên đó thua (trường chiếu).
    const loop = history.slice(repeats[0]! + 1);
    const alwaysChecked = (parity: number) =>
      loop.filter((_, index) => (loop.length - 1 - index) % 2 === parity).every((p) => p.check);
    const moverChecked = alwaysChecked(0);
    if (moverChecked !== alwaysChecked(1)) {
      return { reason: "perpetual", winnerSeat: moverChecked ? mover : other };
    }
    return { reason: "repetition", winnerSeat: null };
  }
  return history.length > QUIET_LIMIT ? { reason: "quiet", winnerSeat: null } : null;
}

/** Trả `null` nếu nước đi trái luật. */
export function playXiangqiMove(state: XiangqiState, move: XiangqiMove): XiangqiState | null {
  const position = positionOf(state);
  const code = encodeMove(move.from, move.to);
  if (!position.moves(false).includes(code) || !position.make(code)) return null;
  const entry = { key: position.signature(), check: position.inCheck() };
  const next: XiangqiState = {
    ...state,
    board: position.board,
    turn: state.turn === 0 ? 1 : 0,
    history: state.board[move.to] === "." ? [...state.history, entry] : [entry],
    lastMove: { from: move.from, to: move.to },
    moves: [...state.moves, code],
  };
  return { ...next, ending: endingOf(next, position) };
}

/** Ô đến của từng quân đi được, theo ô đang đứng. */
export function xiangqiTargets(state: XiangqiState): Record<number, number[]> {
  const targets: Record<number, number[]> = {};
  for (const move of legalMoves(positionOf(state))) {
    (targets[moveFrom(move)] ??= []).push(moveTo(move));
  }
  return targets;
}

/** Ô của tướng đang bị chiếu. */
export function checkedGeneral(state: XiangqiState): number | null {
  const position = positionOf(state);
  return position.inCheck() ? position.generalOf(position.turn) : null;
}

export function chooseXiangqiMove(
  state: XiangqiState,
  level: BotLevel,
  rng: Rng,
  budgetMs?: number,
): XiangqiMove {
  const seen = new Set(state.history.map(({ key }) => key));
  const code = chooseBoardMove(positionOf(state), seen, level, rng, budgetMs);
  return { from: moveFrom(code), to: moveTo(code) };
}
