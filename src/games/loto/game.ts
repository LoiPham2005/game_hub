import { z } from "zod";
import type { GameDefinition } from "../types";
import { chooseLotoMove } from "./bot";
import {
  MAX_PLAYERS,
  MAX_SHEETS,
  SPEEDS,
  act,
  createLotoState,
  endPhase,
  pendingOf,
  placesOf,
  timingOf,
  type LotoMove,
  type LotoOptions,
  type LotoState,
} from "./logic";
import { HIGHEST } from "./sheet";

export type { LotoMove };

const optionsSchema = z.object({
  speed: z.enum(SPEEDS).default("normal"),
  goal: z.union([z.literal(1), z.literal(2)]).default(1),
  hint: z.enum(["on", "off"]).default("on"),
});
const moveSchema: z.ZodType<LotoMove> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("pick"),
    sheet: z
      .number()
      .int()
      .min(0)
      .max(MAX_SHEETS - 1),
  }),
  z.object({ type: z.literal("mark"), number: z.number().int().min(1).max(HIGHEST) }),
  z.object({ type: z.literal("claim") }),
  z.object({ type: z.literal("look") }),
]);

/** Tờ dò để ngửa, ai cũng xem được của nhau; chỉ số sắp ra là kín. */
export type LotoView = Omit<LotoState, "bag" | "looked"> & { left: number };

export const loto: GameDefinition<LotoState, LotoMove, LotoView, LotoOptions> = {
  id: "loto",
  minPlayers: 2,
  maxPlayers: MAX_PLAYERS,
  turnSeconds: 0,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, rng }) => createLotoState(playerCount, options, rng),
  currentSeat: () => null,
  applyMove: act,
  viewFor: ({ bag, looked: _looked, ...view }) => ({ ...view, left: bag.length }),
  chooseMove: ({ state, seat, level, rng }) => chooseLotoMove(state, seat, level, rng),
  result: (state) => (state.stage === "over" ? { places: placesOf(state) } : null),

  phase: (state) => ({
    id: state.phaseId,
    ...timingOf(state),
    pending: pendingOf(state),
    optional: true,
    // Chạm vào ô đúng lúc số mới ra thì hạt vẫn phải nằm lại.
    isOpen: true,
  }),
  endPhase,
};
