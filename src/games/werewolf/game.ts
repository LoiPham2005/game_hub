import { z } from "zod";
import type { ChatRule, GameDefinition } from "../types";
import { chooseWerewolfMove } from "./bot";
import { ROLES, deckProblem, isWolf, parseDeck, rolesOf, type Camp, type Role } from "./roles";
import {
  CLAIMS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  act,
  actorsOf,
  createWerewolfState,
  endPhase,
  isGhost,
  justPardoned,
  mayorOf,
  pendingOf,
  phaseTiming,
  type Ballot,
  type Death,
  type Note,
  type Phase,
  type Statement,
  type VoteRecord,
  type WerewolfMove,
  type WerewolfState,
  winnersOf,
} from "./logic";

export type { WerewolfMove };

const optionsSchema = z.object({
  discussSeconds: z.union([z.literal(45), z.literal(90), z.literal(180)]).default(90),
  /** Tên bộ vai có sẵn hoặc danh sách vai tự chọn, xem `parseDeck`. */
  roles: z
    .string()
    .max(200)
    .refine((value) => parseDeck(value) !== null)
    .default("balanced"),
});
const seat = z
  .number()
  .int()
  .min(0)
  .max(MAX_PLAYERS - 1);
const moveSchema: z.ZodType<WerewolfMove> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({
    type: z.literal("pick"),
    target: seat.nullable(),
    infect: z.boolean().optional(),
  }),
  z.object({ type: z.literal("pair"), targets: z.array(seat).min(1).max(2) }),
  z.object({ type: z.literal("peek") }),
  z.object({ type: z.literal("potion"), heal: z.boolean(), poison: seat.nullable() }),
  z.object({ type: z.literal("vote"), target: seat.nullable() }),
  z.object({
    type: z.literal("say"),
    claim: z.enum(CLAIMS),
    target: seat.nullable(),
    role: z.enum(ROLES).optional(),
  }),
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
  /** Những điều riêng mình biết, theo thứ tự thời gian. */
  notes: Note[];
  /** Không được chọn lại người này (bảo vệ, pháp sư câm). */
  barred: number | null;
  /** Đầu đàn còn phép biến người thành sói. */
  canInfect: boolean;
  /** Ai đã bị thổi sáo; chỉ người thổi sáo thấy. */
  charmed: number[];
  /** Chỉ phù thuỷ thấy, trong chặng của mình. `doomed`: đêm nay thuốc cứu vô dụng. */
  witch: { victim: number | null; heal: boolean; poison: boolean; doomed: boolean } | null;
  /** Ai cũng biết: trưởng làng, người bị câm hôm nay, bầy sói đang nổi giận. */
  mayor: number | null;
  muted: number | null;
  isRaging: boolean;
  /** Hoàng tử đã lộ mặt; `isPardon` là vừa được tha trong phán quyết này. */
  pardoned: number | null;
  isPardon: boolean;
  hunter: number | null;
  winner: Camp | null;
  /** Hết ván mới có. */
  winners: number[];
};

const PUBLIC_PHASES: readonly Phase[] = ["roles", "discuss", "vote"];

export function viewWerewolf(state: WerewolfState, viewer: number | null): WerewolfView {
  const { phase, roles, alive } = state;
  const own = viewer === null ? null : roles[viewer]!;
  const seesAll = phase === "over" || (viewer !== null && isGhost(state, viewer));
  const mayor = mayorOf(state);
  const isNight = phase === "night" || phase === "witch";
  const canAct = viewer !== null && actorsOf(state).includes(viewer);
  return {
    phase,
    phaseId: state.phaseId,
    day: state.day,
    salt: state.salt,
    role: own,
    players: roles.map((role, seat) => {
      const known =
        seesAll ||
        !alive[seat] ||
        seat === viewer ||
        seat === state.pardoned ||
        (isWolf(role) && (isWolf(own) || own === "traitor"));
      return {
        alive: alive[seat]!,
        role: known ? role : seat === mayor ? "mayor" : null,
        death: state.deaths.find((death) => death.seat === seat) ?? null,
      };
    }),
    deck: state.dealt.toSorted((a, b) => ROLES.indexOf(a) - ROLES.indexOf(b)),
    news: state.news,
    statements: state.statements,
    votes: state.votes,
    voteHistory: state.voteHistory,
    ready: PUBLIC_PHASES.includes(phase) ? state.acted : [],
    canAct,
    hasActed: canAct && state.acted[viewer]!,
    wolfPicks: phase === "night" && (isWolf(own) || seesAll) ? state.wolfPicks : null,
    notes: state.notes.flatMap(({ seat, ...note }) => (seat === viewer ? [note] : [])),
    barred: own === "guard" ? state.lastGuarded : own === "silencer" ? state.muted : null,
    canInfect: own === "alpha" && state.powers.infect,
    charmed: own === "piper" || seesAll ? state.charmed : [],
    witch:
      own === "witch" && phase === "witch" && canAct
        ? // Hết thuốc cứu thì không được biết ai bị cắn nữa.
          {
            victim: state.potions.heal ? state.victim : null,
            ...state.potions,
            doomed: state.isRaging,
          }
        : null,
    mayor,
    muted: isNight ? null : state.muted,
    isRaging: isNight && state.isRaging,
    pardoned: state.pardoned,
    isPardon: justPardoned(state),
    hunter: phase === "hunter" ? state.hunter : null,
    winner: state.winner,
    winners: phase === "over" ? winnersOf(state) : [],
  };
}

/** Đêm chỉ sói nói được với nhau; người chết chỉ nói với người chết. */
function chatRule(state: WerewolfState, speaker: number | null): ChatRule {
  if (state.phase === "over") return { channel: "all" };
  const seats = state.roles.map((_, index) => index);
  if (speaker === null || isGhost(state, speaker)) {
    return { channel: "dead", seats: seats.filter((s) => isGhost(state, s)), spectators: true };
  }
  if (state.phase !== "night" && state.phase !== "witch") {
    return state.muted === speaker ? null : { channel: "all" };
  }
  if (!isWolf(state.roles[speaker]!)) return null;
  return { channel: "wolves", seats: seats.filter((s) => isWolf(state.roles[s]!)) };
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
    createWerewolfState(playerCount, options.discussSeconds, rng, options.roles),
  optionsProblem({ roles: value }, playerCount) {
    const roles = rolesOf(value, playerCount);
    return roles && deckProblem(roles, playerCount) ? "badDeck" : null;
  },
  // Cả làng cùng làm một lúc nên không có "tới lượt ai"; phòng chạy theo `phase`.
  currentSeat: () => null,
  applyMove: act,
  viewFor: viewWerewolf,
  chooseMove: ({ state, seat, level, rng }) =>
    chooseWerewolfMove(viewWerewolf(state, seat), seat, level, rng),

  result(state) {
    if (!state.winner) return null;
    const winners = winnersOf(state);
    return {
      places: state.roles.map((_, index) => (winners.includes(index) ? 1 : winners.length + 1)),
    };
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
