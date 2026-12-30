import { z } from "zod";
import type { GameDefinition } from "../types";
import { think } from "./bot";
import { actions, create, enqueue, tick, view, type State, type Frame, type Move } from "./logic";

const axis = z.number().min(-1).max(1);
export const zombie: GameDefinition<State, Move, Frame, { waves: number }> = {
  id: "zombie",
  minPlayers: 1,
  maxPlayers: 8,
  turnSeconds: 0,
  optionsSchema: z.object({ waves: z.union([z.literal(5), z.literal(10)]).default(5) }),
  moveSchema: z.object({ x: axis, z: axis, action: z.enum(actions).optional() }),
  createState: ({ playerCount, options }) => create(playerCount, options.waves),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: view,
  chooseMove: ({ state, seat, level }) => think(state, seat, level),
  result: (s) => (s.places ? { places: s.places } : null),
  settleMs: () => 2500,
  realtime: {
    tickMs: 100,
    tick,
    idleSeats: (s) =>
      s.places ? [] : s.players.flatMap((p, i) => (p.hp && !s.inputs[i] ? [i] : [])),
    isResting: (s, i) => s.time < s.start || s.players[i]?.hp === 0,
    hurry: (s) => ({ ...s, places: s.players.map(() => 2) }),
  },
};
