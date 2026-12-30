import { z } from "zod";
import type { GameDefinition } from "../types";
import { enqueue, idle, result, hurry } from "../contest";
import { create, tick, type Frame, type Move, type State } from "./logic";
import { think } from "./bot";
const optionsSchema = z.object({
  water: z.enum(["bay", "reef"]).default("bay"),
  duration: z.union([z.literal(90), z.literal(150)]).default(90),
});
export const fishing: GameDefinition<State, Move, Frame, z.infer<typeof optionsSchema>> = {
  id: "fishing",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 0,
  optionsSchema,
  moveSchema: z.object({
    cast: z.number().int().min(0).max(4).optional(),
    pull: z.boolean().optional(),
    calm: z.boolean().optional(),
  }),
  createState: ({ playerCount, options, rng }) =>
    create(playerCount, options.duration, options.water === "reef", rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: (s) => s.frame,
  result,
  chooseMove: ({ state, seat, level, rng }) => think(state.frame, seat, level, rng),
  settleMs: () => 2000,
  realtime: {
    tickMs: 50,
    tick,
    idleSeats: idle,
    hurry,
    isResting: ({ frame: f }, i) =>
      f.time < 0 || ["wait", "caught", "lost"].includes(f.players[i]!.phase),
  },
};
