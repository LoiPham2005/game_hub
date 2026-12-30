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
  ludo: erase(dynamic(() => import("./ludo/ludo-board").then((m) => m.LudoBoard))),
  tienlen: erase(dynamic(() => import("./tienlen/tienlen-table").then((m) => m.TienLenTable))),
  chess: erase(dynamic(() => import("./chess-board").then((m) => m.ChessBoard))),
  xiangqi: erase(dynamic(() => import("./xiangqi-board").then((m) => m.XiangqiBoard))),
  billiards: erase(
    dynamic(() => import("./billiards/billiards-table").then((m) => m.BilliardsTable)),
  ),
  werewolf: erase(dynamic(() => import("./werewolf/werewolf-board").then((m) => m.WerewolfBoard))),
  bomber: erase(dynamic(() => import("./bomber/bomber-board").then((m) => m.BomberBoard))),
  tycoon: erase(dynamic(() => import("./tycoon/tycoon-board").then((m) => m.TycoonBoard))),
  racing: erase(dynamic(() => import("./racing/racing-board").then((m) => m.RacingBoard))),
  artillery: erase(
    dynamic(() => import("./artillery/artillery-board").then((m) => m.ArtilleryBoard)),
  ),
  colorcards: erase(
    dynamic(() => import("./colorcards/colorcards-board").then((m) => m.ColorCardsBoard)),
  ),
  brawl: erase(dynamic(() => import("./brawl/brawl-board").then((m) => m.BrawlBoard))),
  baucua: erase(dynamic(() => import("./baucua/baucua-board").then((m) => m.BauCuaBoard))),
  claypot: erase(dynamic(() => import("./claypot/claypot-board").then((m) => m.ClaypotBoard))),
  football: erase(dynamic(() => import("./football/football-board").then((m) => m.FootballBoard))),
  badminton: erase(
    dynamic(() => import("./badminton/badminton-board").then((m) => m.BadmintonBoard)),
  ),
  shootout: erase(dynamic(() => import("./shootout/shootout-board").then((m) => m.ShootoutBoard))),
  fishing: erase(dynamic(() => import("./fishing/board").then((m) => m.FishingBoard))),
  archery: erase(dynamic(() => import("./archery/board").then((m) => m.ArcheryBoard))),
  blocks: erase(dynamic(() => import("./blocks/board").then((m) => m.BlocksBoard))),
  zombie: erase(dynamic(() => import("./zombie/board").then((m) => m.ZombieBoard))),
  prophunt: erase(dynamic(() => import("./prophunt/board").then((m) => m.PropHuntBoard))),
  tanks: erase(dynamic(() => import("./tanks/tanks-board").then((m) => m.TanksBoard))),
  loto: erase(dynamic(() => import("./loto/loto-board").then((m) => m.LotoBoard))),
  snake: erase(dynamic(() => import("./snake/snake-board").then((m) => m.SnakeBoard))),
};
