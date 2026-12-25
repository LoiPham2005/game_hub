import { z } from "zod";
import type { GameDefinition } from "../types";
import { ARENA_IDS, type ArenaId } from "./arenas";
import { chooseBomberMove } from "./bot";
import {
  TICK_MS,
  createBomberState,
  enqueue,
  hurryBomber,
  placesOf,
  tickBomber,
  type BomberMove,
  type BomberState,
  type BomberView,
} from "./logic";

export type { BomberMove, BomberView };

const moveSchema: z.ZodType<BomberMove> = z.object({
  seq: z.number().int().min(0),
  dir: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  bomb: z.boolean(),
  ticks: z.number().int().min(1).max(8),
});

/** Chiếu nốt vụ nổ cuối và người thắng ăn mừng. */
const CELEBRATE_MS = 2_600;

export function viewBomber({ players, nextId: _nextId, ...state }: BomberState): BomberView {
  return { ...state, players: players.map(({ queue: _queue, ...player }) => player) };
}

export const bomber: GameDefinition<BomberState, BomberMove, BomberView, { arena: ArenaId }> = {
  id: "bomber",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 0,
  optionsSchema: z.object({ arena: z.enum(ARENA_IDS).default("garden") }),
  moveSchema,

  createState: ({ playerCount, options, startSeat, rng }) =>
    createBomberState(playerCount, options.arena, startSeat, rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: viewBomber,
  chooseMove: ({ state, seat, level, rng }) =>
    chooseBomberMove(viewBomber(state), seat, level, rng),
  isOut: (state, seat) => state.players[seat]?.alive === false,
  settleMs: () => CELEBRATE_MS,
  result: (state) => (state.overAt === null ? null : { places: placesOf(state) }),

  realtime: {
    tickMs: TICK_MS,
    tick: tickBomber,
    idleSeats: (state) =>
      state.overAt === null
        ? state.players.flatMap(({ alive, queue }, seat) =>
            alive && queue.length === 0 ? [seat] : [],
          )
        : [],
    hurry: hurryBomber,
  },
};
