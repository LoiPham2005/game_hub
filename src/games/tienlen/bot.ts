import { randomInt, shuffle } from "../rng";
import type { BotLevel, Rng } from "../types";
import {
  RANK_TWO,
  beats,
  classify,
  isOver,
  pass,
  play,
  rankOf,
  topPlay,
  type TienLenState,
} from "./logic";

type Candidate = number[] | null;

function groupByRank(hand: readonly number[]): number[][] {
  const groups: number[][] = Array.from({ length: 13 }, () => []);
  for (const card of hand) groups[rankOf(card)]!.push(card);
  return groups;
}

/**
 * Mọi bộ đáng cân nhắc. Trong sảnh / đôi thông chỉ lá CUỐI quyết định mạnh yếu, nên các bậc
 * dưới luôn dùng chất nhỏ nhất, chỉ bậc cuối mới thử nhiều chất.
 */
export function listCombos(hand: readonly number[]): number[][] {
  const groups = groupByRank(hand);
  const out: number[][] = [];

  for (const group of groups) {
    for (const card of group) out.push([card]);
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) out.push([group[i]!, group[j]!]);
    if (group.length === 3) out.push([...group]);
    if (group.length === 4) {
      out.push(group.slice(0, 3), [group[0]!, group[1]!, group[3]!], group.slice(1), [...group]);
    }
  }

  for (let start = 0; start < RANK_TWO; start++) {
    for (let end = start; end < RANK_TWO && groups[end]!.length > 0; end++) {
      if (end - start < 2) continue;
      const lower = groups.slice(start, end).map((group) => group[0]!);
      for (const top of groups[end]!) out.push([...lower, top]);
    }
    for (let end = start; end < RANK_TWO && groups[end]!.length > 1; end++) {
      if (end - start < 2) continue;
      const lower = groups.slice(start, end).flatMap((group) => group.slice(0, 2));
      const top = groups[end]!;
      out.push([...lower, top[0]!, top[1]!]);
      if (top.length > 2) out.push([...lower, top[0]!, top.at(-1)!]);
    }
  }
  return out;
}

/** Ước lượng số lượt cần để đánh hết bài, lá lẻ càng nhỏ càng nặng. */
function burden(hand: readonly number[]): number {
  const counts = groupByRank(hand).map((group) => group.length);

  const loose = (left: number[]) => {
    let total = 0;
    left.forEach((count, rank) => {
      if (count === 0) return;
      if (rank === RANK_TWO) total += 0.35 * count;
      else if (count === 4) total += 0.4;
      else total += 1.15 - rank * 0.04 - (count - 1) * 0.1;
    });
    return total;
  };
  const straightsFirst = (minCountToKeep: number) => {
    const left = [...counts];
    let total = 0;
    for (;;) {
      let best: [number, number] | null = null;
      for (let start = 0; start < RANK_TWO; start++) {
        let end = start;
        while (end < RANK_TWO && left[end]! > 0 && left[end]! < minCountToKeep) end++;
        if (end - start >= 3 && (!best || end - start > best[1] - best[0])) best = [start, end];
      }
      if (!best) return total + loose(left);
      for (let rank = best[0]; rank < best[1]; rank++) left[rank]!--;
      total += 0.9;
    }
  };
  return Math.min(loose(counts), straightsFirst(5), straightsFirst(3), straightsFirst(2));
}

const isBomb = (cards: readonly number[]) => {
  const kind = classify(cards)?.kind;
  return kind === "quad" || kind === "pairRun";
};

function without(hand: readonly number[], cards: readonly number[]): number[] {
  return hand.filter((card) => !cards.includes(card));
}

export function legalCandidates(state: TienLenState): Candidate[] {
  const hand = state.hands[state.turn]!;
  const top = topPlay(state);
  const topCombo = top && classify(top.cards);
  const plays = listCombos(hand).filter(
    (cards) =>
      (state.mustInclude === null || cards.includes(state.mustInclude)) &&
      (!topCombo || beats(classify(cards)!, topCombo)),
  );
  return top ? [...plays, null] : plays;
}

/** Điểm của từng lựa chọn, CÀNG THẤP CÀNG TỐT. Chỉ nhìn bài mình và số lá của người khác. */
function scoreCandidates(state: TienLenState): { move: Candidate; score: number }[] {
  const seat = state.turn;
  const hand = state.hands[seat]!;
  const leading = state.round.length === 0;
  const now = burden(hand);
  const fewest = Math.min(
    ...state.hands.filter((other, i) => i !== seat && other.length > 0).map((h) => h.length),
  );
  const danger = fewest <= 3;

  return legalCandidates(state).map((move) => {
    if (!move) return { move, score: now + (danger ? 0.7 : 0.12) };
    const rest = without(hand, move);
    if (rest.length === 0) return { move, score: -100 };

    const combo = classify(move)!;
    let score = burden(rest);
    const twos = move.filter((card) => rankOf(card) === RANK_TWO).length;
    if (twos) score += danger || hand.length <= 5 ? 0.15 * twos : 0.75 * twos;
    if (isBomb(move)) score += leading ? 0.8 : danger ? 0 : 0.2;
    // Đi trước thì xả lá nhỏ; đối thủ sắp hết bài thì tránh thả rác vừa tầm họ.
    if (leading) {
      score += rankOf(combo.high) * 0.012;
      if (danger && move.length <= fewest) score += (12 - rankOf(combo.high)) * 0.08;
    } else {
      score += rankOf(combo.high) * 0.006;
    }
    return { move, score };
  });
}

function heuristicMove(state: TienLenState): Candidate {
  let best: { move: Candidate; score: number } | null = null;
  for (const option of scoreCandidates(state))
    if (!best || option.score < best.score) best = option;
  return best!.move;
}

const applyCandidate = (state: TienLenState, move: Candidate) =>
  move ? play(state, move) : pass(state);

/** Chia lại ngẫu nhiên phần bài máy KHÔNG nhìn thấy, giữ đúng số lá mỗi người. */
function redealHidden(state: TienLenState, seat: number, unseen: number[], rng: Rng) {
  const deck = shuffle(unseen, rng);
  let at = 0;
  const hands = state.hands.map((hand, i) => {
    if (i === seat) return hand;
    const dealt = deck.slice(at, at + hand.length).sort((a, b) => a - b);
    at += hand.length;
    return dealt;
  });
  return { ...state, hands };
}

/** Chơi thử nhiều ván với bài ẩn giả định, chọn nước cho hạng trung bình tốt nhất. */
function simulate(state: TienLenState, seat: number, rng: Rng, budgetMs: number): Candidate {
  const options = scoreCandidates(state)
    .sort((a, b) => a.score - b.score)
    .slice(0, 7);
  if (options.length === 1) return options[0]!.move;

  const visible = new Set([...state.hands[seat]!, ...state.played]);
  const unseen = Array.from({ length: 52 }, (_, i) => i).filter((card) => !visible.has(card));

  const totals = options.map(() => 0);
  const deadline = performance.now() + budgetMs;
  let rounds = 0;
  while (performance.now() < deadline && rounds < 400) {
    const world = redealHidden(state, seat, unseen, rng);
    options.forEach((option, i) => {
      let current = applyCandidate(world, option.move);
      while (!isOver(current) && !current.finished.includes(seat)) {
        current = applyCandidate(current, heuristicMove(current));
      }
      const place = current.finished.indexOf(seat);
      totals[i]! += place === 0 ? 0 : place + 0.5;
    });
    rounds++;
  }
  let best = 0;
  // Cộng nhẹ điểm kinh nghiệm để phân định khi mô phỏng ngang nhau.
  const value = (i: number) => totals[i]! / rounds + options[i]!.score * 0.05;
  options.forEach((_, i) => {
    if (value(i) < value(best)) best = i;
  });
  return options[best]!.move;
}

export function chooseTienLenMove(
  state: TienLenState,
  seat: number,
  level: BotLevel,
  rng: Rng,
  budgetMs = 400,
): Candidate {
  if (level === "hard") return simulate(state, seat, rng, budgetMs);
  if (level === "easy" && rng() < 0.45) {
    const options = legalCandidates(state).filter((move) => move && !isBomb(move));
    if (options.length > 0) return options[randomInt(rng, Math.min(options.length, 6))]!;
  }
  return heuristicMove(state);
}
