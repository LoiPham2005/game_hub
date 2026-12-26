/** Bốn chất: lửa, nắng, lá, sóng. */
export const COLOR_COUNT = 4;
/** Mặt lá: 0–9 là số, sau đó là các lá phép. */
export const SKIP = 10;
export const REVERSE = 11;
export const DRAW_TWO = 12;
export const WILD = 13;
export const WILD_FOUR = 14;

const PER_COLOR = 25;
const FIRST_WILD = COLOR_COUNT * PER_COLOR;
export const DECK_SIZE = FIRST_WILD + 8;
export const DECK: readonly number[] = Array.from({ length: DECK_SIZE }, (_, card) => card);

/** Mỗi chất có một lá 0, còn lại mỗi mặt hai lá. */
export const faceOf = (card: number): number => {
  if (card >= FIRST_WILD) return card < FIRST_WILD + 4 ? WILD : WILD_FOUR;
  return Math.ceil((card % PER_COLOR) / 2);
};
export const colorOf = (card: number): number | null =>
  card >= FIRST_WILD ? null : Math.floor(card / PER_COLOR);
export const isWild = (card: number): boolean => card >= FIRST_WILD;
export const isNumber = (card: number): boolean => faceOf(card) < SKIP;

/** Lá đầu tiên có đúng chất và mặt đó. */
export const cardWith = (color: number, face: number): number =>
  color * PER_COLOR + (face === 0 ? 0 : face * 2 - 1);

export function pointsOf(card: number): number {
  const face = faceOf(card);
  if (face >= WILD) return 50;
  return face >= SKIP ? 20 : face;
}

export const handPoints = (hand: readonly number[]): number =>
  hand.reduce((sum, card) => sum + pointsOf(card), 0);

/** Xếp theo chất rồi theo mặt; lá đổi màu đứng cuối. */
export const sortHand = (hand: readonly number[]): number[] => [...hand].sort((a, b) => a - b);
