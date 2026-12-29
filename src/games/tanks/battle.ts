import type { Ground, MapId, Spot } from "./field";
import type { DriveMove, FoeKind, Tank, TankKind } from "./tank";

export const MODES = ["solo", "team", "defend"] as const;
export type Mode = (typeof MODES)[number];
export type Team = 0 | 1;
export const teamOf = (seat: number): Team => (seat % 2) as Team;
/** Xe địch của chế độ giữ căn cứ đánh số từ đây, khỏi lẫn với ghế người chơi. */
export const FIRST_FOE = 100;
export const isFoe = (id: number) => id >= FIRST_FOE;
/** Hai xe khác phe thì bắn được nhau. */
export function sideOf(mode: Mode, id: number): number {
  if (mode === "solo") return id;
  return mode === "team" ? teamOf(id) : isFoe(id) ? 1 : 0;
}

export const GIFT_KINDS = ["star", "repair", "shield", "turbo", "strike", "wall"] as const;
export type GiftKind = (typeof GIFT_KINDS)[number];

export type Player = {
  tank: Tank;
  /** Loại xe đã chọn, `null` là chưa chọn. */
  pick: TankKind | null;
  health: number;
  /** Nhịp trở lại sân; `null` là đang chạy trên sân. */
  backAt: number | null;
  shieldUntil: number;
  turboUntil: number;
  /** Lộ mặt tới nhịp này dù đang nấp trong bụi. */
  seenUntil: number;
  hurtAt: number;
  score: number;
  kills: number;
  deaths: number;
  streak: number;
  bestStreak: number;
  chain: number;
  killedAt: number;
  nemesis: number | null;
};

export type Foe = {
  id: number;
  tank: Tank & { kind: FoeKind };
  health: number;
  healthMax: number;
  /** Mới chui lên thì chưa bắn và cũng chưa ăn đạn. */
  readyAt: number;
  /** Đi phá căn cứ hay đi săn người chơi. */
  isHunter: boolean;
};

export type ShellKind = "shell" | "heavy";
export type Shell = Spot & {
  id: number;
  kind: ShellKind;
  by: number;
  vx: number;
  vz: number;
  damage: number;
  bounces: number;
  until: number;
};
export type Mine = Spot & { id: number; by: number; armedAt: number };
export type Strike = Spot & { id: number; by: number; at: number };
export type Base = { side: Team; health: number; healthMax: number; hurtAt: number };
export type Gift = { kind: GiftKind; backAt: number };

export type Cause = "shell" | "heavy" | "mine" | "strike" | "barrel" | "ram";
export type Feat = "first" | "revenge" | "stopper" | null;
type Place = [x: number, z: number];
export type BattleEvent = { id: number; tick: number } & (
  | { type: "shot"; by: number; kind: ShellKind; at: Place; aim: number; isTwin: boolean }
  | { type: "hurt"; target: number; by: number; damage: number; at: Place }
  | { type: "block"; target: number; at: Place }
  | {
      type: "kill";
      target: number;
      by: number;
      cause: Cause;
      foe: FoeKind | null;
      points: number;
      streak: number;
      chain: number;
      feat: Feat;
      at: Place;
    }
  | { type: "spark"; at: Place; on: "steel" | "rock" | "brick" | "shell" | "base" }
  | { type: "blast"; at: Place; cause: "heavy" | "mine" | "strike" | "barrel" }
  | { type: "gift"; seat: number; kind: GiftKind; at: Place }
  | { type: "skill"; seat: number; kind: TankKind }
  | { type: "spawn"; target: number }
  | { type: "wave"; wave: number; hasBoss: boolean }
  | { type: "cleared"; wave: number }
  | { type: "fallen"; side: Team }
  | { type: "double" }
  | { type: "over" }
);

export type SeatPlay = { queue: DriveMove[]; ack: number };

export type Siege = {
  /** Đợt đang đánh, 0 là chưa bắt đầu. */
  wave: number;
  waves: number;
  /** Những xe còn chờ tới lượt ra sân. */
  queue: FoeKind[];
  /** Nhịp cho chiếc kế tiếp ra. */
  nextAt: number;
  /** Đang nghỉ giữa hai đợt tới nhịp này; 0 là đang đánh. */
  restUntil: number;
};

export type TanksState = Ground & {
  map: MapId;
  mode: Mode;
  /** Khác nhau ở mỗi ván, để máy không lặp lại đúng một kiểu chơi. */
  salt: number;
  stage: "pick" | "intro" | "play" | "over";
  /** Âm là chưa vào trận. */
  tick: number;
  /** Nhịp hết giờ; giữ căn cứ thì không có. */
  length: number | null;
  players: Player[];
  seats: SeatPlay[];
  foes: Foe[];
  nextFoeId: number;
  broken: number[];
  shells: Shell[];
  mines: Mine[];
  strikes: Strike[];
  /** Dùng chung cho đạn, mìn và bom. */
  nextThingId: number;
  gifts: Gift[];
  bases: Base[];
  siege: Siege | null;
  events: BattleEvent[];
  nextEventId: number;
  places: number[] | null;
};
