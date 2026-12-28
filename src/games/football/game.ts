import { z } from "zod";
import type { GameDefinition } from "../types";
import { SKILLS, think } from "./brain";
import { createFootballState, enqueue, hurryFootball, tickFootball } from "./logic";
import { distance, isKeeper, teamOf, type FootballMove, type FootballState } from "./match";
import { PITCH_IDS, TICK_MS, type PitchId } from "./pitch";

export type { FootballMove };
export const MINUTES = [2, 3, 5] as const;

const axis = z.number().min(-1).max(1);
const moveSchema: z.ZodType<FootballMove> = z.object({
  seq: z.number().int().min(0),
  x: axis,
  z: axis,
  sprint: z.boolean(),
  pass: z.boolean(),
  shoot: z.boolean(),
});

/** Đội thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 5_000;

type SeatView = { runner: number; ack: number };
export type FootballView = Omit<FootballState, "seats" | "nextEventId"> & { seats: SeatView[] };

export const viewFootball = ({
  seats,
  nextEventId: _nextEventId,
  ...state
}: FootballState): FootballView => ({
  ...state,
  seats: seats.map(({ runner, ack }) => ({ runner, ack })),
});

export const football: GameDefinition<
  FootballState,
  FootballMove,
  FootballView,
  { pitch: PitchId; minutes: number }
> = {
  id: "football",
  minPlayers: 2,
  maxPlayers: 8,
  turnSeconds: 0,
  optionsSchema: z.object({
    pitch: z.enum(PITCH_IDS).default("stadium"),
    minutes: z.union(MINUTES.map((value) => z.literal(value))).default(3),
  }),
  moveSchema,

  createState: ({ playerCount, options, startSeat }) =>
    createFootballState(playerCount, options.pitch, options.minutes, startSeat),
  currentSeat: () => null,
  applyMove: enqueue,
  viewFor: viewFootball,
  chooseMove: ({ state, seat, level, rng }) => {
    const { runner: index, ack } = state.seats[seat]!;
    const buttons = think(state, index, SKILLS[level], rng);
    // Đối thủ có bóng mà đồng đội khác đứng gần hơn hẳn: đổi sang người đó.
    const { ball, runners } = state;
    const isDefending = ball.owner !== null && teamOf(ball.owner) !== teamOf(index);
    const mine = distance(runners[index]!, ball);
    const shouldSwitch =
      isDefending &&
      !runners[index]!.holdsPass &&
      rng() < SKILLS[level].vision * 0.5 &&
      runners.some(
        (mate, other) =>
          teamOf(other) === teamOf(index) &&
          !isKeeper(other) &&
          mate.seat === null &&
          distance(mate, ball) < mine - 2,
      );
    const clean = (value: number) => Math.max(-1, Math.min(1, value));
    return {
      ...buttons,
      x: clean(buttons.x),
      z: clean(buttons.z),
      pass: buttons.pass || shouldSwitch,
      seq: ack + 1,
    };
  },
  settleMs: () => CELEBRATE_MS,
  result: ({ places }) => places && { places },

  realtime: {
    tickMs: TICK_MS,
    tick: tickFootball,
    idleSeats: ({ stage, seats }) =>
      stage === "play"
        ? seats.flatMap(({ queue }, seat) => (queue.length === 0 ? [seat] : []))
        : [],
    hurry: hurryFootball,
    // Đang ăn mừng hay xem chiếu lại thì không ai phải bấm gì.
    isResting: ({ stage }) => stage !== "play",
  },
};
