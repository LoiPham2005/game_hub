import { shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";

/**
 * Tiến lên miền Nam. Lá bài là số 0..51: `rank = card >> 2` (0 là lá 3, 11 là Át, 12 là
 * lá 2), `suit = card & 3` (bích < chuồn < rô < cơ). So lá chỉ là so số.
 */
export const RANK_TWO = 12;
export const HAND_SIZE = 13;
export const rankOf = (card: number) => card >> 2;
export const suitOf = (card: number) => card & 3;

export type ComboKind = "single" | "pair" | "triple" | "quad" | "straight" | "pairRun";
export type Combo = {
  kind: ComboKind;
  /** Số bậc: độ dài sảnh, số đôi thông; các loại khác là 1. */
  length: number;
  high: number;
};

export type TienLenPlay = { seat: number; cards: number[] };
export type TienLenState = {
  hands: number[][];
  turn: number;
  /** Các bộ đã đánh trong vòng này, cũ trước mới sau. */
  round: TienLenPlay[];
  passed: boolean[];
  /** Ghế đã hết bài, theo thứ tự về. */
  finished: number[];
  /** Lá nhỏ nhất của ván: nước đầu tiên bắt buộc phải có. */
  mustInclude: number | null;
  lastPass: number | null;
  /** Mọi lá đã đánh ra từ đầu ván — máy dùng để đoán bài còn lại. */
  played: number[];
};

const byValue = (a: number, b: number) => a - b;

export function classify(input: readonly number[]): Combo | null {
  const cards = [...input].sort(byValue);
  const size = cards.length;
  if (size === 0) return null;
  const high = cards[size - 1]!;
  const ranks = cards.map(rankOf);

  if (ranks.every((rank) => rank === ranks[0])) {
    const kind = (["single", "pair", "triple", "quad"] as const)[size - 1];
    return kind ? { kind, length: 1, high } : null;
  }
  if (rankOf(high) === RANK_TWO) return null;

  if (size >= 3 && ranks.every((rank, i) => rank === ranks[0]! + i)) {
    return { kind: "straight", length: size, high };
  }
  if (size >= 6 && size % 2 === 0 && ranks.every((rank, i) => rank === ranks[0]! + (i >> 1))) {
    return { kind: "pairRun", length: size / 2, high };
  }
  return null;
}

/** `next` có chặn được `previous` không, tính cả hàng chặt. */
export function beats(next: Combo, previous: Combo): boolean {
  if (next.kind === previous.kind && next.length === previous.length) {
    return next.high > previous.high;
  }
  const isQuad = next.kind === "quad";
  const pairRun = next.kind === "pairRun" ? next.length : 0;

  if (rankOf(previous.high) === RANK_TWO) {
    if (previous.kind === "single") return isQuad || pairRun >= 3;
    if (previous.kind === "pair") return isQuad || pairRun >= 4;
    if (previous.kind === "triple") return pairRun >= 5;
    return false;
  }
  if (previous.kind === "pairRun") {
    return pairRun > previous.length || (isQuad && previous.length === 3);
  }
  return previous.kind === "quad" && pairRun >= 4;
}

/** Tứ quý, đôi thông: bộ chặt được 2 và chặt lẫn nhau. */
export function isBomb(cards: readonly number[]): boolean {
  const kind = classify(cards)?.kind;
  return kind === "quad" || kind === "pairRun";
}

/** Hàng chặt đè lên lá 2 hoặc lên hàng chặt khác, chứ không phải chặn thường. */
export const isChop = (next: readonly number[], previous: readonly number[]) =>
  isBomb(next) && (isBomb(previous) || rankOf(previous[0]!) === RANK_TWO);

export function createTienLenState(playerCount: number, rng: Rng): TienLenState {
  const deck = shuffle(
    Array.from({ length: 52 }, (_, i) => i),
    rng,
  );
  const hands = Array.from({ length: playerCount }, (_, seat) =>
    deck.slice(seat * HAND_SIZE, (seat + 1) * HAND_SIZE).sort(byValue),
  );
  const lowest = Math.min(...hands.map((hand) => hand[0]!));
  return {
    hands,
    turn: hands.findIndex((hand) => hand[0] === lowest),
    round: [],
    passed: hands.map(() => false),
    finished: [],
    mustInclude: lowest,
    lastPass: null,
    played: [],
  };
}

export const topPlay = (state: Pick<TienLenState, "round">): TienLenPlay | null =>
  state.round.at(-1) ?? null;

export function isOver(state: TienLenState): boolean {
  return state.finished.length >= state.hands.length;
}

/** Chuyển lượt; hết người chặn thì mở vòng mới. */
function advance(state: TienLenState): TienLenState {
  const count = state.hands.length;
  const active = (seat: number) => state.hands[seat]!.length > 0;
  const owner = topPlay(state)!.seat;

  for (let i = 1; i < count; i++) {
    const seat = (state.turn + i) % count;
    if (active(seat) && !state.passed[seat] && seat !== owner) return { ...state, turn: seat };
  }
  // Người thắng vòng đã hết bài thì người kế tiếp được đánh ("hưởng sái").
  let leader = owner;
  while (!active(leader)) leader = (leader + 1) % count;
  return { ...state, turn: leader, round: [], passed: state.passed.map(() => false) };
}

export function pass(state: TienLenState): TienLenState {
  if (state.round.length === 0) throw new IllegalMoveError("invalidMove");
  const passed = [...state.passed];
  passed[state.turn] = true;
  return advance({ ...state, passed, lastPass: state.turn });
}

/** Kiểm một bộ có đánh được không; trả mã lỗi hoặc `null`. Dùng chung cho server và nút Đánh. */
export function playError(
  cards: readonly number[],
  top: readonly number[] | null,
  mustInclude: number | null,
): "invalidCombo" | "mustIncludeLowest" | "cannotBeat" | null {
  const combo = classify(cards);
  if (!combo) return "invalidCombo";
  if (mustInclude !== null && !cards.includes(mustInclude)) return "mustIncludeLowest";
  if (top && !beats(combo, classify(top)!)) return "cannotBeat";
  return null;
}

export function play(state: TienLenState, input: readonly number[]): TienLenState {
  const seat = state.turn;
  const hand = state.hands[seat]!;
  const cards = [...input].sort(byValue);
  if (new Set(cards).size !== cards.length || !cards.every((card) => hand.includes(card))) {
    throw new IllegalMoveError("invalidMove");
  }
  const error = playError(cards, topPlay(state)?.cards ?? null, state.mustInclude);
  if (error) throw new IllegalMoveError(error);

  const hands = state.hands.map((cardsInHand, i) =>
    i === seat ? cardsInHand.filter((card) => !cards.includes(card)) : cardsInHand,
  );
  const finished = hands[seat]!.length === 0 ? [...state.finished, seat] : state.finished;
  const next: TienLenState = {
    ...state,
    hands,
    finished,
    round: [...state.round, { seat, cards }],
    mustInclude: null,
    lastPass: null,
    played: [...state.played, ...cards],
  };

  // Chỉ còn một người cầm bài: người đó về bét, ván xong.
  if (finished.length === hands.length - 1) {
    const last = hands.findIndex((cardsInHand) => cardsInHand.length > 0);
    return { ...next, finished: [...finished, last] };
  }
  return advance(next);
}
