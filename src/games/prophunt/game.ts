import { z } from "zod";
import type { GameDefinition } from "../types";
import { think } from "./bot";
import {
  create,
  directions,
  enqueue,
  END,
  PREP,
  SIZE,
  tick,
  view,
  type State,
  type Frame,
  type Move,
} from "./logic";

export const prophunt: GameDefinition<State, Move, Frame, { firstRole: "hide" | "seek" }> = {
  id: "prophunt",
  minPlayers: 2,
  maxPlayers: 12,
  turnSeconds: 0,
  optionsSchema: z.object({ firstRole: z.enum(["hide", "seek"]).default("hide") }),
  moveSchema: z.object({
    dir: z
      .number()
      .int()
      .refine((d) => d === 0 || directions.includes(d))
      .optional(),
    target: z
      .number()
      .int()
      .min(0)
      .max(SIZE - 1)
      .optional(),
    action: z.enum(["main", "skill"]).optional(),
  }),
  createState: ({ playerCount, startSeat, rng, options }) =>
    create(playerCount, options.firstRole === "seek" ? startSeat - 1 : startSeat, rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: view,
  chooseMove: ({ state, seat, level, rng }) => think(view(state, seat), level, rng),
  result: (s) => (s.places ? { places: s.places } : null),
  settleMs: () => 2100,
  realtime: {
    tickMs: 100,
    tick,
    hasSecrets: true,
    idleSeats: (s) =>
      s.places
        ? []
        : s.players.flatMap((p, i) => (p.out || (p.hunter && s.time < PREP) ? [] : [i])),
    isResting: (s, i) => s.time < PREP || !s.players[i]!.hunter,
    hurry: (s) => ({ ...s, time: END - 1 }),
  },
};
