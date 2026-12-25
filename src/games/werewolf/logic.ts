import { randomInt, shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";

export const ROLES = ["wolf", "seer", "guard", "witch", "hunter", "jester", "villager"] as const;
export type Role = (typeof ROLES)[number];
export type Camp = "wolves" | "village" | "jester";
export type Cause = "bite" | "poison" | "vote" | "shot";
export type Death = { seat: number; cause: Cause; day: number };

/**
 * Kịch bản một ván: chia vai → [đêm → phù thuỷ → sáng → bàn bạc → bỏ phiếu → phán quyết] lặp lại.
 * Thợ săn chết thì chen thêm "hunter" → "shot" rồi mới đi tiếp.
 */
export type Phase =
  | "roles"
  | "night"
  | "witch"
  | "dawn"
  | "discuss"
  | "vote"
  | "verdict"
  | "hunter"
  | "shot"
  | "over";

export const CLAIMS = ["suspect", "trust", "seenWolf", "seenGood", "innocent"] as const;
export type Claim = (typeof CLAIMS)[number];
/** Câu nói bấm sẵn: người chơi khỏi gõ, máy đọc hiểu được để suy luận. */
export type Statement = {
  id: number;
  day: number;
  seat: number;
  claim: Claim;
  target: number | null;
};

export type Ballot = number | "skip" | null;
export type VoteRecord = { day: number; votes: Ballot[]; hanged: number | null };

export type WerewolfState = {
  phase: Phase;
  /** Tăng mỗi lần sang chặng mới. */
  phaseId: number;
  /** Đêm thứ mấy, ngày cùng số với đêm liền trước. */
  day: number;
  discussSeconds: number;
  /** Số ngẫu nhiên của ván, để linh cảm của máy không lặp lại giữa các ván. */
  salt: number;
  roles: Role[];
  alive: boolean[];
  /** Ai đã làm xong việc của chặng này. */
  acted: boolean[];
  wolfPicks: (number | null)[];
  /** Ghế sói chọn theo thứ tự bấm, để phân xử khi hoà phiếu. */
  wolfOrder: number[];
  sightings: { day: number; target: number; wolf: boolean }[];
  guarded: number | null;
  lastGuarded: number | null;
  victim: number | null;
  healed: boolean;
  poisoned: number | null;
  potions: { heal: boolean; poison: boolean };
  /** Phù thuỷ đã chết thì chặng của phù thuỷ vẫn kéo dài ngẫu nhiên, không thì cả làng đoán ra. */
  witchIdleMs: number;
  votes: Ballot[];
  voteHistory: VoteRecord[];
  statements: Statement[];
  deaths: Death[];
  /** Những cái chết đang được công bố ở chặng này. */
  news: Death[];
  /** Thợ săn vừa chết và còn một phát súng. */
  hunter: number | null;
  /** Chặng đi tiếp sau khi công bố xong. */
  next: "discuss" | "night";
  winner: Camp | null;
};

export type WerewolfMove =
  | { type: "ready" }
  | { type: "pick"; target: number | null }
  | { type: "potion"; heal: boolean; poison: number | null }
  | { type: "vote"; target: number | null }
  | { type: "say"; claim: Claim; target: number | null };

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 12;
export const MAX_STATEMENTS = 4;
/** Quãng diễn một cái chết trong bản tin sáng. */
export const DEATH_MS = 4_500;

/** Các vai trong ván theo số người; ai cũng biết ván có những vai nào. */
export function deckFor(playerCount: number): Role[] {
  const wolves = playerCount >= 10 ? 3 : playerCount >= 7 ? 2 : 1;
  const special: Role[] = ["seer", "guard"];
  if (playerCount >= 7) special.push("witch");
  if (playerCount >= 6) special.push("hunter");
  if (playerCount >= 9) special.push("jester");
  const deck: Role[] = [...Array<Role>(wolves).fill("wolf"), ...special];
  return [...deck, ...Array<Role>(playerCount - deck.length).fill("villager")];
}

export const campOf = (role: Role): Camp =>
  role === "wolf" ? "wolves" : role === "jester" ? "jester" : "village";

export function createWerewolfState(
  playerCount: number,
  discussSeconds: number,
  rng: Rng,
): WerewolfState {
  const nobody = Array.from({ length: playerCount }, () => null);
  return {
    phase: "roles",
    phaseId: 0,
    day: 0,
    discussSeconds,
    salt: randomInt(rng, 2 ** 31),
    roles: shuffle(deckFor(playerCount), rng),
    alive: nobody.map(() => true),
    acted: nobody.map(() => false),
    wolfPicks: nobody,
    wolfOrder: [],
    sightings: [],
    guarded: null,
    lastGuarded: null,
    victim: null,
    healed: false,
    poisoned: null,
    potions: { heal: true, poison: true },
    witchIdleMs: 0,
    votes: nobody,
    voteHistory: [],
    statements: [],
    deaths: [],
    news: [],
    hunter: null,
    next: "discuss",
    winner: null,
  };
}

const NIGHT_ROLES: readonly Role[] = ["wolf", "seer", "guard"];

/** Ghế có việc phải làm ở chặng này, kể cả đã làm xong. */
export function actorsOf(state: WerewolfState): number[] {
  const { phase, roles, alive, potions, hunter } = state;
  const living = alive.flatMap((ok, seat) => (ok ? [seat] : []));
  if (phase === "roles" || phase === "discuss" || phase === "vote") return living;
  if (phase === "night") return living.filter((seat) => NIGHT_ROLES.includes(roles[seat]!));
  if (phase === "witch") {
    return potions.heal || potions.poison ? living.filter((seat) => roles[seat] === "witch") : [];
  }
  return phase === "hunter" && hunter !== null ? [hunter] : [];
}

export const pendingOf = (state: WerewolfState) =>
  actorsOf(state).filter((seat) => !state.acted[seat]);

/** Đã chết và hết việc: được thấy mọi vai, chỉ nói chuyện với người chết. */
export const isGhost = (state: WerewolfState, seat: number) =>
  !state.alive[seat] && state.hunter !== seat;

export function phaseTiming(state: WerewolfState): { durationMs: number; minMs: number } {
  const fixed = (ms: number) => ({ durationMs: ms, minMs: ms });
  switch (state.phase) {
    case "roles":
      return { durationMs: 15_000, minMs: 5_000 };
    case "night":
      return { durationMs: 35_000, minMs: 9_000 };
    case "witch":
      return actorsOf(state).length > 0
        ? { durationMs: 25_000, minMs: 5_000 }
        : fixed(state.witchIdleMs);
    case "dawn":
      return fixed((state.news.length + 1) * DEATH_MS);
    case "discuss":
      return { durationMs: state.discussSeconds * 1000, minMs: 3_000 };
    case "vote":
      return { durationMs: 30_000, minMs: 3_000 };
    case "verdict":
      return fixed(state.news.length > 0 ? 9_000 : 5_000);
    case "hunter":
      return { durationMs: 20_000, minMs: 1_500 };
    case "shot":
      return fixed(6_500);
    case "over":
      return fixed(0);
  }
}

// --- Nước đi -------------------------------------------------------------------

const invalid = () => new IllegalMoveError("invalidMove");

export function act(state: WerewolfState, seat: number, move: WerewolfMove): WerewolfState {
  if (!actorsOf(state).includes(seat)) throw new IllegalMoveError("notYourTurn");
  const isLiving = (target: number) => state.alive[target] === true;
  const done = { ...state, acted: state.acted.with(seat, true) };

  if (move.type === "say") {
    if (state.phase !== "discuss" && state.phase !== "vote") throw invalid();
    const mine = state.statements.filter((s) => s.day === state.day && s.seat === seat);
    if (mine.length >= MAX_STATEMENTS) throw new IllegalMoveError("saidEnough");
    const { claim } = move;
    const target = claim === "innocent" ? null : move.target;
    if (claim !== "innocent" && (target === null || target === seat || !isLiving(target))) {
      throw invalid();
    }
    const id = (state.statements.at(-1)?.id ?? 0) + 1;
    return {
      ...state,
      statements: [...state.statements, { id, day: state.day, seat, claim, target }],
    };
  }
  if (move.type === "ready") {
    if (state.phase !== "roles" && state.phase !== "discuss") throw invalid();
    return done;
  }
  if (move.type === "vote") {
    const { target } = move;
    if (state.phase !== "vote" || (target !== null && !isLiving(target))) throw invalid();
    return { ...done, votes: state.votes.with(seat, target ?? "skip") };
  }
  if (move.type === "potion") {
    const { heal, poison } = move;
    if (state.phase !== "witch" || state.acted[seat]) throw invalid();
    if (heal && (!state.potions.heal || state.victim === null)) throw invalid();
    if (poison !== null && (!state.potions.poison || poison === seat || !isLiving(poison))) {
      throw invalid();
    }
    const potions = {
      heal: state.potions.heal && !heal,
      poison: state.potions.poison && poison === null,
    };
    // `acted` khoá lượt trước khi thuốc trừ đi, nên hết thuốc giữa chặng cũng không sao.
    return { ...done, potions, healed: heal, poisoned: poison };
  }

  const { target } = move;
  if (target !== null && !isLiving(target)) throw invalid();
  if (state.phase === "hunter") {
    if (state.acted[seat]) throw invalid();
    return { ...done, victim: target };
  }
  if (state.phase !== "night") throw invalid();
  switch (state.roles[seat]) {
    case "wolf":
      if (target !== null && state.roles[target] === "wolf") throw invalid();
      return {
        ...done,
        wolfPicks: state.wolfPicks.with(seat, target),
        wolfOrder: [...state.wolfOrder.filter((s) => s !== seat), seat],
      };
    case "seer":
      // Soi xong thấy kết quả ngay nên không được đổi.
      if (state.acted[seat] || target === null || target === seat) throw invalid();
      return {
        ...done,
        sightings: [
          ...state.sightings,
          { day: state.day, target, wolf: state.roles[target] === "wolf" },
        ],
      };
    default:
      if (target !== null && target === state.lastGuarded) throw new IllegalMoveError("sameGuard");
      return { ...done, guarded: target };
  }
}

// --- Chuyển chặng ----------------------------------------------------------------

function enter(state: WerewolfState, phase: Phase, changes: Partial<WerewolfState> = {}) {
  return {
    ...state,
    ...changes,
    phase,
    phaseId: state.phaseId + 1,
    acted: state.acted.map(() => false),
  };
}

function enterNight(state: WerewolfState): WerewolfState {
  return enter(state, "night", {
    day: state.day + 1,
    wolfPicks: state.wolfPicks.map(() => null),
    wolfOrder: [],
    lastGuarded: state.guarded,
    guarded: null,
    victim: null,
    healed: false,
    poisoned: null,
    news: [],
  });
}

/** Con mồi nhiều sói chọn nhất; hoà thì theo con bấm sau cùng. */
export function wolfTarget({ wolfPicks, wolfOrder }: WerewolfState): number | null {
  let best: number | null = null;
  const count = (target: number) => wolfPicks.filter((pick) => pick === target).length;
  for (const wolf of wolfOrder) {
    const target = wolfPicks[wolf] ?? null;
    if (target !== null && (best === null || count(target) >= count(best))) best = target;
  }
  return best;
}

export function winnerOf({ roles, alive }: WerewolfState): Camp | null {
  const living = roles.filter((_, seat) => alive[seat]);
  const wolves = living.filter((role) => role === "wolf").length;
  if (wolves === 0) return "village";
  return wolves * 2 >= living.length ? "wolves" : null;
}

/** Ghi nhận người chết và công bố ở chặng `phase`. */
function announce(
  state: WerewolfState,
  phase: "dawn" | "verdict" | "shot",
  dead: Omit<Death, "day">[],
  changes: Partial<WerewolfState> = {},
): WerewolfState {
  const news = dead.map((death) => ({ ...death, day: state.day }));
  const isDead = (seat: number) => news.some((death) => death.seat === seat);
  // Trúng độc thì không kịp rút súng.
  const hunter = news.find(
    ({ seat, cause }) => state.roles[seat] === "hunter" && cause !== "poison",
  );
  return enter(state, phase, {
    ...changes,
    news,
    deaths: [...state.deaths, ...news],
    alive: state.alive.map((ok, seat) => ok && !isDead(seat)),
    hunter: hunter?.seat ?? null,
  });
}

function breakDawn(state: WerewolfState): WerewolfState {
  const { victim, guarded, healed, poisoned } = state;
  const dead: Omit<Death, "day">[] = [];
  if (victim !== null && victim !== guarded && !healed) dead.push({ seat: victim, cause: "bite" });
  if (poisoned !== null && poisoned !== dead[0]?.seat) {
    dead.push({ seat: poisoned, cause: "poison" });
  }
  return announce(state, "dawn", dead, { next: "discuss" });
}

/** Người bị treo: nhiều phiếu nhất, không hoà, và hơn số phiếu trắng. */
export function countVotes(votes: readonly Ballot[]): number | null {
  const tally = votes.map((_, seat) => votes.filter((vote) => vote === seat).length);
  const top = Math.max(...tally);
  const skips = votes.filter((vote) => vote === "skip").length;
  const leaders = tally.flatMap((count, seat) => (count === top ? [seat] : []));
  return top > skips && leaders.length === 1 ? leaders[0]! : null;
}

function closeVote(state: WerewolfState): WerewolfState {
  const hanged = countVotes(state.votes);
  return announce(state, "verdict", hanged === null ? [] : [{ seat: hanged, cause: "vote" }], {
    voteHistory: [...state.voteHistory, { day: state.day, votes: state.votes, hanged }],
    next: "night",
  });
}

function afterNews(state: WerewolfState): WerewolfState {
  const jester = state.news.find(
    ({ seat, cause }) => cause === "vote" && state.roles[seat] === "jester",
  );
  const told = { news: [] };
  if (jester) return enter(state, "over", { ...told, winner: "jester" });
  if (state.hunter !== null) return enter(state, "hunter", { ...told, victim: null });
  const winner = winnerOf(state);
  if (winner) return enter(state, "over", { ...told, winner });
  return state.next === "night" ? enterNight(state) : enter(state, "discuss", told);
}

/** Hết giờ, hoặc mọi người đã làm xong việc của chặng. */
export function endPhase(state: WerewolfState, rng: Rng): WerewolfState {
  switch (state.phase) {
    case "roles":
      return enterNight(state);
    case "night": {
      const hunted = { ...state, victim: wolfTarget(state) };
      return state.roles.includes("witch")
        ? enter(hunted, "witch", { witchIdleMs: 5_000 + randomInt(rng, 6_000) })
        : breakDawn(hunted);
    }
    case "witch":
      return breakDawn(state);
    case "discuss":
      return enter(state, "vote", { votes: state.votes.map(() => null) });
    case "vote":
      return closeVote(state);
    case "hunter": {
      const target = state.victim;
      const calm = { ...state, hunter: null };
      return target === null
        ? afterNews({ ...calm, news: [] })
        : announce(calm, "shot", [{ seat: target, cause: "shot" }]);
    }
    case "dawn":
    case "verdict":
    case "shot":
      return afterNews(state);
    case "over":
      return state;
  }
}
