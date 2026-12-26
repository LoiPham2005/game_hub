import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import { chooseBilliardsMove } from "./bot";
import {
  createBilliardsState,
  isOver,
  shoot,
  type BilliardsMove,
  type BilliardsState,
} from "./logic";

const moveSchema: z.ZodType<BilliardsMove> = z.object({
  dx: z.number().min(-1000).max(1000),
  dy: z.number().min(-1000).max(1000),
  power: z.number().min(0.03).max(1),
  spin: z.number().min(-1).max(1),
  cue: z.object({ x: z.number(), y: z.number() }).optional(),
});

/** Phần thêm ngoài lúc bi lăn: trình duyệt diễn cú thọc cơ, rồi nghỉ một nhịp sau khi bi dừng. */
const PAUSE_MS = 950;

export type { BilliardsMove };
export type BilliardsView = BilliardsState;

export const billiards: GameDefinition<BilliardsState, BilliardsMove, BilliardsView, object> = {
  id: "billiards",
  minPlayers: 2,
  maxPlayers: 2,
  turnSeconds: 45,
  optionsSchema: z.object({}),
  moveSchema,

  createState: ({ startSeat, rng }) => createBilliardsState(startSeat, rng),
  currentSeat: (state) => (isOver(state) ? null : state.turn),

  applyMove(state, seat, move) {
    if (billiards.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    const next = shoot(state, move);
    if (!next) throw new IllegalMoveError("invalidMove");
    return next;
  },

  viewFor: (state) => state,
  chooseMove: ({ state, level, rng }) => chooseBilliardsMove(state, level, rng),
  settleMs: ({ lastShot }) => (lastShot ? lastShot.durationMs + PAUSE_MS : 0),

  result(state) {
    if (!isOver(state)) return null;
    if (state.winner === null) return { places: [1, 1] };
    return { places: state.winner === 0 ? [1, 2] : [2, 1] };
  },
};
