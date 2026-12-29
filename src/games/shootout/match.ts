import type { Fighter, ShootoutMove } from "./fighter";
import type { BlastKind, Weapon } from "./guns";
import type { MapId } from "./maps";
import type { Point } from "./world";

export const MODES = ["solo", "team"] as const;
export type Mode = (typeof MODES)[number];
export type Team = 0 | 1;
export const teamOf = (seat: number): Team => (seat % 2) as Team;
export const areRivals = (mode: Mode, one: number, two: number) =>
  one !== two && (mode === "solo" || teamOf(one) !== teamOf(two));

export type Soldier = {
  body: Fighter;
  health: number;
  armor: number;
  /** Nhịp sống lại; `null` là đang sống. */
  backAt: number | null;
  /** Mới sống lại thì chưa ai bắn được, cho tới khi tự nổ súng. */
  shieldUntil: number;
  powerUntil: number;
  hurtAt: number;
  score: number;
  kills: number;
  deaths: number;
  streak: number;
  bestStreak: number;
  /** Hạ liên tiếp trong thời gian ngắn. */
  chain: number;
  killedAt: number;
  /** Kẻ vừa hạ mình, để máy quay nhìn theo và để trả thù. */
  nemesis: number | null;
};

/** Thứ đang bay: đạn phóng lựu hoặc lựu đạn ném tay. */
export type Shell = Point & {
  id: number;
  kind: "rocket" | "grenade";
  seat: number;
  vx: number;
  vy: number;
  vz: number;
  until: number;
};

/** Viên đạn dừng ở đâu: bay mất, vào tường, vào người, vào thùng xăng. */
export type ShotEnd = [x: number, y: number, z: number, on: "sky" | "wall" | "body" | "barrel"];
export type MatchEvent = { id: number; tick: number } & (
  | { type: "shot"; seat: number; gun: Weapon; from: [number, number, number]; ends: ShotEnd[] }
  | {
      type: "hurt";
      seat: number;
      by: number;
      damage: number;
      isHead: boolean;
      isArmor: boolean;
      at: [number, number, number];
    }
  | {
      type: "kill";
      seat: number;
      by: number;
      weapon: Weapon;
      isHead: boolean;
      points: number;
      streak: number;
      chain: number;
      /** Điều đáng hô lên: phát đầu ván, trả thù, chặn chuỗi, hạ kẻ bị truy nã. */
      feat: "first" | "revenge" | "stopper" | "bounty" | null;
    }
  | { type: "throw"; seat: number }
  | { type: "bounce"; at: [number, number, number] }
  | { type: "blast"; kind: BlastKind; at: [number, number, number] }
  | { type: "pickup"; seat: number; index: number }
  | { type: "spawn"; seat: number }
  | { type: "jump" | "roll" | "land"; seat: number }
  | { type: "double" }
  | { type: "over" }
);

export type SeatPlay = { queue: ShootoutMove[]; ack: number };
/** Vị trí mọi người ở một nhịp đã qua; `null` là lúc đó không bắn được. */
export type Snapshot = { tick: number; spots: ([number, number, number, isLow: boolean] | null)[] };

export type ShootoutState = {
  map: MapId;
  mode: Mode;
  stage: "intro" | "play" | "over";
  /** Âm là đang đếm ngược. */
  tick: number;
  length: number;
  soldiers: Soldier[];
  seats: SeatPlay[];
  /** Nhịp mà vật phẩm hiện lại; 0 là đang có. */
  pickups: number[];
  barrels: { health: number; backAt: number }[];
  shells: Shell[];
  nextShellId: number;
  events: MatchEvent[];
  nextEventId: number;
  history: Snapshot[];
  /** Người dẫn đầu đang bị truy nã: hạ được thì thêm điểm. */
  wanted: number | null;
  places: number[] | null;
};
