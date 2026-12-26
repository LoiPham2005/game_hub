import type { BotLevel, Rng } from "../types";
import {
  GATE,
  STABLE,
  TRACK_LENGTH,
  luckyCell,
  movablePieces,
  targetOf,
  trackCell,
  type LudoState,
} from "./logic";

/** Số lượt trung bình để ra quân lại, quy ra ô. */
const EXIT_COST = 9;

/** Số quân đối thủ đứng sau trong tầm một lần đổ. */
function threatsAt(state: LudoState, seat: number, progress: number): number {
  const cell = trackCell(state.corners[seat]!, progress);
  if (cell === null || (state.isLucky && luckyCell(cell) === "shield")) return 0;
  let threats = 0;
  state.pieces.forEach((row, other) => {
    if (other === seat) return;
    const start = trackCell(state.corners[other]!, 0)!;
    // Đứng trên ô xuất quân của người còn quân trong chuồng.
    if (start === cell && row.includes(STABLE)) threats += 2;
    for (const p of row) {
      const from = trackCell(state.corners[other]!, p);
      if (from === null) continue;
      const distance = (cell - from + TRACK_LENGTH) % TRACK_LENGTH;
      if (distance >= 1 && distance <= 6 && p + distance <= GATE) threats += 1;
    }
  });
  return threats;
}

export function chooseLudoPiece(state: LudoState, seat: number, level: BotLevel, rng: Rng): number {
  const options = movablePieces(state);
  if (level === "easy" && rng() < 0.7) return options[Math.floor(rng() * options.length)]!;

  let best = options[0]!;
  let bestScore = -Infinity;
  for (const piece of options) {
    const from = state.pieces[seat]![piece]!;
    const to = targetOf(state, seat, piece, state.roll!.value)!;
    const cell = trackCell(state.corners[seat]!, to);
    // Đơn vị là "số ô": quãng đường được thêm, cộng quãng đường làm đối thủ mất.
    let score = to - from + rng() * 0.5;
    if (from === STABLE) score += 9;
    if (to > GATE && from <= GATE) score += 6;
    if (state.isLucky && cell !== null && luckyCell(cell) === "star") score += 5;

    state.pieces.forEach((row, other) => {
      if (other === seat || cell === null) return;
      const victim = row.find((p) => trackCell(state.corners[other]!, p) === cell);
      if (victim !== undefined) score += victim + EXIT_COST;
    });

    if (level === "hard") {
      // Mỗi mối đe doạ là 1/6 khả năng mất trắng quãng đường đã đi.
      score += (threatsAt(state, seat, from) * (from + EXIT_COST)) / 6;
      score -= (threatsAt(state, seat, to) * (to + EXIT_COST)) / 6;
    }
    if (score > bestScore) {
      bestScore = score;
      best = piece;
    }
  }
  return best;
}
