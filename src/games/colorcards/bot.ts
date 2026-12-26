import { randomInt, shuffle } from "../rng";
import type { BotLevel, Rng } from "../types";
import {
  COLOR_COUNT,
  DECK,
  DRAW_TWO,
  REVERSE,
  SKIP,
  WILD,
  WILD_FOUR,
  colorOf,
  faceOf,
  isWild,
  pointsOf,
  sortHand,
} from "./cards";
import type { ColorMove } from "./game";
import {
  canPlay,
  drawCards,
  favoriteColor,
  keepCard,
  placesOf,
  playCard,
  seatAfter,
  swapsHand,
  tableOf,
  type ColorState,
} from "./logic";

type Play = Extract<ColorMove, { type: "play" }>;

/** Máy cũng có lúc quên hô. */
const FORGETS: Record<BotLevel, number> = { easy: 0.35, medium: 0.1, hard: 0 };
const ROLLOUTS = 300;

export function chooseColorMove(
  state: ColorState,
  seat: number,
  level: BotLevel,
  rng: Rng,
): ColorMove {
  const shout = rng() >= FORGETS[level];
  const move =
    level === "easy"
      ? chooseEasy(state, seat, rng)
      : level === "medium"
        ? chooseByRule(state, seat)
        : chooseBySimulation(state, seat, rng);
  return move.type === "play" ? { ...move, shout } : move;
}

const giveUp = (state: ColorState): ColorMove =>
  state.drawn === null ? { type: "draw" } : { type: "keep" };

const playable = (state: ColorState, seat: number): number[] => {
  const table = tableOf(state);
  return state.hands[seat]!.filter((card) => canPlay(table, card));
};

function chooseEasy(state: ColorState, seat: number, rng: Rng): ColorMove {
  const cards = playable(state, seat);
  // Thỉnh thoảng nhìn sót lá đánh được.
  if (cards.length === 0 || rng() < 0.12) return giveUp(state);
  const others = state.hands.length - 1;
  return {
    type: "play",
    card: cards[randomInt(rng, cards.length)]!,
    color: randomInt(rng, COLOR_COUNT),
    target: (seat + 1 + randomInt(rng, others)) % state.hands.length,
  };
}

/** Người đang ít bài nhất, trừ mình: đổi bài thì đổi với người này. */
function leanest(state: ColorState, seat: number): number {
  let best = -1;
  state.hands.forEach((hand, other) => {
    if (other !== seat && (best < 0 || hand.length < state.hands[best]!.length)) best = other;
  });
  return best;
}

function complete(state: ColorState, seat: number, card: number): Play {
  const rest = state.hands[seat]!.filter((other) => other !== card);
  return {
    type: "play",
    card,
    ...(isWild(card) && { color: favoriteColor(rest) }),
    ...(swapsHand(state.mode, card) && { target: leanest(state, seat) }),
  };
}

/** Chơi theo kinh nghiệm: giữ lá đổi màu, xả chất mình có nhiều, chặn người sắp hết bài. */
function chooseByRule(state: ColorState, seat: number): ColorMove {
  const cards = playable(state, seat);
  if (cards.length === 0) return giveUp(state);
  const hand = state.hands[seat]!;
  const count = state.hands.length;
  const isThreatened = state.hands[seatAfter(state, count, seat)]!.length <= 2;
  let best = cards[0]!;
  let bestScore = -Infinity;
  for (const card of cards) {
    const face = faceOf(card);
    const color = colorOf(card);
    let score = pointsOf(card) * 0.12;
    if (color !== null) score += hand.filter((other) => colorOf(other) === color).length;
    if (face === WILD) score -= hand.length > 2 ? 14 : 4;
    if (face === WILD_FOUR) score -= isThreatened || hand.length <= 3 ? 2 : 12;
    if (isThreatened && [SKIP, REVERSE, DRAW_TWO, WILD_FOUR].includes(face)) score += 9;
    if (state.mode === "chaos" && face === 7) {
      score += (hand.length - 1 - state.hands[leanest(state, seat)]!.length) * 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = card;
    }
  }
  return complete(state, seat, best);
}

/** Mọi cách đánh đáng thử; hai lá giống hệt nhau thì chỉ xét một. */
function candidates(state: ColorState, seat: number): ColorMove[] {
  const hand = state.hands[seat]!;
  const seen = new Set<number>();
  const moves: ColorMove[] = [];
  for (const card of playable(state, seat)) {
    const look = faceOf(card) * 8 + (colorOf(card) ?? 7);
    if (seen.has(look)) continue;
    seen.add(look);
    if (isWild(card)) {
      const colors = new Set(hand.map(colorOf));
      colors.delete(null);
      if (colors.size === 0) colors.add(0);
      for (const color of colors) moves.push({ type: "play", card, color: color! });
    } else moves.push(complete(state, seat, card));
  }
  moves.push(giveUp(state));
  return moves;
}

/**
 * Đoán bài người khác bằng cách chia lại những lá chưa thấy, cho máy đánh nốt ván nhiều lần rồi
 * chọn nước có kết quả trung bình tốt nhất. Chỉ dùng thứ ngồi ở ghế đó cũng biết.
 */
function chooseBySimulation(state: ColorState, seat: number, rng: Rng): ColorMove {
  const moves = candidates(state, seat);
  if (moves.length === 1) return moves[0]!;
  const totals = moves.map(() => 0);
  for (let round = 0; round < ROLLOUTS; round++) {
    // Cùng một cách chia cho mọi nước, để so sánh công bằng.
    const guess = redeal(state, seat, rng);
    moves.forEach((move, index) => {
      totals[index]! += finish(apply(guess, move, rng), seat, rng);
    });
  }
  return moves[totals.indexOf(Math.max(...totals))]!;
}

function redeal(state: ColorState, seat: number, rng: Rng): ColorState {
  const known = new Set([...state.hands[seat]!, ...state.discard]);
  const unseen = shuffle(
    DECK.filter((card) => !known.has(card)),
    rng,
  );
  const hands = state.hands.map((hand, other) =>
    other === seat ? hand : sortHand(unseen.splice(0, hand.length)),
  );
  return { ...state, hands, pile: unseen };
}

function apply(state: ColorState, move: ColorMove, rng: Rng): ColorState {
  if (move.type === "draw") return drawCards(state, rng);
  if (move.type === "keep") return keepCard(state);
  return playCard(state, { ...move, shout: true }, rng);
}

/** Đánh nốt ván theo kinh nghiệm. Nhất được 1 điểm, các hạng sau chỉ được chút ít. */
function finish(from: ColorState, seat: number, rng: Rng): number {
  let state = from;
  while (!state.finished) state = apply(state, chooseByRule(state, state.turn), rng);
  const place = placesOf(state.hands)[seat]!;
  const count = state.hands.length;
  return place === 1 ? 1 : (0.3 * (count - place)) / (count - 1);
}
