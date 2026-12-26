import type { BoardEntry, PieceLetters } from "../board-record";
import {
  checkedKing,
  chessTargets,
  createChessState,
  decodeChessMove,
  playChessMove,
  type ChessMove,
  type ChessState,
} from "./logic";

export type ChessKind = "p" | "n" | "b" | "r" | "q" | "k";

export const cellName = (cell: number) => `${"abcdefgh"[cell % 8]}${8 - Math.floor(cell / 8)}`;

/** Lối ghi đại số: Mf3, Txe5, O-O, e8=H+. `letters` là chữ viết tắt của quân theo ngôn ngữ. */
function notate(
  state: ChessState,
  { from, to, promotion }: ChessMove,
  isCapture: boolean,
  letters: PieceLetters<ChessKind>,
): string {
  const letter = state.board[from]!;
  const kind = letter.toLowerCase() as ChessKind;
  if (kind === "k" && Math.abs(to - from) === 2) return to > from ? "O-O" : "O-O-O";
  const mark = isCapture ? "x" : "";
  if (kind === "p") {
    const start = isCapture ? cellName(from)[0] : "";
    return `${start}${mark}${cellName(to)}${promotion ? `=${letters[promotion]}` : ""}`;
  }
  // Hai quân cùng loại cùng tới được ô này thì ghi thêm cột, hoặc hàng nếu trùng cột.
  const rivals = Object.entries(chessTargets(state)).flatMap(([cell, targets]) =>
    Number(cell) !== from && state.board[Number(cell)] === letter && targets.includes(to)
      ? [Number(cell)]
      : [],
  );
  const sameFile = rivals.some((cell) => cell % 8 === from % 8);
  const origin = rivals.length === 0 ? "" : cellName(from)[sameFile ? 1 : 0];
  return `${letters[kind]}${origin}${mark}${cellName(to)}`;
}

/** Dựng lại mọi thế từ đầu ván; phần tử đầu là bàn lúc chưa đi. */
export function chessRecord(moves: number[], letters: PieceLetters<ChessKind>): BoardEntry[] {
  let state = createChessState(0);
  const entries: BoardEntry[] = [
    { board: state.board, slides: [], captured: null, check: null, text: "" },
  ];
  for (const code of moves) {
    const move = decodeChessMove(code);
    const next = playChessMove(state, move);
    if (!next) break;
    const { from, to } = move;
    const kind = state.board[from]!.toLowerCase();
    const taken = state.board[to]!;
    const enPassant = kind === "p" && taken === "." && from % 8 !== to % 8;
    const captured = enPassant ? (state.turn === 0 ? "p" : "P") : taken === "." ? null : taken;
    const slides = [{ from, to }];
    if (kind === "k" && Math.abs(to - from) === 2) {
      slides.push(to > from ? { from: to + 1, to: to - 1 } : { from: to - 2, to: to + 1 });
    }
    const check = checkedKing(next);
    const suffix = next.ending?.reason === "checkmate" ? "#" : check === null ? "" : "+";
    entries.push({
      board: next.board,
      slides,
      captured,
      check,
      text: notate(state, move, captured !== null, letters) + suffix,
    });
    state = next;
  }
  return entries;
}
