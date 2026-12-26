import { z } from "zod";
import type { GameDefinition } from "../types";
import { chooseSnakeMove } from "./bot";
import {
  FIELDS,
  TICK_MS,
  createSnakeState,
  enqueue,
  tickSnake,
  type SnakeMove,
  type SnakeState,
} from "./logic";
import { packSnakes, type SnakeView } from "./wire";

export type { SnakeMove, SnakeView };

const optionsSchema = z.object({
  seconds: z.union([z.literal(120), z.literal(180), z.literal(300)]).default(180),
  field: z.enum(FIELDS).default("meadow"),
});
const moveSchema: z.ZodType<SnakeMove> = z.object({
  seq: z.number().int().min(0),
  aim: z.number().min(-7).max(7),
  boost: z.boolean(),
});
/** Người thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 3_500;

export const snake: GameDefinition<
  SnakeState,
  SnakeMove,
  SnakeView,
  z.infer<typeof optionsSchema>
> = {
  id: "snake",
  minPlayers: 2,
  maxPlayers: 8,
  turnSeconds: 0,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, startSeat, rng }) =>
    createSnakeState(playerCount, options.seconds, options.field, startSeat, rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: packSnakes,
  chooseMove: ({ state, seat, level, rng }) => chooseSnakeMove(state, seat, level, rng),
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickSnake,
    idleSeats: ({ tick, overAt, snakes }) =>
      tick < 0 || overAt !== null
        ? []
        : snakes.flatMap(({ respawnAt, queue }, seat) =>
            respawnAt === null && queue.length === 0 ? [seat] : [],
          ),
    // Chết thì sống lại nên không ai bị loại, ván luôn chạy tới hết giờ.
    hurry: (state) => state,
  },
};
