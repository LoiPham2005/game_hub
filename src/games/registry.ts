import { caro } from "./caro/game";
import type { GameId } from "./catalog";
import { ludo } from "./ludo/game";
import { tienlen } from "./tienlen/game";
import type { AnyGame, GameDefinition } from "./types";

/**
 * Xoá kiểu riêng của từng game để phòng chơi xử lý chung. An toàn vì state/move của một
 * phòng luôn đi qua đúng một định nghĩa, và move đã được `moveSchema` kiểm trước.
 */
function erase<S, M, V, O>(game: GameDefinition<S, M, V, O>): AnyGame {
  return game;
}

export const GAME_REGISTRY: Record<GameId, AnyGame> = {
  caro: erase(caro),
  ludo: erase(ludo),
  tienlen: erase(tienlen),
};
