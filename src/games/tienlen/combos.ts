import { RANK_TWO, classify, isBomb, playError, rankOf } from "./logic";

export function groupByRank(hand: readonly number[]): number[][] {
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

/** Các bộ đánh được lúc này, bộ nên thử trước đứng đầu: xả lá nhỏ, giữ hàng chặt tới cuối. */
export function playableCombos(
  hand: readonly number[],
  top: readonly number[] | null,
  mustInclude: number | null,
): number[][] {
  const cost = (cards: number[]) => {
    const { high } = classify(cards)!;
    // Đi trước thì bộ dài xả được nhiều lá; chặn thì vừa đủ lớn là được.
    return (isBomb(cards) ? 1_000 : 0) + high - (top ? 0 : cards.length * 8);
  };
  return listCombos(hand)
    .filter((cards) => playError(cards, top, mustInclude) === null)
    .sort((a, b) => cost(a) - cost(b));
}

/** Xếp bài theo bộ cho dễ nhìn: tứ quý, sảnh dài, ba lá, đôi, lá lẻ, cuối cùng là 2. */
export function arrangeHand(hand: readonly number[]): number[][] {
  let left = [...hand];
  const out: number[][] = [];
  const take = (cards: number[]) => {
    out.push(cards);
    left = left.filter((card) => !cards.includes(card));
  };
  const twos = left.filter((card) => rankOf(card) === RANK_TWO);
  left = left.filter((card) => rankOf(card) !== RANK_TWO);
  for (const group of groupByRank(left)) if (group.length === 4) take(group);
  for (;;) {
    const runs = listCombos(left).filter((cards) => classify(cards)!.kind === "straight");
    const longest = runs.reduce<number[]>(
      (best, run) => (run.length > best.length ? run : best),
      [],
    );
    if (longest.length === 0) break;
    take(longest);
  }
  for (const size of [3, 2, 1]) {
    for (const group of groupByRank(left)) if (group.length === size) take(group);
  }
  return twos.length > 0 ? [...out, twos] : out;
}
