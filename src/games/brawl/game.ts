import { z } from "zod";
import type { GameDefinition } from "../types";
import { chooseBrawlMove } from "./bot";
import {
  BOT_PICK_TICKS,
  STAGES,
  TICK_MS,
  applyBrawlMove,
  createBrawlState,
  tickBrawl,
  viewBrawl,
  type BrawlMove,
  type BrawlState,
  type BrawlView,
} from "./logic";
import { FIGHTERS } from "./moves";

export type { BrawlMove, BrawlView };

const optionsSchema = z.object({
  wins: z.union([z.literal(1), z.literal(2)]).default(2),
  stage: z.enum(STAGES).default("temple"),
});
const side = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
const moveSchema: z.ZodType<BrawlMove> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pick"), fighter: z.enum(FIGHTERS) }),
  z.object({
    type: z.literal("control"),
    seq: z.number().int().min(0),
    x: side,
    up: z.boolean(),
    down: z.boolean(),
    block: z.boolean(),
    press: z.enum(["punch", "kick", "special"]).nullable(),
    dash: side,
  }),
]);
/** Người thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 3_200;

export const brawl: GameDefinition<
  BrawlState,
  BrawlMove,
  BrawlView,
  z.infer<typeof optionsSchema>
> = {
  id: "brawl",
  minPlayers: 2,
  maxPlayers: 2,
  turnSeconds: 0,
  optionsSchema,
  moveSchema,

  createState: ({ options }) => createBrawlState(options.wins, options.stage),
  currentSeat: () => null,
  applyMove: applyBrawlMove,
  viewFor: viewBrawl,
  chooseMove: ({ state, seat, level, rng }) => chooseBrawlMove(state, seat, level, rng),
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickBrawl,
    idleSeats: ({ phase, picks, controls, tick }) => {
      if (phase === "pick") {
        const canPick = tick >= BOT_PICK_TICKS || picks.some((pick) => pick !== null);
        return picks.flatMap((pick, seat) => (pick === null && canPick ? [seat] : []));
      }
      if (phase === "over") return [];
      return controls.flatMap(({ queue }, seat) => (queue.length === 0 ? [seat] : []));
    },
    // Không ai bị loại giữa ván nên không có gì để vội.
    hurry: (state) => state,
  },
};
