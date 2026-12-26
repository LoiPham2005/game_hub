import { describe, expect, it } from "vitest";
import { encodeMove } from "./board-search";
import { createChessState, playChessMove, type Promotion } from "./chess/logic";
import { cellName, chessRecord } from "./chess/record";
import { createXiangqiState, playXiangqiMove } from "./xiangqi/logic";
import { xiangqiRecord } from "./xiangqi/record";

const CHESS_LETTERS = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };
const XIANGQI_LETTERS = {
  ...{ k: "Tg", a: "S", b: "T", n: "M", r: "X", c: "P", p: "B" },
  ...{ forward: ".", back: "/", level: "-", front: "t", rear: "s" },
};
const cellOf = (name: string) => (8 - Number(name[1])) * 8 + "abcdefgh".indexOf(name[0]!);

/** "e2e4 e7e8q": đi từng nước theo tên ô. */
function playChess(line: string) {
  return line.split(" ").reduce((state, step) => {
    const move = { from: cellOf(step.slice(0, 2)), to: cellOf(step.slice(2, 4)) };
    const promotion = step[4] as Promotion | undefined;
    const next = playChessMove(state, { ...move, ...(promotion && { promotion }) });
    expect(next, step).not.toBeNull();
    return next!;
  }, createChessState(0));
}
const chessTexts = (line: string) =>
  chessRecord(playChess(line).moves, CHESS_LETTERS).map(({ text }) => text);

describe("chess record", () => {
  it("names cells", () => {
    expect([0, 63, 36].map(cellName)).toEqual(["a8", "h1", "e4"]);
  });

  it("replays to the same board and writes castling and captures", () => {
    const line = "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 e1g1 d8d4 f3d4";
    const state = playChess(line);
    const record = chessRecord(state.moves, CHESS_LETTERS);
    expect(record.at(-1)!.board).toBe(state.board);
    expect(record.map(({ text }) => text).join(" ")).toBe(
      " e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O Qd4 Nxd4",
    );
    expect(record[7]).toMatchObject({ captured: "n", check: null });
    // Nhập thành: vua và xe cùng trượt.
    expect(record[9]!.slides).toEqual([
      { from: cellOf("e1"), to: cellOf("g1") },
      { from: cellOf("h1"), to: cellOf("f1") },
    ]);
  });

  it("tells twin pieces apart, and handles en passant, promotion and mate", () => {
    expect(chessTexts("g1f3 a7a6 d2d3 a6a5 b1d2").at(-1)).toBe("Nbd2");
    const passing = playChess("e2e4 a7a6 e4e5 d7d5 e5d6");
    expect(chessRecord(passing.moves, CHESS_LETTERS).at(-1)).toMatchObject({
      text: "exd6",
      captured: "p",
    });
    expect(chessTexts("a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q").at(-1)).toBe("bxa8=Q");
    const mate = chessRecord(playChess("f2f3 e7e5 g2g4 d8h4").moves, CHESS_LETTERS).at(-1);
    expect(mate).toMatchObject({ text: "Qh4#", check: cellOf("e1") });
  });

  it("stops at a move that does not fit", () => {
    expect(chessRecord([encodeMove(0, 40)], CHESS_LETTERS)).toHaveLength(1);
  });
});

describe("xiangqi record", () => {
  it("writes moves the Vietnamese way for both sides", () => {
    const at = (row: number, col: number) => row * 9 + col;
    const recordOf = (steps: [number, number][]) => {
      const state = steps.reduce(
        (current, [from, to]) => playXiangqiMove(current, { from, to })!,
        createXiangqiState(0),
      );
      const record = xiangqiRecord(state.moves, XIANGQI_LETTERS);
      expect(record.at(-1)!.board).toBe(state.board);
      return record;
    };
    const opening = recordOf([
      [at(7, 7), at(7, 4)], // pháo 2 bình 5
      [at(0, 7), at(2, 6)], // mã 8 tiến 7
      [at(9, 7), at(7, 6)], // mã 2 tiến 3
      [at(3, 0), at(4, 0)], // tốt 1 tiến 1
      [at(7, 4), at(3, 4)], // pháo 5 tiến 4, ăn tốt
      [at(4, 0), at(5, 0)],
      [at(7, 1), at(7, 4)], // pháo 8 bình 5
    ]);
    expect(opening.map(({ text }) => text).join(" ")).toBe(" P2-5 M8.7 M2.3 B1.1 P5.4 B1.1 P8-5");
    expect(opening[5]).toMatchObject({ captured: "p", check: null });

    const twins = recordOf([
      [at(7, 1), at(5, 1)],
      [at(3, 0), at(4, 0)],
      [at(7, 7), at(7, 1)],
      [at(4, 0), at(5, 0)],
      [at(5, 1), at(6, 1)], // hai pháo chung cột 8: pháo trước thoái 1
      [at(3, 8), at(4, 8)],
      [at(7, 1), at(8, 1)],
    ]);
    expect(twins.map(({ text }) => text).join(" ")).toBe(" P8.2 B1.1 P2-8 B1.1 Pt/1 B9.1 Ps/1");
  });
});
