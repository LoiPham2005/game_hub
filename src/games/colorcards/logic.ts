import { randomInt, shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import {
  COLOR_COUNT,
  DECK,
  DRAW_TWO,
  REVERSE,
  SKIP,
  WILD_FOUR,
  colorOf,
  faceOf,
  handPoints,
  isNumber,
  isWild,
  sortHand,
} from "./cards";

export const HAND_SIZE = 7;
/** Quên hô thì phải bốc chừng này lá. */
export const SHOUT_PENALTY = 2;
/** Chồng bài chỉ được xào lại chừng này lần, nên ván nào cũng có hồi kết. */
export const RESHUFFLES = 2;

export type ColorMode = "classic" | "chaos";
export type ColorPlay = {
  card: number;
  /** Chất muốn đổi sang, bắt buộc với lá đổi màu. */
  color?: number;
  /** Chế độ hỗn loạn: người bị đổi bài khi ra lá 7. */
  target?: number;
  /** Đã hô "một lá". */
  shout?: boolean;
};

type EventBody =
  | { type: "deal" }
  | { type: "play"; seat: number; card: number }
  | { type: "color"; seat: number; color: number }
  | { type: "shout"; seat: number }
  | { type: "caught"; seat: number; by: number; count: number }
  /** `forced`: lãnh đủ số lá bị cộng dồn. */
  | { type: "draw"; seat: number; count: number; forced: boolean }
  | { type: "stack"; seat: number; total: number }
  | { type: "skip"; seat: number }
  | { type: "reverse"; seat: number }
  | { type: "swap"; seat: number; target: number }
  | { type: "rotate"; seat: number }
  | { type: "reshuffle" }
  | { type: "win"; seat: number }
  | { type: "exhausted" };
/** Kèm số bài sau khi việc đó xảy ra, để trình duyệt chiếu lại mà không phải tính. */
export type ColorEvent = EventBody & { counts: number[]; pileCount: number };

export type ColorState = {
  mode: ColorMode;
  hands: number[][];
  /** Chồng bài úp; bốc từ cuối mảng. */
  pile: number[];
  /** Bài đã đánh; lá trên cùng ở cuối mảng. */
  discard: number[];
  color: number;
  turn: number;
  direction: 1 | -1;
  /** Số lá đang bị cộng dồn, chờ người tới lượt lãnh hoặc đỡ. */
  pending: number;
  /** Lá vừa bốc và còn đánh được; lúc này chỉ được đánh nó hoặc giữ lại. */
  drawn: number | null;
  reshuffles: number;
  finished: boolean;
  seq: number;
  /** Mọi việc của nước vừa rồi, theo thứ tự. */
  events: ColorEvent[];
};

/** Phần của ván đủ để biết một lá có đánh được không. */
export type Table = Pick<ColorState, "color" | "pending" | "drawn" | "mode"> & { top: number };

export const tableOf = (state: ColorState): Table => ({
  color: state.color,
  pending: state.pending,
  drawn: state.drawn,
  mode: state.mode,
  top: state.discard.at(-1)!,
});

export function canPlay({ color, pending, drawn, top }: Table, card: number): boolean {
  if (drawn !== null && card !== drawn) return false;
  const face = faceOf(card);
  if (pending > 0) return face === WILD_FOUR || (face === DRAW_TWO && faceOf(top) === DRAW_TWO);
  return isWild(card) || colorOf(card) === color || face === faceOf(top);
}

export const swapsHand = (mode: ColorMode, card: number): boolean =>
  mode === "chaos" && faceOf(card) === 7;
const rotatesHands = (mode: ColorMode, card: number) => mode === "chaos" && faceOf(card) === 0;

/** Đánh lá này xong thì còn đúng một lá trên tay, tức là phải hô. */
export const needsShout = (mode: ColorMode, handCount: number, card: number): boolean =>
  handCount === 2 && !swapsHand(mode, card) && !rotatesHands(mode, card);

export const seatAfter = (
  { direction }: Pick<ColorState, "direction">,
  count: number,
  seat: number,
  steps = 1,
): number => (((seat + direction * steps) % count) + count) % count;

export function createColorState(
  playerCount: number,
  mode: ColorMode,
  startSeat: number,
  rng: Rng,
): ColorState {
  const deck = shuffle(DECK, rng);
  const hands = Array.from({ length: playerCount }, () => sortHand(deck.splice(-HAND_SIZE)));
  // Lật tới lá số đầu tiên, để không ai mất lượt vì lá mở bài.
  const opening = deck.findLastIndex(isNumber);
  const [first] = deck.splice(opening, 1);
  const state: ColorState = {
    mode,
    hands,
    pile: deck,
    discard: [first!],
    color: colorOf(first!)!,
    turn: startSeat,
    direction: 1,
    pending: 0,
    drawn: null,
    reshuffles: RESHUFFLES,
    finished: false,
    seq: 0,
    events: [],
  };
  note(state, { type: "deal" });
  return state;
}

function note(state: ColorState, event: EventBody): void {
  state.events.push({
    ...event,
    counts: state.hands.map((hand) => hand.length),
    pileCount: state.pile.length,
  });
}

/** Bản nháp để sửa thoải mái: mọi mảng sẽ bị đổi đều là bản chép. */
const draft = (state: ColorState): ColorState => ({
  ...state,
  hands: [...state.hands],
  pile: [...state.pile],
  discard: [...state.discard],
  drawn: null,
  seq: state.seq + 1,
  events: [],
});

/** Bốc tối đa `count` lá. Hết bài mà không xào lại được nữa thì ván dừng. */
function take(state: ColorState, seat: number, count: number, rng: Rng): number[] {
  const taken: number[] = [];
  while (taken.length < count) {
    if (state.pile.length === 0) {
      if (state.reshuffles === 0 || state.discard.length < 2) {
        state.finished = true;
        break;
      }
      state.reshuffles--;
      state.pile = shuffle(state.discard.slice(0, -1), rng);
      state.discard = state.discard.slice(-1);
      note(state, { type: "reshuffle" });
    }
    taken.push(state.pile.pop()!);
  }
  state.hands[seat] = sortHand([...state.hands[seat]!, ...taken]);
  return taken;
}

const passTurn = (state: ColorState, steps = 1) => {
  state.turn = seatAfter(state, state.hands.length, state.turn, steps);
};

/** Bốc bài: lãnh hết số bị cộng dồn, hoặc bốc một lá để tìm lá đánh được. */
export function drawCards(state: ColorState, rng: Rng): ColorState {
  if (state.drawn !== null) throw new IllegalMoveError("invalidMove");
  const next = draft(state);
  const seat = state.turn;
  const forced = state.pending > 0;
  next.pending = 0;
  const taken = take(next, seat, forced ? state.pending : 1, rng);
  if (taken.length > 0) note(next, { type: "draw", seat, count: taken.length, forced });
  if (next.finished) {
    note(next, { type: "exhausted" });
    return next;
  }
  if (!forced && canPlay(tableOf(next), taken[0]!)) next.drawn = taken[0]!;
  else passTurn(next);
  return next;
}

/** Bốc được lá đánh được mà vẫn giữ lại. */
export function keepCard(state: ColorState): ColorState {
  if (state.drawn === null) throw new IllegalMoveError("invalidMove");
  const next = draft(state);
  passTurn(next);
  return next;
}

export function playCard(state: ColorState, play: ColorPlay, rng: Rng): ColorState {
  const { card, color, target, shout } = play;
  const seat = state.turn;
  const count = state.hands.length;
  const hand = state.hands[seat]!;
  if (!hand.includes(card)) throw new IllegalMoveError("invalidMove");
  if (!canPlay(tableOf(state), card)) throw new IllegalMoveError("cannotBeat");
  const isLast = hand.length === 1;
  if (isWild(card) && !isLast && color === undefined) throw new IllegalMoveError("invalidMove");
  const swaps = swapsHand(state.mode, card) && !isLast;
  if (swaps && (target === undefined || target === seat || target >= count)) {
    throw new IllegalMoveError("invalidMove");
  }

  const next = draft(state);
  next.hands[seat] = hand.filter((other) => other !== card);
  next.discard.push(card);
  next.color = colorOf(card) ?? color ?? state.color;
  note(next, { type: "play", seat, card });
  if (isLast) {
    next.finished = true;
    next.pending = 0;
    note(next, { type: "win", seat });
    return next;
  }
  if (isWild(card)) note(next, { type: "color", seat, color: next.color });

  if (needsShout(state.mode, hand.length, card)) {
    if (shout) note(next, { type: "shout", seat });
    else {
      const by = (seat + 1 + randomInt(rng, count - 1)) % count;
      const taken = take(next, seat, SHOUT_PENALTY, rng);
      if (taken.length > 0) note(next, { type: "caught", seat, by, count: taken.length });
      if (next.finished) {
        note(next, { type: "exhausted" });
        return next;
      }
    }
  }

  if (swaps) {
    [next.hands[seat], next.hands[target!]] = [next.hands[target!]!, next.hands[seat]];
    note(next, { type: "swap", seat, target: target! });
  } else if (rotatesHands(state.mode, card)) {
    const before = next.hands;
    next.hands = before.map((_, to) => before[seatAfter(next, count, to, -1)]!);
    note(next, { type: "rotate", seat });
  }

  switch (faceOf(card)) {
    case SKIP:
      note(next, { type: "skip", seat: seatAfter(next, count, seat) });
      passTurn(next, 2);
      break;
    case REVERSE:
      next.direction = next.direction === 1 ? -1 : 1;
      note(next, { type: "reverse", seat });
      // Chỉ có hai người thì đảo chiều là được đi thêm.
      passTurn(next, count === 2 ? 2 : 1);
      break;
    case DRAW_TWO:
    case WILD_FOUR:
      next.pending += faceOf(card) === DRAW_TWO ? 2 : 4;
      note(next, { type: "stack", seat, total: next.pending });
      passTurn(next);
      break;
    default:
      passTurn(next);
  }
  return next;
}

/** Hết bài là nhất; còn lại ai ôm ít điểm hơn thì xếp trên. */
export function placesOf(hands: readonly (readonly number[])[]): number[] {
  const scores = hands.map((hand) => (hand.length === 0 ? -1 : handPoints(hand)));
  return scores.map((score) => 1 + scores.filter((other) => other < score).length);
}

/** Chất có nhiều lá nhất trên tay. */
export function favoriteColor(hand: readonly number[]): number {
  const totals = Array<number>(COLOR_COUNT).fill(0);
  for (const card of hand) {
    const color = colorOf(card);
    if (color !== null) totals[color]!++;
  }
  return totals.indexOf(Math.max(...totals));
}
