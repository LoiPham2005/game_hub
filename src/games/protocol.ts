import type { AvatarId } from "@/lib/avatars";
import type { GameId } from "./catalog";
import type { BotLevel, ChatChannel } from "./types";

/** Hợp đồng tin nhắn giữa trình duyệt và game server. */

export type RoomStatus = "waiting" | "playing" | "finished";
export type RoomMode = "quick" | "custom" | "solo";
export type RoomVisibility = "public" | "private";

export type SeatView = {
  playerId: string;
  name: string;
  avatar: AvatarId;
  isBot: boolean;
  level: BotLevel | null;
  ready: boolean;
  connected: boolean;
  /** Hết giờ nhiều lần nên máy đang đánh hộ. */
  away: boolean;
  forfeited: boolean;
  /** Đã bị loại khỏi ván (chết trong Ma Sói) nhưng ván chưa xong. */
  out: boolean;
  /** Số ván đã thắng từ lúc mở phòng này. */
  wins: number;
  /** Số ván thắng liền tính tới ván gần nhất; hoà hoặc thua thì về 0. */
  streak: number;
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
  /** Server sắp được cập nhật: còn ngần này ms để chơi nốt, và không mở ván mới được nữa. */
  maintenanceMs: number | null;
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

export type ChatMessage = {
  id: number;
  playerId: string;
  name: string;
  text: string;
  channel: ChatChannel;
};

/** Trêu nhau, có ở mọi game: ném đồ vào một người, hoặc làm mặt. */
export const THROWABLES = ["tomato", "banana", "egg", "poop", "shoe", "rose"] as const;
export const FACES = ["tongue", "laugh", "angry", "cry", "shock", "kiss"] as const;
export type Throwable = (typeof THROWABLES)[number];
export type Face = (typeof FACES)[number];
export type Prank = { from: number } & (
  { type: "throw"; item: Throwable; to: number } | { type: "face"; face: Face }
);
export type PrankEvent = Prank & { id: number };

/** Bạn bè thấy nhau ở mức này, không thấy mã phòng. */
export type PresenceStatus = "offline" | "online" | "playing";
export type Presence = { status: PresenceStatus; gameId: GameId | null };

/** Phòng chung của mọi tài khoản đang mở web: biết ai online và đẩy lời mời xuống ngay. */
export const PRESENCE_ROOM_ID = "presence";
export const PRESENCE_MESSAGES = { friends: "friends", invite: "invite" } as const;

/** Danh sách bạn vừa đổi; có `request` khi ai đó vừa xin kết bạn. */
export type Person = { userId: string; name: string; avatar: AvatarId };
export type FriendsChanged = { request: Person | null };
export type RoomInvite = { from: Person; roomId: string; gameId: GameId };
export type InviteOutcome = "sent" | "offline" | "busy" | "roomNotFound" | "roomFull" | "notInRoom";

export type RoomErrorCode =
  | "notHost"
  | "notEnoughPlayers"
  | "notReady"
  | "badDeck"
  | "seatTaken"
  | "gameInProgress"
  | "maintenance"
  | "chatTooFast"
  | "chatSilent"
  | "prankTooFast"
  | "prankFromGrave"
  | "staleMove";

export const CLIENT_MESSAGES = {
  ready: "ready",
  start: "start",
  options: "options",
  addBot: "addBot",
  removeSeat: "removeSeat",
  sit: "sit",
  move: "move",
  back: "back",
  chat: "chat",
  prank: "prank",
} as const;

export const SERVER_MESSAGES = {
  room: "room",
  /** Chỉ `view` của ván, cho game chạy liên tục: gửi mỗi nhịp nên phải nhẹ. */
  frame: "frame",
  chat: "chat",
  prank: "prank",
  error: "error",
} as const;

export const CHAT_MAX_LENGTH = 200;
export const ROOM_NAME = "game";

/** Mã đóng kết nối riêng của ứng dụng (4000–4999). */
export const CLOSE_REPLACED = 4801;
/** Server vừa được cập nhật nên phòng đã đóng. */
export const CLOSE_UPDATED = 4802;

/** Đang diễn ra ngay lúc này: số ván, và số người thật đang ngồi trong các ván đó. */
export type LivePlay = { games: number; players: number };

export type RoomListing = {
  roomId: string;
  gameId: GameId;
  status: RoomStatus;
  hostName: string | null;
  seated: number;
  capacity: number;
  options: Record<string, string | number>;
};
