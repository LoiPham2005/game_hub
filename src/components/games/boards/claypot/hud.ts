import { TICK_MS, WALK_TICKS, turnCount, type Call, type ClaypotView } from "@/games/claypot/logic";

import type { PotKind } from "@/games/claypot/yard";

export type Hud = Pick<
  ClaypotView,
  "stage" | "turn" | "striker" | "isBlind" | "hit" | "scores" | "gains" | "roles" | "foeCount"
> & {
  total: number;
  pots: (PotKind | null)[];
  /** Giây còn lại của lúc bịt mắt đi. */
  seconds: number | null;
  /** Lời hô mới nhất của từng ghế, `null` là đang im. */
  shouts: (Call | null)[];
  hasCalled: boolean[];
  /** Ghế xếp theo điểm. */
  ranking: number[];
};

/** Phần của khung hình mà chữ trên màn hình cần tới. */
export function hudOf(view: ClaypotView): Hud {
  const { stage, tick, since, scores, order, calls } = view;
  const age = tick - since;
  return {
    stage,
    turn: view.turn,
    striker: view.striker,
    isBlind: view.isBlind,
    hit: view.hit,
    scores,
    gains: view.gains,
    roles: view.roles,
    foeCount: view.foeCount,
    hasCalled: view.hasCalled,
    total: turnCount(view),
    pots: view.pots.map(({ kind }) => kind),
    seconds: stage === "walk" ? Math.ceil(((WALK_TICKS - age) * TICK_MS) / 1000) : null,
    shouts: scores.map((_, seat) => calls.findLast((call) => call.seat === seat) ?? null),
    ranking: [...order].sort((a, b) => scores[b]! - scores[a]! || a - b),
  };
}

export const WALK_MS = WALK_TICKS * TICK_MS;
