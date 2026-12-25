import { z } from "zod";
import type { ChatRule, GameDefinition } from "../types";
import { chooseWerewolfMove } from "./bot";
import {
  CLAIMS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  act,
  actorsOf,
  campOf,
  createWerewolfState,
  endPhase,
  isGhost,
  pendingOf,
  phaseTiming,
  type Ballot,
  type Camp,
  type Death,
  type Phase,
  type Role,
  type Statement,
  type VoteRecord,
  type WerewolfMove,
  type WerewolfState,
} from "./logic";

export type { WerewolfMove };

const optionsSchema = z.object({
  discussSeconds: z.union([z.literal(45), z.literal(90), z.literal(180)]).default(90),
});
const seat = z
  .number()
  .int()
  .min(0)
  .max(MAX_PLAYERS - 1);
const moveSchema: z.ZodType<WerewolfMove> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("pick"), target: seat.nullable() }),
  z.object({ type: z.literal("potion"), heal: z.boolean(), poison: seat.nullable() }),
  z.object({ type: z.literal("vote"), target: seat.nullable() }),
  z.object({ type: z.literal("say"), claim: z.enum(CLAIMS), target: seat.nullable() }),
]);

export type WerewolfView = {
  phase: Phase;
  phaseId: number;
  day: number;
  salt: number;
  /** Vai của mình; `null` là người xem. */
  role: Role | null;
  /** `role` chỉ có khi người xem được phép biết. */
  players: { alive: boolean; role: Role | null; death: Death | null }[];
  /** Các vai có trong ván, ai cũng biết. */
  deck: Role[];
  news: Death[];
  statements: Statement[];
  votes: Ballot[];
  voteHistory: VoteRecord[];
  /** Ai đã bấm xong ở chặng công khai (xem vai, bàn bạc, bỏ phiếu). */
  ready: boolean[];
  /** Mình có việc ở chặng này không, và đã làm xong chưa. */
  canAct: boolean;
  hasActed: boolean;
  /** Chỉ sói thấy: đồng bọn đang chọn ai. */
  wolfPicks: (number | null)[] | null;
  sightings: WerewolfState["sightings"];
  guard: { target: number | null; last: number | null } | null;
  /** Chỉ phù thuỷ thấy, trong chặng của mình. */
  witch: { victim: number | null; heal: boolean; poison: boolean } | null;
  hunter: number | null;
  winner: Camp | null;
};

const PUBLIC_PHASES: readonly Phase[] = ["roles", "discuss", "vote"];

export function viewWerewolf(state: WerewolfState, viewer: number | null): WerewolfView {
  const { phase, roles, alive } = state;
  const own = viewer === null ? null : roles[viewer]!;
  const seesAll = phase === "over" || (viewer !== null && isGhost(state, viewer));
  const canAct = viewer !== null && actorsOf(state).includes(viewer);
  return {
    phase,
    phaseId: state.phaseId,
    day: state.day,
    salt: state.salt,
    role: own,
    players: roles.map((role, seat) => {
      const known =
        seesAll || !alive[seat] || seat === viewer || (own === "wolf" && role === "wolf");
      return {
        alive: alive[seat]!,
        role: known ? role : null,
        death: state.deaths.find((death) => death.seat === seat) ?? null,
      };
    }),
    deck: roles.toSorted(),
    news: state.news,
    statements: state.statements,
    votes: state.votes,
    voteHistory: state.voteHistory,
    ready: PUBLIC_PHASES.includes(phase) ? state.acted : [],
    canAct,
    hasActed: canAct && state.acted[viewer]!,
    wolfPicks: phase === "night" && (own === "wolf" || seesAll) ? state.wolfPicks : null,
    sightings: own === "seer" ? state.sightings : [],
    guard:
      own === "guard" && phase === "night"
        ? { target: state.guarded, last: state.lastGuarded }
        : null,
    witch:
      own === "witch" && phase === "witch" && canAct
        ? // Hết thuốc cứu thì không được biết ai bị cắn nữa.
          { victim: state.potions.heal ? state.victim : null, ...state.potions }
        : null,
    hunter: phase === "hunter" ? state.hunter : null,
    winner: state.winner,
  };
}

/** Đêm chỉ sói nói được với nhau; người chết chỉ nói với người chết. */
function chatRule(state: WerewolfState, speaker: number | null): ChatRule {
  if (state.phase === "over") return { channel: "all" };
  const seats = state.roles.map((_, index) => index);
  if (speaker === null || isGhost(state, speaker)) {
    return { channel: "dead", seats: seats.filter((s) => isGhost(state, s)), spectators: true };
  }
  if (state.phase !== "night" && state.phase !== "witch") return { channel: "all" };
  if (state.roles[speaker] !== "wolf") return null;
  return { channel: "wolves", seats: seats.filter((s) => state.roles[s] === "wolf") };
}

export const werewolf: GameDefinition<
  WerewolfState,
  WerewolfMove,
  WerewolfView,
  z.infer<typeof optionsSchema>
> = {
  id: "werewolf",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  turnSeconds: 30,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, rng }) =>
    createWerewolfState(playerCount, options.discussSeconds, rng),
  // Cả làng cùng làm một lúc nên không có "tới lượt ai"; phòng chạy theo `phase`.
  currentSeat: () => null,
  applyMove: act,
  viewFor: viewWerewolf,
  chooseMove: ({ state, seat, level, rng }) =>
    chooseWerewolfMove(viewWerewolf(state, seat), seat, level, rng),

  result({ winner, roles }) {
    if (!winner) return null;
    const winners = roles.filter((role) => campOf(role) === winner).length;
    return { places: roles.map((role) => (campOf(role) === winner ? 1 : winners + 1)) };
  },

  phase: (state) => ({
    id: state.phaseId,
    ...phaseTiming(state),
    pending: pendingOf(state),
    optional: state.phase === "roles" || state.phase === "discuss",
  }),
  endPhase,
  isOut: isGhost,
  chatRule,
};
