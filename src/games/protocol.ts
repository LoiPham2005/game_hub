import type { GameId } from "./catalog";
import type { BotLevel } from "./types";

/** Hợp đồng tin nhắn giữa trình duyệt và game server. */

export type RoomStatus = "waiting" | "playing" | "finished";
export type RoomMode = "quick" | "custom" | "solo";
export type RoomVisibility = "public" | "private";

export type SeatView = {
  playerId: string;
  name: string;
  isBot: boolean;
  level: BotLevel | null;
  ready: boolean;
  connected: boolean;
  /** Hết giờ nhiều lần nên máy đang đánh hộ. */
  away: boolean;
  forfeited: boolean;
};

export type RoomResult = {
  /** Tên theo ghế lúc ván kết thúc — người rời phòng thì ghế trống nhưng bảng kết quả vẫn đủ. */
  names: string[];
  places: number[];
  reason: "finished" | "forfeit";
  ratingDeltas: (number | null)[];
};

export type RoomSnapshot = {
  roomId: string;
  gameId: GameId;
  mode: RoomMode;
  visibility: RoomVisibility;
  status: RoomStatus;
  options: Record<string, string | number>;
  minPlayers: number;
  hostId: string | null;
  seats: (SeatView | null)[];
  spectatorCount: number;
  you: { playerId: string; seat: number | null };
  /** Tự bắt đầu sau ngần này ms (ghép nhanh). */
  autoStartMs: number | null;
  game: {
    view: unknown;
    /** Tăng sau mỗi nước; gửi kèm nước đi để server bỏ nước đi trễ nhịp. */
    ply: number;
    turnSeat: number | null;
    turnMsLeft: number | null;
    turnMsTotal: number;
  } | null;
  result: RoomResult | null;
};

export type ChatMessage = { id: number; playerId: string; name: string; text: string };

export type RoomErrorCode =
  | "notHost"
  | "notEnoughPlayers"
  | "notReady"
  | "seatTaken"
  | "gameInProgress"
  | "chatTooFast"
  | "staleMove";

export const CLIENT_MESSAGES = {
  ready: "ready",
  start: "start",
  addBot: "addBot",
  removeSeat: "removeSeat",
  sit: "sit",
  move: "move",
  back: "back",
  chat: "chat",
} as const;

export const SERVER_MESSAGES = { room: "room", chat: "chat", error: "error" } as const;

export const CHAT_MAX_LENGTH = 200;
export const ROOM_NAME = "game";

/** Mã đóng kết nối riêng của ứng dụng (4000–4999). */
export const CLOSE_REPLACED = 4801;

export type RoomListing = {
  roomId: string;
  gameId: GameId;
  status: RoomStatus;
  hostName: string | null;
  seated: number;
  capacity: number;
  options: Record<string, string | number>;
};
