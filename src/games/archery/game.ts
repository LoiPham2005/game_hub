import { z } from "zod";
import type { GameDefinition } from "../types";
import { enqueue, idle, result, hurry } from "../contest";
import { create, tick, type Frame, type Move, type State } from "./logic";
import { think } from "./bot";
const optionsSchema = z.object({
  range: z.enum(["valley", "storm"]).default("valley"),
  arrows: z.union([z.literal(8), z.literal(12)]).default(8),
});
const axis = z.number().min(-3).max(3);
export const archery: GameDefinition<State, Move, Frame, z.infer<typeof optionsSchema>> = {
  id: "archery",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 0,
  optionsSchema,
  moveSchema: z.object({
    round: z.number().int().min(1).max(12),
    action: z.enum(["draw", "release", "cancel", "focus", "idle"]),
    x: axis,
    y: axis,
  }),
  createState: ({ playerCount, options, rng }) =>
    create(playerCount, options.arrows, options.range === "storm", rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: (s) => s.frame,
  result,
  chooseMove: ({ state, seat, level, rng }) => think(state.frame, seat, level, rng),
  settleMs: () => 1800,
  realtime: {
    tickMs: 50,
    tick,
    idleSeats: (s) => idle(s).filter((i) => !s.frame.players[i]!.shot),
    hurry,
    isResting: ({ frame: f }, i) => f.time < 0 || !!f.players[i]!.shot,
  },
};
