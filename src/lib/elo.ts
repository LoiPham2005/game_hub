const K_FACTOR = 32;

/**
 * Elo cho 2 người trở lên: coi mỗi cặp là một trận, chia K cho số đối thủ để ván 4 người
 * không cộng trừ gấp ba ván 2 người.
 */
export function eloDeltas(ratings: readonly number[], places: readonly number[]): number[] {
  return ratings.map((rating, i) => {
    const sum = ratings.reduce((total, other, j) => {
      if (i === j) return total;
      const expected = 1 / (1 + 10 ** ((other - rating) / 400));
      const actual = places[i]! < places[j]! ? 1 : places[i] === places[j] ? 0.5 : 0;
      return total + actual - expected;
    }, 0);
    return Math.round((K_FACTOR / (ratings.length - 1)) * sum);
  });
}
