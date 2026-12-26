import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import { chooseColorMove } from "./bot";
import { COLOR_COUNT, DECK_SIZE } from "./cards";
import {
  createColorState,
  drawCards,
  keepCard,
  placesOf,
  playCard,
  type ColorState,
} from "./logic";
import { RECENT, eventsMs } from "./timeline";

const optionsSchema = z.object({ cardMode: z.enum(["classic", "chaos"]).default("classic") });
const moveSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("draw") }),
  z.object({ type: z.literal("keep") }),
  z.object({
    type: z.literal("play"),
    card: z
      .number()
      .int()
      .min(0)
      .max(DECK_SIZE - 1),
    color: z
      .number()
      .int()
      .min(0)
      .max(COLOR_COUNT - 1)
      .optional(),
    target: z.number().int().min(0).max(5).optional(),
    shout: z.boolean().optional(),
  }),
]);

export type ColorMove = z.infer<typeof moveSchema>;
export type ColorView = Omit<ColorState, "hands" | "pile" | "discard"> & {
  /** Bài của chính người xem; rỗng nếu là khán giả. */
  hand: number[];
  handCounts: number[];
  pileCount: number;
  /** Vài lá vừa đánh, lá trên cùng ở cuối. */
  recent: number[];
  /** Bài còn lại của mọi người, chỉ có khi ván đã xong. */
  revealed: number[][] | null;
};

export const colorcards: GameDefinition<
  ColorState,
  ColorMove,
  ColorView,
  z.infer<typeof optionsSchema>
> = {
  id: "colorcards",
  minPlayers: 2,
  maxPlayers: 6,
  turnSeconds: 20,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, startSeat, rng }) =>
    createColorState(playerCount, options.cardMode, startSeat, rng),
  currentSeat: (state) => (state.finished ? null : state.turn),

  applyMove(state, seat, move, rng) {
    if (colorcards.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    if (move.type === "draw") return drawCards(state, rng);
    if (move.type === "keep") return keepCard(state);
    return playCard(state, move, rng);
  },

  viewFor({ hands, pile, discard, drawn, ...state }, seat) {
    return {
      ...state,
      // Lá vừa bốc chỉ người bốc được biết.
      drawn: seat === state.turn ? drawn : null,
      hand: seat === null ? [] : hands[seat]!,
      handCounts: hands.map((hand) => hand.length),
      pileCount: pile.length,
      recent: discard.slice(-RECENT),
      revealed: state.finished ? hands : null,
    };
  },

  chooseMove: ({ state, seat, level, rng }) => chooseColorMove(state, seat, level, rng),
  result: (state) => (state.finished ? { places: placesOf(state.hands) } : null),
  settleMs: (state) => eventsMs(state.events),
};
