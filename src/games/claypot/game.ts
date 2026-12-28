import { z } from "zod";
import type { GameDefinition } from "../types";
import { chooseClaypotMove } from "./bot";
import {
  CALLS,
  MAX_PLAYERS,
  TICK_MS,
  applyClaypotMove,
  busySeats,
  createClaypotState,
  strikerOf,
  tickClaypot,
  viewClaypot,
  type ClaypotMove,
  type ClaypotState,
  type ClaypotView,
} from "./logic";

export type { ClaypotMove, ClaypotView };

const optionsSchema = z.object({
  laps: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
});
const side = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
const moveSchema: z.ZodType<ClaypotMove> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("call"), word: z.enum(CALLS) }),
  z.object({
    type: z.literal("steer"),
    turn: side,
    walk: side,
    ticks: z.number().int().min(1).max(40).optional(),
  }),
  z.object({ type: z.literal("swing") }),
]);
/** Cả sân ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 3_500;

export const claypot: GameDefinition<
  ClaypotState,
  ClaypotMove,
  ClaypotView,
  z.infer<typeof optionsSchema>
> = {
  id: "claypot",
  minPlayers: 2,
  maxPlayers: MAX_PLAYERS,
  turnSeconds: 0,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, startSeat, rng }) =>
    createClaypotState(playerCount, options.laps, startSeat, rng),
  currentSeat: () => null,
  applyMove: applyClaypotMove,
  viewFor: viewClaypot,
  chooseMove: ({ state, seat, level, rng }) => chooseClaypotMove(state, seat, level, rng),
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickClaypot,
    idleSeats: busySeats,
    // Không ai bị loại giữa ván nên không có gì để vội.
    hurry: (state) => state,
    hasSecrets: true,
    // Người đứng hô được phép im; chỉ người bịt mắt đứng đơ mới tính là vắng.
    isResting: (state, seat) => state.stage !== "walk" || seat !== strikerOf(state),
  },
};
