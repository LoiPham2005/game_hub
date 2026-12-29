import type { Rng } from "../types";
import { shuffle } from "../rng";
import type { FoeKind } from "./tank";

/** Mỗi phút của lựa chọn thời gian đổi ra bao nhiêu đợt. */
export const WAVES: Record<number, number> = { 2: 4, 3: 6, 5: 9 };
export const isBossWave = (wave: number, waves: number) => wave === waves || wave % 5 === 0;

/** Đội hình của một đợt: càng về sau càng đông và càng nhiều xe nặng. */
export function waveOf(wave: number, waves: number, playerCount: number, rng: Rng): FoeKind[] {
  const count = Math.round(1.6 + wave * 1.2 + playerCount * (1.2 + wave * 0.38));
  const brutes = wave < 3 ? 0 : Math.round(count * Math.min(0.3, 0.06 * (wave - 1)));
  const runners = wave < 2 ? 0 : Math.round(count * 0.3);
  const line = shuffle(
    Array.from({ length: count }, (_, index): FoeKind =>
      index < brutes ? "brute" : index < brutes + runners ? "runner" : "grunt",
    ),
    rng,
  );
  // Trùm ra giữa đợt, có đàn em mở đường.
  if (isBossWave(wave, waves)) line.splice(Math.floor(line.length / 2), 0, "boss");
  return line;
}

/** Cùng lúc trên sân nhiều nhất bao nhiêu xe địch. */
export const crowdOf = (wave: number, playerCount: number) =>
  Math.min(18, 2 + Math.round(playerCount * 1.35) + Math.floor(wave / 2));
/** Càng đông người chơi và càng về sau thì xe địch càng trâu. */
export const toughness = (kind: FoeKind, wave: number, playerCount: number) =>
  kind === "boss"
    ? 0.15 + playerCount * 0.34
    : 1 + Math.max(0, playerCount - 2) * 0.13 + (wave - 1) * 0.045;
/** Đạn địch cũng đau dần lên. */
export const sting = (wave: number, playerCount: number) =>
  1 + (wave - 1) * 0.05 + Math.max(0, playerCount - 2) * 0.05;
