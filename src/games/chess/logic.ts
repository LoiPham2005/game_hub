import {
  chooseBoardMove,
  encodeMove,
  legalMoves,
  moveFrom,
  movePromotion,
  moveTo,
} from "../board-search";
import type { BotLevel, Rng } from "../types";
import { BISHOP, ChessPosition, KNIGHT, QUEEN, ROOK } from "./position";

export const PROMOTIONS = ["q", "r", "b", "n"] as const;
export type Promotion = (typeof PROMOTIONS)[number];
const PROMOTION_KINDS: Record<Promotion, number> = { q: QUEEN, r: ROOK, b: BISHOP, n: KNIGHT };

export type ChessMove = { from: number; to: number; promotion?: Promotion };
export type ChessEnding = "checkmate" | "stalemate" | "repetition" | "quiet" | "material";

export type ChessState = {
  /** 64 ký tự từ a8 tới h1: chữ hoa là trắng, chữ thường là đen, "." là trống. */
  board: string;
  /** 0 là trắng, 1 là đen. */
  turn: 0 | 1;
  whiteSeat: number;
  castling: string;
  enPassant: number | null;
  /** Số nước liền không ăn quân, không đi tốt (mỗi bên đi tính một). */
  quiet: number;
  /** Các thế từ lần ăn quân hoặc đi tốt gần nhất. */
  history: string[];
  lastMove: { from: number; to: number } | null;
  /** Mọi nước từ đầu ván, gói bằng `encodeMove`; đủ để dựng lại từng thế khi xem lại ván. */
  moves: number[];
  ending: { reason: ChessEnding; winnerSeat: number | null } | null;
};

export const CHESS_START = "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR";
const QUIET_LIMIT = 100;

export function createChessState(whiteSeat: number): ChessState {
  const state: ChessState = {
    board: CHESS_START,
    turn: 0,
    whiteSeat,
    castling: "KQkq",
    enPassant: null,
    quiet: 0,
    history: [],
    lastMove: null,
    moves: [],
    ending: null,
  };
  return { ...state, history: [positionOf(state).signature()] };
}

export const positionOf = (state: ChessState) =>
  new ChessPosition(state.board, state.turn, state.castling, state.enPassant);

export const seatOfSide = (state: Pick<ChessState, "whiteSeat">, side: 0 | 1) =>
  side === 0 ? state.whiteSeat : 1 - state.whiteSeat;

/** Không bên nào còn đủ quân để chiếu hết: chỉ còn vua, hoặc vua với một mã / một tượng. */
function lacksMaterial(board: string): boolean {
  const others = board.replace(/[.Kk]/g, "").toLowerCase();
  return others === "" || others === "n" || others === "b";
}

function endingOf(state: ChessState, position: ChessPosition): ChessState["ending"] {
  if (legalMoves(position).length === 0) {
    if (!position.inCheck()) return { reason: "stalemate", winnerSeat: null };
    return { reason: "checkmate", winnerSeat: seatOfSide(state, state.turn === 0 ? 1 : 0) };
  }
  if (lacksMaterial(state.board)) return { reason: "material", winnerSeat: null };
  const current = state.history.at(-1);
  if (state.history.filter((key) => key === current).length >= 3) {
    return { reason: "repetition", winnerSeat: null };
  }
  return state.quiet >= QUIET_LIMIT ? { reason: "quiet", winnerSeat: null } : null;
}

/** Trả `null` nếu nước đi trái luật. */
export function playChessMove(state: ChessState, move: ChessMove): ChessState | null {
  const position = positionOf(state);
  const code = encodeMove(move.from, move.to, move.promotion ? PROMOTION_KINDS[move.promotion] : 0);
  if (!position.moves(false).includes(code) || !position.make(code)) return null;

  const irreversible =
    state.board[move.to] !== "." || state.board[move.from]!.toLowerCase() === "p";
  const next: ChessState = {
    ...state,
    board: position.board,
    turn: state.turn === 0 ? 1 : 0,
    castling: position.castlingRights,
    enPassant: position.enPassant < 0 ? null : position.enPassant,
    quiet: irreversible ? 0 : state.quiet + 1,
    history: [...(irreversible ? [] : state.history), position.signature()],
    lastMove: { from: move.from, to: move.to },
    moves: [...state.moves, code],
  };
  return { ...next, ending: endingOf(next, position) };
}

/** Ô đến của từng quân đi được, theo ô đang đứng. */
export function chessTargets(state: ChessState): Record<number, number[]> {
  const targets: Record<number, number[]> = {};
  for (const move of legalMoves(positionOf(state))) {
    const list = (targets[moveFrom(move)] ??= []);
    if (!list.includes(moveTo(move))) list.push(moveTo(move));
  }
  return targets;
}

/** Ô của vua đang bị chiếu. */
export function checkedKing(state: ChessState): number | null {
  const position = positionOf(state);
  return position.inCheck() ? position.kingOf(position.turn) : null;
}

export function chooseChessMove(
  state: ChessState,
  level: BotLevel,
  rng: Rng,
  budgetMs?: number,
): ChessMove {
  const seen = new Set(state.history);
  return decodeChessMove(chooseBoardMove(positionOf(state), seen, level, rng, budgetMs));
}

export function decodeChessMove(code: number): ChessMove {
  const promotion = PROMOTIONS.find((key) => PROMOTION_KINDS[key] === movePromotion(code));
  return { from: moveFrom(code), to: moveTo(code), ...(promotion ? { promotion } : {}) };
}
