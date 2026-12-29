import { z } from "zod";
import type { GameDefinition } from "../types";
import { SKILLS, think } from "./brain";
import { PITCH_MAX, type ShootoutMove } from "./fighter";
import { createShootoutState, enqueue, hurryShootout, tickShootout } from "./logic";
import { MAP_IDS, type MapId } from "./maps";
import { MODES, type Mode, type ShootoutState } from "./match";
import { TICK_MS } from "./world";
import { packShootout, type ShootoutFrame } from "./wire";

export type { ShootoutMove, ShootoutFrame };
export const MINUTES = [2, 3, 5] as const;

const axis = z.number().min(-1).max(1);
const moveSchema: z.ZodType<ShootoutMove> = z.object({
  seq: z.number().int().min(0),
  at: z.number().min(0),
  x: axis,
  y: axis,
  yaw: z.number().min(-7).max(7),
  pitch: z.number().min(-PITCH_MAX).max(PITCH_MAX),
  fire: z.boolean(),
  aim: z.boolean(),
  jump: z.boolean(),
  roll: z.boolean(),
  sprint: z.boolean(),
  reload: z.boolean(),
  grenade: z.boolean(),
  swap: z.boolean(),
  take: z.boolean(),
});

/** Người thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 5_500;

export const shootout: GameDefinition<
  ShootoutState,
  ShootoutMove,
  ShootoutFrame,
  { map: MapId; mode: Mode; minutes: number }
> = {
  id: "shootout",
  minPlayers: 2,
  maxPlayers: 8,
  turnSeconds: 0,
  optionsSchema: z.object({
    map: z.enum(MAP_IDS).default("harbor"),
    mode: z.enum(MODES).default("solo"),
    minutes: z.union(MINUTES.map((value) => z.literal(value))).default(3),
  }),
  moveSchema,

  createState: ({ playerCount, options, rng }) =>
    createShootoutState(playerCount, options.map, options.mode, options.minutes, rng),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: packShootout,
  chooseMove: ({ state, seat, level, rng }) => {
    const buttons = think(state, seat, SKILLS[level], rng);
    const { ack } = state.seats[seat]!;
    return {
      ...buttons,
      pitch: Math.max(-PITCH_MAX, Math.min(PITCH_MAX, buttons.pitch)),
      seq: ack + 1,
      // Máy đã nhìn chậm sẵn rồi, không cần bù độ trễ mạng.
      at: state.tick,
    };
  },
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickShootout,
    idleSeats: ({ stage, seats, soldiers }) =>
      stage === "play"
        ? seats.flatMap(({ queue }, seat) =>
            queue.length === 0 && soldiers[seat]!.backAt === null ? [seat] : [],
          )
        : [],
    hurry: hurryShootout,
    isResting: ({ stage, soldiers }, seat) => stage !== "play" || soldiers[seat]!.backAt !== null,
  },
};
