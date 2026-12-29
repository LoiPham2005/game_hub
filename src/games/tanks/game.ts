import { z } from "zod";
import type { BotLevel, GameDefinition } from "../types";
import { MODES, type Mode, type TanksState } from "./battle";
import { SKILLS, pickKind, think } from "./brain";
import { MAP_IDS, type MapId } from "./field";
import { choose, createTanksState, enqueue, hurryTanks, tickTanks } from "./logic";
import { TANK_KINDS, TICK_MS, type DriveMove, type TankKind } from "./tank";
import { packTanks, type TanksFrame } from "./wire";

export type { TanksFrame };
export type TanksMove = { type: "pick"; kind: TankKind } | ({ type: "drive" } & DriveMove);

const axis = z.number().min(-1).max(1);
const moveSchema: z.ZodType<TanksMove> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pick"), kind: z.enum(TANK_KINDS) }),
  z.object({
    type: z.literal("drive"),
    seq: z.number().int().min(0),
    x: axis,
    z: axis,
    aim: z.number().min(-7).max(7),
    fire: z.boolean(),
    skill: z.boolean(),
  }),
]);

/** Nổ căn cứ hoặc ăn mừng xong rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 5_500;

/** Giữ căn cứ thì máy là đồng đội: chọn mức càng khó, đồng đội càng vụng. */
const AS_TEAMMATE: Record<BotLevel, BotLevel> = { easy: "hard", medium: "medium", hard: "easy" };

export const tanks: GameDefinition<
  TanksState,
  TanksMove,
  TanksFrame,
  { map: MapId; mode: Mode; minutes: number }
> = {
  id: "tanks",
  minPlayers: 2,
  maxPlayers: 8,
  turnSeconds: 0,
  optionsSchema: z.object({
    map: z.enum(MAP_IDS).default("meadow"),
    mode: z.enum(MODES).default("solo"),
    minutes: z.union([z.literal(2), z.literal(3), z.literal(5)]).default(3),
  }),
  moveSchema,

  createState: ({ playerCount, options, rng }) =>
    createTanksState(playerCount, options.map, options.mode, options.minutes, rng),
  currentSeat: () => null,
  applyMove: (state, seat, move) =>
    move.type === "pick" ? choose(state, seat, move.kind) : enqueue(state, seat, move),
  viewFor: packTanks,
  chooseMove: ({ state, seat, level, rng }) =>
    state.stage === "pick"
      ? { type: "pick", kind: pickKind(rng) }
      : {
          type: "drive",
          ...think(state, seat, SKILLS[state.mode === "defend" ? AS_TEAMMATE[level] : level], rng),
          seq: state.seats[seat]!.ack + 1,
        },
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickTanks,
    idleSeats: ({ stage, seats, players }) =>
      players.flatMap(({ pick, backAt }, seat) => {
        if (stage === "pick") return pick === null ? [seat] : [];
        return stage === "play" && backAt === null && seats[seat]!.queue.length === 0 ? [seat] : [];
      }),
    hurry: hurryTanks,
    hasSecrets: true,
    isResting: ({ stage, players }, seat) => stage !== "play" || players[seat]!.backAt !== null,
  },
};
