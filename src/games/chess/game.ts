import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import {
  PROMOTIONS,
  checkedKing,
  chessTargets,
  chooseChessMove,
  createChessState,
  playChessMove,
  seatOfSide,
  type ChessMove,
  type ChessState,
} from "./logic";

const cellSchema = z.number().int().min(0).max(63);
const moveSchema: z.ZodType<ChessMove> = z.object({
  from: cellSchema,
  to: cellSchema,
  promotion: z.enum(PROMOTIONS).optional(),
});

export type ChessView = Pick<ChessState, "board" | "turn" | "whiteSeat" | "lastMove" | "ending"> & {
  check: number | null;
  /** Nước đi được của người đang xem; trống khi chưa tới lượt. */
  targets: Record<number, number[]>;
};

export const chess: GameDefinition<ChessState, ChessMove, ChessView, object> = {
  id: "chess",
  minPlayers: 2,
  maxPlayers: 2,
  turnSeconds: 60,
  optionsSchema: z.object({}),
  moveSchema,

  createState: ({ startSeat }) => createChessState(startSeat),
  currentSeat: (state) => (state.ending ? null : seatOfSide(state, state.turn)),

  applyMove(state, seat, move) {
    if (chess.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    const next = playChessMove(state, move);
    if (!next) throw new IllegalMoveError("invalidMove");
    return next;
  },

  viewFor: (state, seat) => ({
    board: state.board,
    turn: state.turn,
    whiteSeat: state.whiteSeat,
    lastMove: state.lastMove,
    ending: state.ending,
    check: checkedKing(state),
    targets: seat !== null && chess.currentSeat(state) === seat ? chessTargets(state) : {},
  }),

  chooseMove: ({ state, level, rng }) => chooseChessMove(state, level, rng),

  result({ ending }) {
    if (!ending) return null;
    if (ending.winnerSeat === null) return { places: [1, 1] };
    return { places: ending.winnerSeat === 0 ? [1, 2] : [2, 1] };
  },
};
