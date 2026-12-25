import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import { chooseCaroMove } from "./bot";
import { CARO_SIZE, createCaroState, isCaroDraw, placeStone, type CaroState } from "./logic";

const optionsSchema = z.object({ rule: z.enum(["free", "blocked"]).default("free") });
const moveSchema = z.object({
  cell: z
    .number()
    .int()
    .min(0)
    .max(CARO_SIZE * CARO_SIZE - 1),
});

export type CaroMove = z.infer<typeof moveSchema>;
export type CaroView = CaroState;

export const caro: GameDefinition<CaroState, CaroMove, CaroView, z.infer<typeof optionsSchema>> = {
  id: "caro",
  minPlayers: 2,
  maxPlayers: 2,
  turnSeconds: 30,
  optionsSchema,
  moveSchema,

  createState: ({ options, startSeat }) => createCaroState(options.rule, startSeat),
  currentSeat: (state) => (state.winner !== null || isCaroDraw(state) ? null : state.turn),

  applyMove(state, seat, { cell }) {
    if (caro.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    if (state.cells[cell] !== -1) throw new IllegalMoveError("cellTaken");
    return placeStone(state, seat, cell);
  },

  viewFor: (state) => state,
  chooseMove: ({ state, seat, level, rng }) => ({ cell: chooseCaroMove(state, seat, level, rng) }),

  result(state) {
    if (state.winner !== null) return { places: state.winner === 0 ? [1, 2] : [2, 1] };
    return isCaroDraw(state) ? { places: [1, 1] } : null;
  },
};
