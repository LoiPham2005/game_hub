import { describe, expect, it } from "vitest";
import type { SearchPosition } from "./board-search";
import {
  CHESS_START,
  checkedKing,
  chooseChessMove,
  createChessState,
  playChessMove,
  type ChessState,
} from "./chess/logic";
import { ChessPosition } from "./chess/position";
import { seededRng } from "./rng";
import { BOT_LEVELS } from "./types";
import {
  XIANGQI_START,
  chooseXiangqiMove,
  createXiangqiState,
  playXiangqiMove,
  type XiangqiState,
} from "./xiangqi/logic";
import { XiangqiPosition } from "./xiangqi/position";

/** Đếm số thế sau `depth` nước rồi so với con số đã biết: sai một luật nhỏ là lệch ngay. */
function perft(position: SearchPosition, depth: number): number {
  if (depth === 0) return 1;
  let count = 0;
  for (const move of position.moves(false)) {
    if (!position.make(move)) continue;
    count += perft(position, depth - 1);
    position.undo();
  }
  return count;
}

/** Phần bàn cờ của chuỗi FEN, số là số ô trống. */
const fromFen = (fen: string) =>
  fen.replaceAll("/", "").replace(/\d/g, (digits) => ".".repeat(Number(digits)));
const cell = (name: string) => (8 - Number(name[1])) * 8 + "abcdefgh".indexOf(name[0]!);

describe("chess", () => {
  const withBoard = (fen: string, turn: 0 | 1 = 0, castling = ""): ChessState => ({
    ...createChessState(0),
    board: fromFen(fen),
    turn,
    castling,
    history: [],
  });
  const play = (state: ChessState, moves: string) =>
    moves.split(" ").reduce((current, text) => {
      const [from, to] = [cell(text.slice(0, 2)), cell(text.slice(2, 4))];
      const promotion = text[4] as "q" | undefined;
      const next = playChessMove(current, { from, to, promotion });
      if (!next) throw new Error(`Nước ${text} trái luật`);
      return next;
    }, state);

  it.each([
    [CHESS_START, 0, "KQkq", [20, 400, 8902]],
    // Kiwipete: nhập thành, bắt tốt qua đường, phong cấp, ghim quân cùng lúc.
    ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R", 0, "KQkq", [48, 2039, 97862]],
    ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8", 0, "", [14, 191, 2812, 43238]],
    ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1", 0, "kq", [6, 264, 9467]],
    ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R", 0, "KQ", [44, 1486, 62379]],
  ] as const)(
    "generates exactly the known number of moves from %s",
    (fen, turn, rights, counts) => {
      counts.forEach((count, index) => {
        expect(perft(new ChessPosition(fromFen(fen), turn, rights, null), index + 1)).toBe(count);
      });
    },
  );

  it("restores everything after undo", () => {
    const position = new ChessPosition(fromFen("r3k2r/8/8/8/8/8/8/R3K2R"), 0, "KQkq", null);
    const before = [position.signature(), position.hashA, position.hashB, position.evaluate()];
    perft(position, 3);
    expect([position.signature(), position.hashA, position.hashB, position.evaluate()]).toEqual(
      before,
    );
  });

  it("ends with checkmate, stalemate, bare kings and threefold repetition", () => {
    const mated = play(createChessState(1), "f2f3 e7e5 g2g4 d8h4");
    expect(mated.ending).toEqual({ reason: "checkmate", winnerSeat: 0 });
    expect(checkedKing(mated)).toBe(cell("e1"));
    expect(play(withBoard("7k/8/8/6Q1/8/8/8/K7"), "g5g6").ending?.reason).toBe("stalemate");
    expect(play(withBoard("7k/6P1/8/8/8/8/8/K7", 1), "h8g7").ending?.reason).toBe("material");
    const shuffled = play(createChessState(0), "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
    expect(shuffled.ending).toEqual({ reason: "repetition", winnerSeat: null });
  });

  it("requires a promotion piece on the last rank", () => {
    const state = withBoard("8/P6k/8/8/8/8/8/K7");
    expect(playChessMove(state, { from: cell("a7"), to: cell("a8") })).toBeNull();
    expect(play(state, "a7a8n").board[0]).toBe("N");
  });

  it.each(BOT_LEVELS)("%s bot mates in one", (level) => {
    const state = withBoard("6k1/5ppp/8/8/8/8/8/K3R3");
    const move = chooseChessMove(state, level, seededRng(3), 200);
    expect(move).toEqual({ from: cell("e1"), to: cell("e8") });
  });

  it("hard bot wins with king and rook against a bare king", () => {
    let state = withBoard("8/8/8/3k4/8/8/8/K6R");
    const rng = seededRng(5);
    while (!state.ending) {
      const level = state.turn === 0 ? "hard" : "medium";
      state = playChessMove(state, chooseChessMove(state, level, rng, 60))!;
    }
    expect(state.ending).toEqual({ reason: "checkmate", winnerSeat: 0 });
  }, 60_000);
});

describe("xiangqi", () => {
  const withBoard = (fen: string, turn: 0 | 1 = 0): XiangqiState => ({
    ...createXiangqiState(0),
    board: fromFen(fen),
    turn,
    history: [],
  });
  const at = (row: number, col: number) => row * 9 + col;
  const play = (state: XiangqiState, ...moves: [number, number][]) =>
    moves.reduce((current, [from, to]) => {
      const next = playXiangqiMove(current, { from, to });
      if (!next) throw new Error(`Nước ${from}-${to} trái luật`);
      return next;
    }, state);

  it.each([
    [XIANGQI_START, [44, 1920, 79666]],
    ["r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2BAKAB2", [38, 1128, 43929]],
    ["1cbak4/9/n2a5/2p1p3p/5cp2/2n2N3/6PCP/3AB4/2C6/3A1K1N1", [7, 281, 8620]],
  ] as const)("generates exactly the known number of moves from %s", (fen, counts) => {
    counts.forEach((count, index) => {
      expect(perft(new XiangqiPosition(fromFen(fen), 0), index + 1)).toBe(count);
    });
  });

  it("forbids the two generals from facing each other", () => {
    const state = withBoard("4k4/9/9/9/4R4/9/9/9/9/4K4");
    expect(playXiangqiMove(state, { from: at(4, 4), to: at(4, 0) })).toBeNull();
    expect(playXiangqiMove(state, { from: at(4, 4), to: at(5, 4) })).not.toBeNull();
  });

  it("treats having no moves as a loss even without check", () => {
    const state = withBoard("3k5/9/4P4/9/9/9/9/9/9/4K4");
    const ended = play(state, [at(2, 4), at(1, 4)]);
    expect(ended.ending).toEqual({ reason: "stalemate", winnerSeat: 0 });
  });

  it("makes endless checking lose and plain repetition a draw", () => {
    const checking = withBoard("4k4/9/9/R8/9/9/9/9/9/3K5");
    const loop: [number, number][] = [
      [at(0, 0), at(1, 0)],
      [at(0, 4), at(1, 4)],
      [at(1, 0), at(0, 0)],
      [at(1, 4), at(0, 4)],
    ];
    // Xe chiếu ở hàng 0, tướng xuống hàng 1, xe theo xuống chiếu, tướng lên lại.
    const start = play(checking, [at(3, 0), at(0, 0)]);
    const chase: [number, number][] = [loop[1]!, loop[0]!, loop[3]!, loop[2]!];
    const ended = play(start, ...chase, ...chase);
    expect(ended.ending).toEqual({ reason: "perpetual", winnerSeat: 1 });

    const idle: [number, number][] = [
      [at(9, 0), at(8, 0)],
      [at(0, 0), at(1, 0)],
      [at(8, 0), at(9, 0)],
      [at(1, 0), at(0, 0)],
    ];
    expect(play(createXiangqiState(0), ...idle, ...idle).ending).toEqual({
      reason: "repetition",
      winnerSeat: null,
    });
  });

  it("hard beats easy", () => {
    let state = createXiangqiState(0);
    const rng = seededRng(9);
    while (!state.ending) {
      const level = state.turn === 0 ? "hard" : "easy";
      state = playXiangqiMove(state, chooseXiangqiMove(state, level, rng, 40))!;
    }
    expect(state.ending.winnerSeat).toBe(0);
  }, 60_000);
});
