import { randomInt, shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import { campOf, dealtDeck, isWolf, type Camp, type Role } from "./roles";

export type Cause =
  "bite" | "poison" | "vote" | "shot" | "stab" | "holy" | "backfire" | "heartbreak";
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

export const CLAIMS = ["suspect", "trust", "seenWolf", "seenGood", "innocent", "role"] as const;
export type Claim = (typeof CLAIMS)[number];
/** Câu nói bấm sẵn: người chơi khỏi gõ, máy đọc hiểu được để suy luận. */
export type Statement = {
  id: number;
  day: number;
  seat: number;
  claim: Claim;
  target: number | null;
  /** Vai tự nhận, chỉ có khi `claim` là "role". */
  role: Role | null;
};

/** Điều riêng một người biết. Chỉ gửi cho đúng người đó. */
export type Note = { day: number } & (
  | { type: "seen"; target: number; wolf: boolean }
  | { type: "compared"; targets: [number, number]; same: boolean }
  | { type: "glimpsed"; targets: [number, number] }
  | { type: "lover"; target: number }
  | { type: "charmed" | "turned" | "survived" | "sawNobody" }
);

/** Những việc đã chọn trong đêm, sáng ra mới có tác dụng. */
type Tonight = {
  guarded: number | null;
  /** Đầu đàn muốn biến con mồi thành sói thay vì cắn chết. */
  infect: boolean;
  stabbed: number | null;
  holy: number | null;
  silenced: number | null;
  charmed: number[];
  /** Cô bé hé mắt bị sói bắt gặp. */
  caught: number | null;
  healed: boolean;
  poisoned: number | null;
};
const QUIET: Tonight = {
  guarded: null,
  infect: false,
  stabbed: null,
  holy: null,
  silenced: null,
  charmed: [],
  caught: null,
  healed: false,
  poisoned: null,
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
  /** Vai lúc chia; người bị biến thành sói vẫn giữ vai cũ ở đây. */
  dealt: Role[];
  roles: Role[];
  alive: boolean[];
  /** Ai đã làm xong việc của chặng này. */
  acted: boolean[];
  wolfPicks: (number | null)[];
  /** Ghế sói chọn theo thứ tự bấm, để phân xử khi hoà phiếu. */
  wolfOrder: number[];
  notes: (Note & { seat: number })[];
  tonight: Tonight;
  lastGuarded: number | null;
  victim: number | null;
  potions: { heal: boolean; poison: boolean };
  /** Phép dùng một lần của đầu đàn và thầy tu, còn thì `true`. */
  powers: { infect: boolean; holy: boolean };
  /** Sói con vừa chết: đêm tới không gì cứu được con mồi. */
  avenge: boolean;
  isRaging: boolean;
  lovers: [number, number] | null;
  charmed: number[];
  /** Người phải im lặng trong ngày. */
  muted: number | null;
  /** Hoàng tử đã lộ mặt và được tha. */
  pardoned: number | null;
  elderHurt: boolean;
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
  | { type: "pick"; target: number | null; infect?: boolean }
  | { type: "pair"; targets: number[] }
  | { type: "peek" }
  | { type: "potion"; heal: boolean; poison: number | null }
  | { type: "vote"; target: number | null }
  | { type: "say"; claim: Claim; target: number | null; role?: Role };

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 12;
export const MAX_STATEMENTS = 4;
/** Quãng diễn một cái chết trong bản tin sáng. */
export const DEATH_MS = 4_500;
/** Hé mắt một lần thì ngần này khả năng bị sói bắt gặp. */
export const CAUGHT_CHANCE = 0.25;

export function createWerewolfState(
  playerCount: number,
  discussSeconds: number,
  rng: Rng,
  deck = "balanced",
): WerewolfState {
  const roles = shuffle(dealtDeck(deck, playerCount, rng), rng);
  const nobody = Array.from({ length: playerCount }, () => null);
  return {
    phase: "roles",
    phaseId: 0,
    day: 0,
    discussSeconds,
    salt: randomInt(rng, 2 ** 31),
    dealt: roles,
    roles,
    alive: nobody.map(() => true),
    acted: nobody.map(() => false),
    wolfPicks: nobody,
    wolfOrder: [],
    notes: [],
    tonight: QUIET,
    lastGuarded: null,
    victim: null,
    potions: { heal: true, poison: true },
    powers: { infect: true, holy: true },
    avenge: false,
    isRaging: false,
    lovers: null,
    charmed: [],
    muted: null,
    pardoned: null,
    elderHurt: false,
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

function hasNightWork({ roles, day, powers }: WerewolfState, seat: number): boolean {
  switch (roles[seat]) {
    case "cupid":
      return day === 1;
    case "priest":
      return powers.holy;
    case "traitor":
    case "hunter":
    case "witch":
    case "elder":
    case "prince":
    case "mayor":
    case "jester":
    case "villager":
      return false;
    default:
      return true;
  }
}

/** Ghế có việc phải làm ở chặng này, kể cả đã làm xong. */
export function actorsOf(state: WerewolfState): number[] {
  const { phase, roles, alive, potions, hunter } = state;
  const living = alive.flatMap((ok, seat) => (ok ? [seat] : []));
  if (phase === "roles" || phase === "discuss" || phase === "vote") return living;
  if (phase === "night") return living.filter((seat) => hasNightWork(state, seat));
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
      return { durationMs: 40_000, minMs: 9_000 };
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
      if (state.news.length > 0) return fixed(4_500 + state.news.length * DEATH_MS);
      return fixed(justPardoned(state) ? 7_000 : 5_000);
    case "hunter":
      return { durationMs: 20_000, minMs: 1_500 };
    case "shot":
      return fixed(2_000 + state.news.length * DEATH_MS);
    case "over":
      return fixed(0);
  }
}

/** Hoàng tử lộ mặt đúng trong phiên phán quyết này. */
export const justPardoned = ({ phase, news, pardoned, voteHistory }: PardonInfo) =>
  phase === "verdict" &&
  news.length === 0 &&
  pardoned !== null &&
  voteHistory.at(-1)?.hanged === pardoned;
type PardonInfo = Pick<WerewolfState, "phase" | "news" | "pardoned" | "voteHistory">;

/** Vai mỗi người tự nhận gần nhất. */
export function claimedRoles(statements: Statement[]): Map<number, Role> {
  const claims = new Map<number, Role>();
  for (const { seat, claim, role } of statements) {
    if (claim === "role" && role) claims.set(seat, role);
    if (claim === "seenWolf" || claim === "seenGood") claims.set(seat, "seer");
  }
  return claims;
}

// --- Nước đi -------------------------------------------------------------------

const invalid = () => new IllegalMoveError("invalidMove");

export function act(
  state: WerewolfState,
  seat: number,
  move: WerewolfMove,
  rng: Rng,
): WerewolfState {
  if (!actorsOf(state).includes(seat)) throw new IllegalMoveError("notYourTurn");
  const isLiving = (target: number) => state.alive[target] === true;
  const done = { ...state, acted: state.acted.with(seat, true) };

  if (move.type === "say") {
    if (state.phase !== "discuss" && state.phase !== "vote") throw invalid();
    if (state.muted === seat) throw new IllegalMoveError("silenced");
    const mine = state.statements.filter((s) => s.day === state.day && s.seat === seat);
    if (mine.length >= MAX_STATEMENTS) throw new IllegalMoveError("saidEnough");
    const { claim } = move;
    const isAboutSelf = claim === "innocent" || claim === "role";
    const target = isAboutSelf ? null : move.target;
    const role = claim === "role" ? (move.role ?? null) : null;
    // Chỉ nhận được vai có trong ván.
    if (claim === "role" && (role === null || !state.dealt.includes(role))) throw invalid();
    if (!isAboutSelf && (target === null || target === seat || !isLiving(target))) {
      throw invalid();
    }
    const id = (state.statements.at(-1)?.id ?? 0) + 1;
    return {
      ...state,
      statements: [...state.statements, { id, day: state.day, seat, claim, target, role }],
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
    if (heal && (!state.potions.heal || state.victim === null || state.isRaging)) throw invalid();
    if (poison !== null && (!state.potions.poison || poison === seat || !isLiving(poison))) {
      throw invalid();
    }
    const potions = {
      heal: state.potions.heal && !heal,
      poison: state.potions.poison && poison === null,
    };
    // `acted` khoá lượt trước khi thuốc trừ đi, nên hết thuốc giữa chặng cũng không sao.
    return { ...done, potions, tonight: { ...state.tonight, healed: heal, poisoned: poison } };
  }

  if (state.phase === "night") return actAtNight(state, done, seat, move, rng);
  if (move.type !== "pick" || state.phase !== "hunter" || state.acted[seat]) throw invalid();
  if (move.target !== null && !isLiving(move.target)) throw invalid();
  return { ...done, victim: move.target };
}

function actAtNight(
  state: WerewolfState,
  done: WerewolfState,
  seat: number,
  move: WerewolfMove,
  rng: Rng,
): WerewolfState {
  const { roles, alive, day, tonight } = state;
  const role = roles[seat]!;
  const plan = (changes: Partial<Tonight>) => ({ ...done, tonight: { ...tonight, ...changes } });
  const learn = (...notes: (Note & { seat: number })[]) => ({
    ...done,
    notes: [...state.notes, ...notes],
  });

  if (move.type === "pair") {
    // Kết quả hiện ra ngay nên không được đổi.
    if (state.acted[seat]) throw invalid();
    const { targets } = move;
    const [first, second] = targets;
    const isValid =
      first !== undefined &&
      targets.length <= 2 &&
      first !== second &&
      targets.every((target) => alive[target]);
    if (!isValid) throw invalid();
    if (role === "piper") {
      if (targets.some((target) => target === seat || state.charmed.includes(target))) {
        throw invalid();
      }
      return plan({ charmed: targets });
    }
    if (second === undefined) throw invalid();
    if (role === "cupid") {
      return {
        ...learn(
          { seat: first, day, type: "lover", target: second },
          { seat: second, day, type: "lover", target: first },
        ),
        lovers: [first, second],
      };
    }
    if (role !== "detective" || targets.includes(seat)) throw invalid();
    const same = campOf(roles[first]!) === campOf(roles[second]!);
    return learn({ seat, day, type: "compared", targets: [first, second], same });
  }

  if (move.type === "peek") {
    if (role !== "girl" || state.acted[seat]) throw invalid();
    const others = roles.flatMap((_, other) => (alive[other] && other !== seat ? [other] : []));
    const pick = (seats: number[]) => seats[randomInt(rng, seats.length)]!;
    const wolves = others.filter((other) => isWolf(roles[other]!));
    // Sói đã chết hết mà ván còn tiếp vì sát nhân.
    if (wolves.length === 0) return learn({ seat, day, type: "sawNobody" });
    const wolf = pick(wolves);
    const human = pick(others.filter((other) => !isWolf(roles[other]!)));
    const targets = shuffle([wolf, human], rng) as [number, number];
    const seen = learn({ seat, day, type: "glimpsed", targets });
    return rng() < CAUGHT_CHANCE ? { ...seen, tonight: { ...tonight, caught: seat } } : seen;
  }

  if (move.type !== "pick") throw invalid();
  const { target } = move;
  if (target !== null && !alive[target]) throw invalid();
  if (isWolf(role)) {
    if (target !== null && isWolf(roles[target]!)) throw invalid();
    if (move.infect && (role !== "alpha" || !state.powers.infect || target === null)) {
      throw invalid();
    }
    return {
      ...done,
      wolfPicks: state.wolfPicks.with(seat, target),
      wolfOrder: [...state.wolfOrder.filter((s) => s !== seat), seat],
      tonight: role === "alpha" ? { ...tonight, infect: move.infect === true } : tonight,
    };
  }
  switch (role) {
    case "seer":
      // Soi xong thấy kết quả ngay nên không được đổi.
      if (state.acted[seat] || target === null || target === seat) throw invalid();
      return learn({
        seat,
        day,
        type: "seen",
        target,
        wolf: isWolf(roles[target]!) && roles[target] !== "shadow",
      });
    case "guard":
      if (target !== null && target === state.lastGuarded) throw new IllegalMoveError("sameGuard");
      return plan({ guarded: target });
    case "silencer":
      if (target !== null && target === state.muted) throw new IllegalMoveError("sameSilence");
      return plan({ silenced: target });
    case "killer":
      if (target === seat) throw invalid();
      return plan({ stabbed: target });
    case "priest":
      if (target === seat) throw invalid();
      return plan({ holy: target });
    default:
      // Thần tình yêu, thám tử, cô bé, người thổi sáo: bỏ qua đêm nay.
      if (target !== null) throw invalid();
      return done;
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
    lastGuarded: state.tonight.guarded,
    tonight: QUIET,
    victim: null,
    isRaging: state.avenge,
    avenge: false,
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

export function winnerOf({ roles, alive, lovers, charmed }: WerewolfState): Camp | null {
  const living = roles.flatMap((role, seat) => (alive[seat] ? [{ role, seat }] : []));
  if (lovers && living.length === 2 && lovers.every((seat) => alive[seat])) {
    // Khác phe mà sống tới cuối cùng thì cả hai cùng thắng; cùng phe thì phe đó thắng như thường.
    if (campOf(roles[lovers[0]]!) !== campOf(roles[lovers[1]]!)) return "lovers";
  }
  const piper = living.find(({ role }) => role === "piper");
  if (piper && living.every(({ role, seat }) => role === "piper" || charmed.includes(seat))) {
    return "piper";
  }
  // Còn sát nhân thì chưa phe nào yên.
  if (living.some(({ role }) => role === "killer")) return living.length <= 2 ? "killer" : null;
  const wolves = living.filter(({ role }) => isWolf(role)).length;
  if (wolves === 0) return "village";
  return wolves * 2 >= living.length ? "wolves" : null;
}

/** Người thắng, kể cả đã chết. */
export const winnersOf = ({ winner, roles, lovers }: WerewolfState): number[] =>
  winner === "lovers"
    ? [...lovers!]
    : roles.flatMap((role, seat) => (campOf(role) === winner ? [seat] : []));

/** Ghi nhận người chết và công bố ở chặng `phase`. */
function announce(
  state: WerewolfState,
  phase: "dawn" | "verdict" | "shot",
  dead: Omit<Death, "day">[],
  changes: Partial<WerewolfState> = {},
): WerewolfState {
  const partner = state.lovers?.find(
    (seat, index, pair) =>
      state.alive[seat] &&
      dead.every((death) => death.seat !== seat) &&
      dead.some((death) => death.seat === pair[1 - index]),
  );
  const news = dead.map((death) => ({ ...death, day: state.day }));
  if (partner !== undefined) news.push({ seat: partner, cause: "heartbreak", day: state.day });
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
    avenge: state.avenge || news.some(({ seat }) => state.roles[seat] === "cub"),
  });
}

function breakDawn(state: WerewolfState): WerewolfState {
  const { victim, tonight, roles, day, isRaging, powers } = state;
  const { guarded, healed, poisoned, stabbed, holy, silenced } = tonight;
  const dead = new Map<number, Cause>();
  const notes = [...state.notes];
  const changes: Partial<WerewolfState> = {};

  // Sát nhân thì sói cắn không chết.
  const isSafe = !isRaging && (victim === guarded || healed);
  if (victim !== null && !isSafe && roles[victim] !== "killer") {
    if (tonight.infect && powers.infect) {
      changes.roles = roles.with(victim, "wolf");
      changes.powers = { ...powers, infect: false };
      notes.push({ seat: victim, day, type: "turned" });
    } else if (roles[victim] === "elder" && !state.elderHurt && !isRaging) {
      changes.elderHurt = true;
      notes.push({ seat: victim, day, type: "survived" });
    } else {
      dead.set(victim, "bite");
    }
  }
  if (stabbed !== null && stabbed !== guarded && !dead.has(stabbed)) dead.set(stabbed, "stab");
  if (holy !== null) {
    changes.powers = { ...(changes.powers ?? powers), holy: false };
    const isHit = isWolf(roles[holy]!);
    const burned = isHit ? holy : roles.indexOf("priest");
    if (!dead.has(burned)) dead.set(burned, isHit ? "holy" : "backfire");
  }
  if (poisoned !== null && !dead.has(poisoned)) dead.set(poisoned, "poison");
  for (const seat of tonight.charmed) notes.push({ seat, day, type: "charmed" });

  return announce(
    { ...state, ...changes, notes, charmed: [...state.charmed, ...tonight.charmed] },
    "dawn",
    [...dead].map(([seat, cause]) => ({ seat, cause })),
    { next: "discuss", muted: silenced !== null && !dead.has(silenced) ? silenced : null },
  );
}

/** Số phiếu từng người nhận; lá phiếu của trưởng làng tính hai. */
export const tallyVotes = (votes: readonly Ballot[], mayor: number | null = null) =>
  votes.map((_, target) =>
    votes.reduce<number>(
      (sum, vote, seat) => sum + (vote === target ? (seat === mayor ? 2 : 1) : 0),
      0,
    ),
  );

/** Người bị treo: nhiều phiếu nhất, không hoà, và hơn số phiếu trắng. */
export function countVotes(votes: readonly Ballot[], mayor: number | null = null): number | null {
  const tally = tallyVotes(votes, mayor);
  const top = Math.max(...tally);
  const skips = votes.reduce<number>(
    (sum, vote, seat) => sum + (vote === "skip" ? (seat === mayor ? 2 : 1) : 0),
    0,
  );
  const leaders = tally.flatMap((count, seat) => (count === top ? [seat] : []));
  return top > skips && leaders.length === 1 ? leaders[0]! : null;
}

/** Ai cũng biết trưởng làng là ai, kể cả khi người đó đã lén hoá sói. */
export function mayorOf({ dealt }: WerewolfState): number | null {
  const seat = dealt.indexOf("mayor");
  return seat < 0 ? null : seat;
}

function closeVote(state: WerewolfState): WerewolfState {
  const hanged = countVotes(state.votes, mayorOf(state));
  const isPrince = hanged !== null && state.roles[hanged] === "prince" && state.pardoned !== hanged;
  const dead: Omit<Death, "day">[] =
    hanged === null || isPrince ? [] : [{ seat: hanged, cause: "vote" }];
  return announce(state, "verdict", dead, {
    voteHistory: [...state.voteHistory, { day: state.day, votes: state.votes, hanged }],
    pardoned: isPrince ? hanged : state.pardoned,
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
      // Bị bắt gặp thì sói cắn cô bé thay vì con mồi đã chọn.
      const victim = state.tonight.caught ?? wolfTarget(state);
      const hunted = { ...state, victim };
      return state.dealt.includes("witch")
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
