import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import { TILE_COUNT } from "./board";
import { chooseTycoonMove } from "./bot";
import {
  applyTycoonMove,
  createTycoonState,
  tycoonPlaces,
  type TycoonMove,
  type TycoonState,
  type TycoonView,
} from "./logic";
import { eventsMs } from "./timeline";

const optionsSchema = z.object({});
const tile = z
  .number()
  .int()
  .min(0)
  .max(TILE_COUNT - 1);
const moveSchema: z.ZodType<TycoonMove> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roll") }),
  z.object({ type: z.literal("bail") }),
  z.object({ type: z.literal("pass") }),
  z.object({ type: z.literal("build"), tile }),
  z.object({ type: z.literal("buy") }),
  z.object({ type: z.literal("takeover") }),
  z.object({ type: z.literal("skip") }),
  z.object({ type: z.literal("sell"), tiles: z.array(tile).min(1).max(TILE_COUNT) }),
]);

export const tycoon: GameDefinition<
  TycoonState,
  TycoonMove,
  TycoonView,
  z.infer<typeof optionsSchema>
> = {
  id: "tycoon",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 20,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, startSeat, rng }) => createTycoonState(playerCount, startSeat, rng),
  currentSeat: (state) => (state.finished ? null : state.turn),

  applyMove(state, seat, move, rng) {
    if (tycoon.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    return applyTycoonMove(state, move, rng);
  },

  viewFor({ deck: _deck, ...view }) {
    return view;
  },

  chooseMove: ({ state, seat, level, rng }) => chooseTycoonMove(state, seat, level, rng),
  result: (state) => (state.finished ? { places: tycoonPlaces(state) } : null),
  settleMs: (state) => eventsMs(state.events),
  isOut: (state, seat) => state.players[seat]?.out !== null,
  stop: (state) => ({ ...state, finished: true }),
};
