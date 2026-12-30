import { artillery } from "./artillery/game";
import { baucua } from "./baucua/game";
import { billiards } from "./billiards/game";
import { bomber } from "./bomber/game";
import { brawl } from "./brawl/game";
import { caro } from "./caro/game";
import type { GameId } from "./catalog";
import { chess } from "./chess/game";
import { claypot } from "./claypot/game";
import { badminton } from "./badminton/game";
import { football } from "./football/game";
import { shootout } from "./shootout/game";
import { colorcards } from "./colorcards/game";
import { loto } from "./loto/game";
import { ludo } from "./ludo/game";
import { racing } from "./racing/game";
import { tanks } from "./tanks/game";
import { fishing } from "./fishing/game";
import { archery } from "./archery/game";
import { blocks } from "./blocks/game";
import { zombie } from "./zombie/game";
import { prophunt } from "./prophunt/game";
import { snake } from "./snake/game";
import { tienlen } from "./tienlen/game";
import { tycoon } from "./tycoon/game";
import type { AnyGame, GameDefinition } from "./types";
import { werewolf } from "./werewolf/game";
import { xiangqi } from "./xiangqi/game";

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
  chess: erase(chess),
  xiangqi: erase(xiangqi),
  billiards: erase(billiards),
  werewolf: erase(werewolf),
  bomber: erase(bomber),
  tycoon: erase(tycoon),
  racing: erase(racing),
  artillery: erase(artillery),
  colorcards: erase(colorcards),
  snake: erase(snake),
  brawl: erase(brawl),
  loto: erase(loto),
  baucua: erase(baucua),
  claypot: erase(claypot),
  football: erase(football),
  badminton: erase(badminton),
  shootout: erase(shootout),
  fishing: erase(fishing),
  archery: erase(archery),
  blocks: erase(blocks),
  zombie: erase(zombie),
  prophunt: erase(prophunt),
  tanks: erase(tanks),
};
