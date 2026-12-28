import { shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import {
  POT_GAP,
  START_Z,
  isBlocked,
  potUnderStick,
  stepPose,
  toBlind,
  type Pose,
  type Pot,
  type PotKind,
} from "./yard";

export const TICK_MS = 50;
export const MAX_PLAYERS = 8;
export const READY_TICKS = 80;
export const SPIN_TICKS = 40;
export const WALK_TICKS = 460;
export const SWING_TICKS = 11;
export const RESULT_TICKS = 105;
/** Lời hô hiện ngần này nhịp rồi tan. */
export const CALL_TICKS = 32;
/** Hô dồn hơn mức này thì bỏ qua. */
export const CALL_GAP = 11;
/** Cú gậy ăn điểm ra sao: người đập, người hô đúng phe. */
export const POT_POINTS: Record<PotKind, number> = { gold: 10, candy: 6, flour: 0, water: 0 };
export const CALLER_POINTS = 2;

export const CALLS = ["left", "right", "forward", "back", "stop", "hit"] as const;
export type CallWord = (typeof CALLS)[number];
export type Call = { id: number; seat: number; word: CallWord; tick: number };
export type Stage = "ready" | "spin" | "walk" | "swing" | "result" | "over";
type Side = -1 | 0 | 1;

export type ClaypotMove =
  | { type: "call"; word: CallWord }
  /** Giữ nguyên tới lệnh sau; `ticks` thì tự buông sau ngần ấy nhịp (máy dùng). */
  | { type: "steer"; turn: Side; walk: Side; ticks?: number }
  | { type: "swing" };

export type ClaypotState = {
  tick: number;
  stage: Stage;
  /** Nhịp bắt đầu của chặng này. */
  since: number;
  /** Thứ tự bịt mắt; hết một vòng thì quay lại từ đầu. */
  order: number[];
  laps: number;
  turn: number;
  pose: Pose;
  /** Hướng và chỗ đứng lúc vừa xoay xong: gốc toạ độ của người bịt mắt. */
  origin: Pose;
  steer: { turn: Side; walk: Side; until: number | null };
  /** Nhịp gần nhất đâm vào rào. */
  bumpedAt: number | null;
  pots: Pot[];
  /** Ghế nào đang phá đám. Kín tới khi có kết quả. */
  foes: boolean[];
  /** Mọi lời hô trong lượt này. */
  calls: Call[];
  /** Nhịp sớm nhất máy ở ghế này làm việc tiếp. */
  botAt: number[];
  hit: { pot: number | null; kind: PotKind | null } | null;
  scores: number[];
  gains: number[];
  nextId: number;
  places: number[] | null;
};

export type ClaypotView = Pick<
  ClaypotState,
  | "tick"
  | "stage"
  | "since"
  | "order"
  | "laps"
  | "turn"
  | "bumpedAt"
  | "hit"
  | "scores"
  | "gains"
  | "places"
> & {
  striker: number;
  /** Đang bịt mắt: `pose` tính từ chỗ vừa xoay xong, `pots` trống. */
  isBlind: boolean;
  pose: Pose;
  isWalking: boolean;
  pots: (Omit<Pot, "kind"> & { kind: PotKind | null })[];
  /** `null` là chưa được biết. */
  roles: ("friend" | "foe" | null)[];
  /** Có mấy người phá đám; bàn dưới bốn người thì không báo. */
  foeCount: number | null;
  calls: Call[];
  hasCalled: boolean[];
};

export const strikerOf = ({ order, turn }: Pick<ClaypotState, "order" | "turn">) =>
  order[turn % order.length]!;
export const turnCount = ({ order, laps }: Pick<ClaypotState, "order" | "laps">) =>
  order.length * laps;
export const isGood = (kind: PotKind | null) => kind === "gold" || kind === "candy";

/** Luôn ít hơn người hô thật. Bàn dưới bốn người thì có khi không có ai phá, và không báo trước. */
function foeCountOf(callers: number, rng: Rng): number {
  if (callers < 3) return rng() < 0.5 ? 1 : 0;
  return callers === 7 ? 3 : Math.floor((callers + 1) / 3);
}

function startTurn(state: ClaypotState, rng: Rng): ClaypotState {
  const { order, turn, tick } = state;
  const striker = strikerOf(state);
  const lap = Math.floor(turn / order.length);
  const callers = shuffle(
    order.filter((seat) => seat !== striker),
    rng,
  );
  const foes = callers.slice(0, foeCountOf(callers.length, rng));
  const kinds = shuffle<PotKind>(["gold", "candy", "candy", "flour", "water"], rng);
  const pose = { x: (rng() - 0.5) * 3, z: START_Z, heading: 0 };
  return {
    ...state,
    stage: "ready",
    since: tick,
    pose,
    origin: pose,
    steer: { turn: 0, walk: 0, until: null },
    bumpedAt: null,
    // Từ vòng thứ hai niêu bắt đầu đu đưa.
    pots: kinds.map((kind, index) => ({
      kind,
      x: (index - 2) * POT_GAP,
      sway: lap === 0 ? 0 : lap === 1 ? 0.32 : 0.6,
      phase: rng() * Math.PI * 2,
    })),
    foes: state.scores.map((_, seat) => foes.includes(seat)),
    calls: [],
    hit: null,
    gains: state.scores.map(() => 0),
  };
}

export function createClaypotState(
  playerCount: number,
  laps: number,
  startSeat: number,
  rng: Rng,
): ClaypotState {
  const scores = Array.from({ length: playerCount }, () => 0);
  const pose = { x: 0, z: START_Z, heading: 0 };
  return startTurn(
    {
      tick: 0,
      stage: "ready",
      since: 0,
      order: scores.map((_, index) => (startSeat + index) % playerCount),
      laps,
      turn: 0,
      pose,
      origin: pose,
      steer: { turn: 0, walk: 0, until: null },
      bumpedAt: null,
      pots: [],
      foes: [],
      calls: [],
      botAt: scores,
      hit: null,
      scores,
      gains: scores,
      nextId: 1,
      places: null,
    },
    rng,
  );
}

export function applyClaypotMove(
  state: ClaypotState,
  seat: number,
  move: ClaypotMove,
  rng: Rng,
): ClaypotState {
  if (state.stage === "over") throw new IllegalMoveError("invalidMove");
  // Lệnh tới trễ sau khi hết chặng, hoặc không đúng vai: bỏ qua cho êm.
  if (state.stage !== "walk") return state;
  const { tick } = state;
  if (move.type === "call") {
    if (seat === strikerOf(state)) return state;
    const last = state.calls.findLast((call) => call.seat === seat);
    if (last && tick - last.tick < CALL_GAP) return state;
    return {
      ...state,
      calls: [...state.calls, { id: state.nextId, seat, word: move.word, tick }],
      nextId: state.nextId + 1,
      botAt: state.botAt.with(seat, tick + 15 + Math.floor(rng() * 16)),
    };
  }
  if (seat !== strikerOf(state)) return state;
  if (move.type === "swing") return beginSwing(state);
  const { turn, walk, ticks } = move;
  return {
    ...state,
    steer: { turn, walk, until: ticks === undefined ? null : tick + ticks },
    // Xoay xong thì đứng nghe đã rồi mới quyết tiếp.
    botAt: state.botAt.with(seat, tick + (ticks ?? 4) + (turn === 0 ? 0 : 7)),
  };
}

const beginSwing = (state: ClaypotState): ClaypotState => ({
  ...state,
  stage: "swing",
  since: state.tick,
  steer: { turn: 0, walk: 0, until: null },
});

export function tickClaypot(before: ClaypotState, rng: Rng): ClaypotState {
  if (before.stage === "over") return before;
  const state = { ...before, tick: before.tick + 1 };
  const age = state.tick - state.since;
  switch (state.stage) {
    case "ready":
      if (age < READY_TICKS) return state;
      return { ...state, stage: "spin", since: state.tick };
    case "spin": {
      if (age < SPIN_TICKS) return state;
      // Không bao giờ dừng đúng hướng giàn niêu.
      const heading = (rng() < 0.5 ? -1 : 1) * (0.8 + rng() * (Math.PI - 0.8));
      const pose = { ...state.pose, heading };
      return {
        ...state,
        stage: "walk",
        since: state.tick,
        pose,
        origin: pose,
        botAt: state.scores.map((_, seat) =>
          seat === strikerOf(state) ? state.tick + 18 : state.tick + 6 + Math.floor(rng() * 18),
        ),
      };
    }
    case "walk":
      return walk(state);
    case "swing":
      return age < SWING_TICKS ? state : land(state);
    case "result":
      return age < RESULT_TICKS ? state : nextTurn(state, rng);
    case "over":
      return state;
  }
}

function walk(state: ClaypotState): ClaypotState {
  if (state.tick - state.since >= WALK_TICKS) return beginSwing(state);
  const { steer } = state;
  if (steer.until !== null && state.tick > steer.until)
    return { ...state, steer: { turn: 0, walk: 0, until: null } };
  if (steer.turn === 0 && steer.walk === 0) return state;
  const pose = stepPose(state.pose, steer);
  const isBumping = steer.walk !== 0 && isBlocked(state.pose, steer);
  return { ...state, pose, bumpedAt: isBumping ? state.tick : state.bumpedAt };
}

function land(state: ClaypotState): ClaypotState {
  const index = potUnderStick(state.pose, state.pots, state.tick);
  const kind = index === null ? null : state.pots[index]!.kind;
  const striker = strikerOf(state);
  const gains = state.scores.map((_, seat) => {
    if (seat === striker) return kind === null ? 0 : POT_POINTS[kind];
    // Im re cả lượt thì không được chia công.
    if (!state.calls.some((call) => call.seat === seat)) return 0;
    return state.foes[seat] !== isGood(kind) ? CALLER_POINTS : 0;
  });
  return {
    ...state,
    stage: "result",
    since: state.tick,
    hit: { pot: index, kind },
    gains,
    scores: state.scores.map((score, seat) => score + gains[seat]!),
  };
}

function nextTurn(state: ClaypotState, rng: Rng): ClaypotState {
  if (state.turn + 1 < turnCount(state)) return startTurn({ ...state, turn: state.turn + 1 }, rng);
  const { scores } = state;
  const places = scores.map((score) => 1 + scores.filter((other) => other > score).length);
  return { ...state, stage: "over", since: state.tick, places };
}

/** Ghế máy cần làm việc ở nhịp này. */
export const busySeats = ({ stage, tick, botAt }: ClaypotState): number[] =>
  stage === "walk" ? botAt.flatMap((at, seat) => (tick >= at ? [seat] : [])) : [];

/**
 * Người bịt mắt không được biết mình đang ở đâu: toạ độ gửi cho họ tính từ chỗ vừa xoay xong, và
 * không kèm vị trí niêu.
 */
export function viewClaypot(state: ClaypotState, seat: number | null): ClaypotView {
  const { stage, tick, foes, calls, pose, origin, pots } = state;
  const striker = strikerOf(state);
  const isStriker = seat === striker;
  const isBlind = isStriker && (stage === "spin" || stage === "walk" || stage === "swing");
  const isShown = stage === "result" || stage === "over";
  const foeCount = foes.filter(Boolean).length;
  return {
    tick,
    stage,
    since: state.since,
    order: state.order,
    laps: state.laps,
    turn: state.turn,
    bumpedAt: state.bumpedAt,
    hit: state.hit,
    scores: state.scores,
    gains: state.gains,
    places: state.places,
    striker,
    isBlind,
    pose: isBlind ? toBlind(pose, origin) : pose,
    isWalking: state.steer.walk !== 0,
    pots: isBlind ? [] : pots.map((pot) => (isStriker && !isShown ? { ...pot, kind: null } : pot)),
    roles: foes.map((isFoe, index) =>
      index !== striker && (isShown || index === seat) ? (isFoe ? "foe" : "friend") : null,
    ),
    foeCount: foes.length > 3 ? foeCount : null,
    calls: calls.filter((call) => tick - call.tick < CALL_TICKS),
    hasCalled: foes.map((_, index) => calls.some((call) => call.seat === index)),
  };
}
