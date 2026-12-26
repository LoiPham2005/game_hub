import { z } from "zod";
import { randomInt } from "../rng";
import { IllegalMoveError, type GameDefinition } from "../types";
import { chooseLudoPiece } from "./bot";
import {
  applyRoll,
  applyStep,
  createLudoState,
  ludoPlaces,
  movablePieces,
  type LudoState,
} from "./logic";

const optionsSchema = z.object({
  pieceCount: z.union([z.literal(2), z.literal(4)]).default(2),
  luck: z.enum(["classic", "lucky"]).default("classic"),
});
const moveSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roll") }),
  z.object({ type: z.literal("step"), piece: z.number().int().min(0).max(3) }),
]);

export type LudoMove = z.infer<typeof moveSchema>;
export type LudoView = LudoState & { movable: number[] };

export const ludo: GameDefinition<LudoState, LudoMove, LudoView, z.infer<typeof optionsSchema>> = {
  id: "ludo",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 15,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, startSeat }) =>
    createLudoState(playerCount, options.pieceCount, startSeat, options.luck === "lucky"),
  currentSeat: (state) => (state.winner === null ? state.turn : null),

  applyMove(state, seat, move, rng) {
    if (ludo.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    if (move.type === "roll") {
      if (state.phase !== "roll") throw new IllegalMoveError("invalidMove");
      return applyRoll(state, 1 + randomInt(rng, 6));
    }
    if (!movablePieces(state).includes(move.piece)) throw new IllegalMoveError("invalidMove");
    return applyStep(state, move.piece);
  },

  viewFor: (state) => ({ ...state, movable: movablePieces(state) }),

  chooseMove: ({ state, seat, level, rng }) =>
    state.phase === "roll"
      ? { type: "roll" }
      : { type: "step", piece: chooseLudoPiece(state, seat, level, rng) },

  result: (state) => (state.winner === null ? null : { places: ludoPlaces(state) }),
};
