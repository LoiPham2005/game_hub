import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import { chooseTienLenMove } from "./bot";
import { createTienLenState, isOver, pass, play, type TienLenState } from "./logic";

const optionsSchema = z.object({});
const moveSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pass") }),
  z.object({
    type: z.literal("play"),
    cards: z.array(z.number().int().min(0).max(51)).min(1).max(13),
  }),
]);

export type TienLenMove = z.infer<typeof moveSchema>;
export type TienLenView = Omit<TienLenState, "hands" | "played"> & {
  /** Bài của chính người xem; rỗng nếu là khán giả. */
  hand: number[];
  handCounts: number[];
  /** Bài còn lại của mọi người, chỉ có khi ván đã xong. */
  revealed: number[][] | null;
};

export const tienlen: GameDefinition<
  TienLenState,
  TienLenMove,
  TienLenView,
  z.infer<typeof optionsSchema>
> = {
  id: "tienlen",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 25,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, rng }) => createTienLenState(playerCount, rng),
  currentSeat: (state) => (isOver(state) ? null : state.turn),

  applyMove(state, seat, move) {
    if (tienlen.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    return move.type === "pass" ? pass(state) : play(state, move.cards);
  },

  viewFor({ hands, played: _played, ...state }, seat) {
    return {
      ...state,
      hand: seat === null ? [] : hands[seat]!,
      handCounts: hands.map((hand) => hand.length),
      revealed: state.finished.length >= hands.length ? hands : null,
    };
  },

  chooseMove({ state, seat, level, rng }) {
    const cards = chooseTienLenMove(state, seat, level, rng);
    return cards ? { type: "play", cards } : { type: "pass" };
  },

  result(state) {
    if (!isOver(state)) return null;
    return { places: state.hands.map((_, seat) => state.finished.indexOf(seat) + 1) };
  },
};
