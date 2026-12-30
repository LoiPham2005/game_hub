import { z } from "zod";
import type { GameDefinition } from "../types";
import { enqueue, idle, result, hurry } from "../contest";
import { actions, create, tick, type Frame, type Move, type State } from "./logic";
import { think } from "./bot";
const optionsSchema = z.object({ pace: z.enum(["classic", "blitz"]).default("classic") });
export const blocks: GameDefinition<State, Move, Frame, z.infer<typeof optionsSchema>> = {
  id: "blocks",
  minPlayers: 2,
  maxPlayers: 2,
  turnSeconds: 0,
  optionsSchema,
  moveSchema: z.object({ action: z.enum(actions) }),
  createState: ({ options, rng }) => create(options.pace === "blitz", rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: (s) => s.frame,
  result,
  chooseMove: ({ state, seat, level, rng }) => think(state.frame, seat, level, rng),
  settleMs: () => 1900,
  realtime: {
    tickMs: 50,
    tick,
    idleSeats: (s) => (s.frame.time % 2 === 0 ? idle(s) : []),
    hurry,
    isResting: ({ frame }) => frame.time < 0,
  },
};
