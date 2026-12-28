import { z } from "zod";
import type { GameDefinition } from "../types";
import { chooseBauCuaMove } from "./bot";
import {
  CELLS,
  CHIP,
  MAX_PLAYERS,
  act,
  createBauCuaState,
  endPhase,
  pendingOf,
  placesOf,
  timingOf,
  type BauCuaMove,
  type BauCuaState,
} from "./logic";

export type { BauCuaMove };

const optionsSchema = z.object({
  rounds: z.union([z.literal(6), z.literal(10), z.literal(15)]).default(10),
});
const moveSchema: z.ZodType<BauCuaMove> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("bet"),
    bets: z.array(z.number().int().min(0).multipleOf(CHIP)).length(CELLS),
    done: z.boolean(),
  }),
  z.object({ type: z.literal("peek") }),
  z.object({ type: z.literal("star") }),
]);

export type BauCuaView = Omit<BauCuaState, "dice"> & {
  /** `null` khi bát còn úp. */
  dice: number[] | null;
  /** Mặt viên mình vừa hé được; người khác chỉ biết là mình đã hé. */
  secret: number | null;
};

export function viewBauCua({ dice, ...state }: BauCuaState, seat: number | null): BauCuaView {
  const isOpen = state.stage === "open" || state.stage === "over";
  const die = seat === null ? null : (state.peeked[seat] ?? null);
  return { ...state, dice: isOpen ? dice : null, secret: die === null ? null : dice[die]! };
}

export const baucua: GameDefinition<
  BauCuaState,
  BauCuaMove,
  BauCuaView,
  z.infer<typeof optionsSchema>
> = {
  id: "baucua",
  minPlayers: 2,
  maxPlayers: MAX_PLAYERS,
  turnSeconds: 0,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, rng }) =>
    createBauCuaState(playerCount, options.rounds, rng),
  currentSeat: () => null,
  applyMove: act,
  viewFor: viewBauCua,
  chooseMove: ({ state, seat, level, rng }) =>
    chooseBauCuaMove(viewBauCua(state, seat), seat, level, rng),
  result: (state) => (state.stage === "over" ? { places: placesOf(state.coins) } : null),

  phase: (state) => ({
    id: state.phaseId,
    ...timingOf(state),
    pending: pendingOf(state),
    optional: false,
    isOpen: true,
  }),
  endPhase,
};
