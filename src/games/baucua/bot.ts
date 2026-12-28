import { randomInt } from "../rng";
import type { BotLevel, Rng } from "../types";
import type { BauCuaView } from "./game";
import { CELLS, CHIP, isLastRound, type BauCuaMove } from "./logic";

const toChips = (amount: number, coins: number) =>
  Math.min(coins, Math.max(CHIP, Math.round(amount / CHIP) * CHIP));

/** Đặt `amount` xu, chia đều vào `cells` ô. */
function place(cells: number[], amount: number, coins: number): BauCuaMove {
  const bets = Array<number>(CELLS).fill(0);
  let left = toChips(amount, coins);
  for (let index = 0; left > 0; index++) {
    bets[cells[index % cells.length]!]! += CHIP;
    left -= CHIP;
  }
  return { type: "bet", bets, done: true };
}

/**
 * Máy chỉ biết những gì người chơi thấy. Dễ thì đặt bừa; vừa thì có dùng phép; khó thì đặt nhỏ khi
 * mù, đặt lớn khi đã hé bát, và nhìn theo người vừa hé mà đặt đậm.
 */
export function chooseBauCuaMove(
  view: BauCuaView,
  seat: number,
  level: BotLevel,
  rng: Rng,
): BauCuaMove {
  const coins = view.coins[seat]!;
  const isLast = isLastRound(view);
  const roundsLeft = view.rounds - view.round + 1;
  const anyCell = () => randomInt(rng, CELLS);

  if (level === "easy") {
    const cells = Array.from({ length: 1 + randomInt(rng, 3) }, anyCell);
    return place(cells, coins * (0.1 + rng() * 0.45), coins);
  }

  const isSharp = level === "hard";
  const wantsPeek = view.peeks[seat]! > 0 && view.peeked[seat] === null && coins >= 4 * CHIP;
  // Càng gần cuối càng dễ dùng, để không ván nào bỏ phí.
  if (wantsPeek && rng() < (isLast ? 1 : (isSharp ? 1.4 : 1) * (view.peeks[seat]! / roundsLeft))) {
    return { type: "peek" };
  }
  if (view.secret !== null) {
    if (view.stars[seat]! > 0 && !view.starred[seat] && rng() < (isSharp ? 1 : 0.5)) {
      return { type: "star" };
    }
    return place([view.secret], coins * (isSharp ? 0.8 : 0.45), coins);
  }

  if (isSharp) {
    const followed = view.bets.flatMap((bets, other) => {
      if (other === seat || view.peeked[other] === null) return [];
      const most = Math.max(...bets);
      return most >= view.coins[other]! * 0.35 ? [bets.indexOf(most)] : [];
    });
    if (followed.length > 0) return place(followed, coins * 0.45, coins);
  }

  const isBehind = view.coins.some((other) => other > coins * 1.2);
  if (isLast && isBehind) return place([anyCell()], coins, coins);
  const share = isSharp ? 0.05 : 0.1 + rng() * 0.2;
  return place([anyCell(), anyCell()], coins * share, coins);
}
