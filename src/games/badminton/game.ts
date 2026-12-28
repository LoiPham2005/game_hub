import { z } from "zod";
import type { GameDefinition } from "../types";
import { SKILLS, think } from "./brain";
import { TICK_MS, VENUE_IDS, type VenueId } from "./court";
import { createBadmintonState, enqueue, hurryBadminton, tickBadminton } from "./logic";
import { SHOTS, type BadmintonMove, type BadmintonState } from "./rally";

export type { BadmintonMove };
export const TARGETS = [5, 11, 15] as const;

const axis = z.number().min(-1).max(1);
const moveSchema: z.ZodType<BadmintonMove> = z.object({
  seq: z.number().int().min(0),
  x: axis,
  z: axis,
  shot: z.enum(SHOTS).nullable(),
});

/** Đội thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 5_000;

export type BadmintonView = Omit<BadmintonState, "seats" | "nextEventId"> & {
  seats: { ack: number }[];
};

export const viewBadminton = ({
  seats,
  nextEventId: _nextEventId,
  ...state
}: BadmintonState): BadmintonView => ({ ...state, seats: seats.map(({ ack }) => ({ ack })) });

export const badminton: GameDefinition<
  BadmintonState,
  BadmintonMove,
  BadmintonView,
  { venue: VenueId; points: number }
> = {
  id: "badminton",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 0,
  optionsSchema: z.object({
    venue: z.enum(VENUE_IDS).default("arena"),
    points: z.union(TARGETS.map((value) => z.literal(value))).default(11),
  }),
  moveSchema,

  createState: ({ playerCount, options, startSeat }) =>
    createBadmintonState(playerCount, options.venue, options.points, startSeat),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: viewBadminton,
  chooseMove: ({ state, seat, level, rng }) => {
    const { x, z: across, shot } = think(state, seat, SKILLS[level], rng);
    const clean = (value: number) => Math.max(-1, Math.min(1, value));
    return { x: clean(x), z: clean(across), shot, seq: state.seats[seat]!.ack + 1 };
  },
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickBadminton,
    idleSeats: ({ stage, seats }) =>
      stage === "rally" || stage === "serve"
        ? seats.flatMap(({ queue }, seat) => (queue.length === 0 ? [seat] : []))
        : [],
    hurry: hurryBadminton,
    // Giữa hai pha cầu thì không ai phải bấm gì.
    isResting: ({ stage }) => stage !== "rally" && stage !== "serve",
  },
};
