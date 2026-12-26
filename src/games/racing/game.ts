import { z } from "zod";
import type { GameDefinition } from "../types";
import { chooseRacingMove } from "./driver";
import {
  createRacingState,
  enqueue,
  hurryRacing,
  tickRacing,
  type RacingMove,
  type RacingState,
  type RacingView,
} from "./logic";
import { TICK_MS } from "./physics";
import { TRACK_IDS, type TrackId } from "./tracks";

export type { RacingMove, RacingView };

const moveSchema: z.ZodType<RacingMove> = z.object({
  seq: z.number().int().min(0),
  steer: z.number().min(-1).max(1),
  gas: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  drift: z.boolean(),
  use: z.boolean(),
});

/** Người thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 3_500;

export function viewRacing({ cars, nextId: _nextId, ...state }: RacingState): RacingView {
  return {
    ...state,
    cars: cars.map(({ queue: _queue, credit: _credit, missed: _missed, ...car }) => car),
  };
}

export const racing: GameDefinition<RacingState, RacingMove, RacingView, { track: TrackId }> = {
  id: "racing",
  minPlayers: 2,
  maxPlayers: 6,
  turnSeconds: 0,
  optionsSchema: z.object({ track: z.enum(TRACK_IDS).default("bay") }),
  moveSchema,

  createState: ({ playerCount, options, startSeat }) =>
    createRacingState(playerCount, options.track, startSeat),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: viewRacing,
  chooseMove: ({ state, seat, level, rng }) => chooseRacingMove(state, seat, level, rng),
  isOut: (state, seat) => state.cars[seat]?.finishedAt != null,
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickRacing,
    idleSeats: ({ tick, overAt, cars }) =>
      tick < 0 || overAt !== null
        ? []
        : cars.flatMap(({ finishedAt, queue }, seat) =>
            finishedAt === null && queue.length === 0 ? [seat] : [],
          ),
    hurry: hurryRacing,
  },
};
