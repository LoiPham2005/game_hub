import { randomInt } from "../rng";
import type { BotLevel, Rng } from "../types";
import { canClaim, unmarkedOf, type LotoMove, type LotoState } from "./logic";

/** Lô tô không có nước hay nước dở, chỉ có tỉnh hay lơ đãng: máy dễ hay bỏ sót số. */
const ATTENTION: Record<BotLevel, { mark: number; claim: number }> = {
  easy: { mark: 0.3, claim: 0.35 },
  medium: { mark: 0.7, claim: 0.7 },
  hard: { mark: 0.98, claim: 1 },
};

export function chooseLotoMove(state: LotoState, seat: number, level: BotLevel, rng: Rng) {
  return state.stage === "pick" ? pickSheet(state, rng) : dab(state, seat, level, rng);
}

function pickSheet(state: LotoState, rng: Rng): LotoMove {
  const free = state.sheets.flatMap((_, sheet) => (state.picks.includes(sheet) ? [] : [sheet]));
  return { type: "pick", sheet: free[randomInt(rng, free.length)]! };
}

function dab(state: LotoState, seat: number, level: BotLevel, rng: Rng): LotoMove {
  const { mark, claim } = ATTENTION[level];
  if (canClaim(state, seat)) return { type: rng() < claim ? "claim" : "look" };
  const number = unmarkedOf(state, seat).at(-1);
  return number !== undefined && rng() < mark ? { type: "mark", number } : { type: "look" };
}
