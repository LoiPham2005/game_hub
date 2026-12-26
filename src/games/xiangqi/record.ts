import type { BoardEntry, PieceLetters } from "../board-record";
import { moveFrom, moveTo } from "../board-search";
import { checkedGeneral, createXiangqiState, playXiangqiMove } from "./logic";

export type XiangqiKind = "k" | "a" | "b" | "n" | "r" | "c" | "p";
export type XiangqiLetters = PieceLetters<
  XiangqiKind | "forward" | "back" | "level" | "front" | "rear"
>;

/** Lối ghi cờ tướng: "P2-5" là pháo cột 2 bình 5, "M8.7" là mã cột 8 tiến 7, "X9/1" là xe thoái 1. */
function notate(board: string, from: number, to: number, letters: XiangqiLetters): string {
  const letter = board[from]!;
  const isRed = letter === letter.toUpperCase();
  const kind = letter.toLowerCase() as XiangqiKind;
  // Mỗi bên đếm cột từ phải sang trái theo phía mình.
  const fileOf = (cell: number) => (isRed ? 9 - (cell % 9) : (cell % 9) + 1);
  const rowsForward = (Math.floor(from / 9) - Math.floor(to / 9)) * (isRed ? 1 : -1);
  const way = rowsForward === 0 ? "level" : rowsForward > 0 ? "forward" : "back";
  const isDiagonal = kind === "a" || kind === "b" || kind === "n";
  const goal = way === "level" || isDiagonal ? fileOf(to) : Math.abs(rowsForward);

  // Hai quân cùng loại chung một cột: ghi trước / sau thay cho số cột.
  const twins = Array.from(board, (other, cell) => ({ other, cell })).filter(
    ({ other, cell }) => other === letter && cell !== from && cell % 9 === from % 9,
  );
  const isFront = twins.every(({ cell }) => (isRed ? from < cell : from > cell));
  const place = twins.length === 0 ? fileOf(from) : letters[isFront ? "front" : "rear"];
  return `${letters[kind]}${place}${letters[way]}${goal}`;
}

/** Dựng lại mọi thế từ đầu ván; phần tử đầu là bàn lúc chưa đi. */
export function xiangqiRecord(moves: number[], letters: XiangqiLetters): BoardEntry[] {
  let state = createXiangqiState(0);
  const entries: BoardEntry[] = [
    { board: state.board, slides: [], captured: null, check: null, text: "" },
  ];
  for (const code of moves) {
    const [from, to] = [moveFrom(code), moveTo(code)];
    const next = playXiangqiMove(state, { from, to });
    if (!next) break;
    const taken = state.board[to]!;
    entries.push({
      board: next.board,
      slides: [{ from, to }],
      captured: taken === "." ? null : taken,
      check: checkedGeneral(next),
      text: notate(state.board, from, to, letters),
    });
    state = next;
  }
  return entries;
}
