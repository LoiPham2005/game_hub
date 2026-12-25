import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import {
  checkedGeneral,
  chooseXiangqiMove,
  createXiangqiState,
  playXiangqiMove,
  seatOfSide,
  xiangqiTargets,
  type XiangqiMove,
  type XiangqiState,
} from "./logic";

const cellSchema = z.number().int().min(0).max(89);

export type XiangqiView = Pick<
  XiangqiState,
  "board" | "turn" | "redSeat" | "lastMove" | "ending"
> & {
  check: number | null;
  /** Nước đi được của người đang xem; trống khi chưa tới lượt. */
  targets: Record<number, number[]>;
};

export const xiangqi: GameDefinition<XiangqiState, XiangqiMove, XiangqiView, object> = {
  id: "xiangqi",
  minPlayers: 2,
  maxPlayers: 2,
  turnSeconds: 60,
  optionsSchema: z.object({}),
  moveSchema: z.object({ from: cellSchema, to: cellSchema }),

  createState: ({ startSeat }) => createXiangqiState(startSeat),
  currentSeat: (state) => (state.ending ? null : seatOfSide(state, state.turn)),

  applyMove(state, seat, move) {
    if (xiangqi.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    const next = playXiangqiMove(state, move);
    if (!next) throw new IllegalMoveError("invalidMove");
    return next;
  },

  viewFor: (state, seat) => ({
    board: state.board,
    turn: state.turn,
    redSeat: state.redSeat,
    lastMove: state.lastMove,
    ending: state.ending,
    check: checkedGeneral(state),
    targets: seat !== null && xiangqi.currentSeat(state) === seat ? xiangqiTargets(state) : {},
  }),

  chooseMove: ({ state, level, rng }) => chooseXiangqiMove(state, level, rng),

  result({ ending }) {
    if (!ending) return null;
    if (ending.winnerSeat === null) return { places: [1, 1] };
    return { places: ending.winnerSeat === 0 ? [1, 2] : [2, 1] };
  },
};
