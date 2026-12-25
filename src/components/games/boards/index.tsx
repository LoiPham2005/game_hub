import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { GameId } from "@/games/catalog";
import type { BoardProps } from "./types";

type AnyBoard = ComponentType<BoardProps<unknown, unknown>>;

/**
 * Xoá kiểu riêng của từng bàn để phòng chơi xử lý chung. An toàn vì `view` của một phòng luôn do
 * đúng game đó sinh ra (xem `GAME_REGISTRY`).
 */
function erase<View, Move>(board: ComponentType<BoardProps<View, Move>>): AnyBoard {
  return board as unknown as AnyBoard;
}

/** Tải riêng từng bàn: vào phòng caro thì trình duyệt không phải tải code của các game khác. */
export const GAME_BOARDS: Record<GameId, AnyBoard> = {
  caro: erase(dynamic(() => import("./caro-board").then((m) => m.CaroBoard))),
  ludo: erase(dynamic(() => import("./ludo-board").then((m) => m.LudoBoard))),
  tienlen: erase(dynamic(() => import("./tienlen-table").then((m) => m.TienLenTable))),
};
