import { GATE, STABLE, TRACK_LENGTH } from "@/games/ludo/logic";

/**
 * Bàn cá ngựa trên lưới 15 × 15. Chỉ khai toạ độ cho MỘT góc rồi xoay 90° ra ba góc kia:
 * mỗi góc 14 ô vòng đua, 6 nấc đích và một chuồng 6 × 6.
 */
export type Point = readonly [row: number, col: number];

const QUARTER = TRACK_LENGTH / 4;

export function rotate([row, col]: Point, quarters: number): Point {
  let point: Point = [row, col];
  for (let i = 0; i < ((quarters % 4) + 4) % 4; i++) point = [point[1], 14 - point[0]];
  return point;
}

export function trackPoint(index: number): Point {
  const step = index % QUARTER;
  const base: Point = step <= 6 ? [step, 8] : step <= 12 ? [6, step + 2] : [7, 14];
  return rotate(base, Math.floor(index / QUARTER));
}

export const homePoint = (corner: number, level: number) => rotate([level, 7], corner);

const STABLE_SLOTS: readonly Point[] = [
  [1.6, 10.6],
  [1.6, 12.4],
  [3.4, 10.6],
  [3.4, 12.4],
];
export const stablePoint = (corner: number, piece: number) => rotate(STABLE_SLOTS[piece]!, corner);
/** Tâm chuồng 6 × 6 của một góc. */
export const stableCenter = (corner: number) => rotate([2.5, 11.5], corner);

export function piecePoint(corner: number, piece: number, progress: number): Point {
  if (progress === STABLE) return stablePoint(corner, piece);
  if (progress > GATE) return homePoint(corner, progress - GATE);
  return trackPoint((corner * QUARTER + progress) % TRACK_LENGTH);
}
