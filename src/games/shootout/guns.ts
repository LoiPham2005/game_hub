import { TICKS_PER_SECOND } from "./world";

export const GUN_IDS = ["rifle", "smg", "shotgun", "sniper", "rocket"] as const;
export type GunId = (typeof GUN_IDS)[number];

export type Gun = {
  damage: number;
  pellets: number;
  /** Số nhịp giữa hai phát. */
  interval: number;
  magazine: number;
  /** Đạn dự trữ khi nhặt; súng trường thì không bao giờ hết. */
  reserve: number;
  reloadTicks: number;
  /** Độ toả, radian, khi đứng yên bắn phát đầu. */
  spread: number;
  /** Mỗi phát làm nóng nòng chừng này, càng nóng càng toả. */
  heat: number;
  reach: number;
  /** Xa hơn quãng này thì sát thương giảm dần, tới `reach` còn một nửa. */
  sure: number;
  /** Ngắm thì toả còn bao nhiêu phần, và tầm nhìn thu lại bao nhiêu lần. */
  aimSpread: number;
  zoom: number;
  headshot: number;
  /** Cầm súng nặng thì chạy chậm. */
  pace: number;
  /** Giữ nút là bắn liên thanh. */
  isAuto: boolean;
};

export const GUNS: Record<GunId, Gun> = {
  rifle: {
    damage: 17,
    pellets: 1,
    interval: 3,
    magazine: 30,
    reserve: 0,
    reloadTicks: 32,
    spread: 0.012,
    heat: 0.16,
    reach: 70,
    sure: 26,
    aimSpread: 0.35,
    zoom: 1.45,
    headshot: 1.8,
    pace: 1,
    isAuto: true,
  },
  smg: {
    damage: 12,
    pellets: 1,
    interval: 2,
    magazine: 36,
    reserve: 108,
    reloadTicks: 26,
    spread: 0.026,
    heat: 0.09,
    reach: 45,
    sure: 13,
    aimSpread: 0.5,
    zoom: 1.25,
    headshot: 1.6,
    pace: 1.1,
    isAuto: true,
  },
  shotgun: {
    damage: 12,
    pellets: 9,
    interval: 15,
    magazine: 6,
    reserve: 18,
    reloadTicks: 40,
    spread: 0.075,
    heat: 0.2,
    reach: 28,
    sure: 7,
    aimSpread: 0.75,
    zoom: 1.2,
    headshot: 1.3,
    pace: 0.98,
    isAuto: true,
  },
  sniper: {
    damage: 85,
    pellets: 1,
    interval: 26,
    magazine: 5,
    reserve: 15,
    reloadTicks: 46,
    spread: 0.05,
    heat: 0.5,
    reach: 120,
    sure: 120,
    aimSpread: 0.01,
    zoom: 4,
    headshot: 2.4,
    pace: 0.92,
    isAuto: false,
  },
  rocket: {
    damage: 105,
    pellets: 1,
    interval: 24,
    magazine: 1,
    reserve: 4,
    reloadTicks: 34,
    spread: 0.006,
    heat: 0.3,
    reach: 90,
    sure: 90,
    aimSpread: 0.5,
    zoom: 1.3,
    headshot: 1,
    pace: 0.88,
    isAuto: false,
  },
};

export type Blast = { damage: number; radius: number };
export const BLASTS = {
  rocket: { damage: 105, radius: 4.2 },
  grenade: { damage: 100, radius: 4.8 },
  barrel: { damage: 85, radius: 4.4 },
} as const satisfies Record<string, Blast>;
export type BlastKind = keyof typeof BLASTS;

export const ROCKET_SPEED = 30;
export const GRENADE_SPEED = 14;
export const GRENADE_FUSE = 1.9 * TICKS_PER_SECOND;
export const GRENADE_MAX = 3;
/** Vì sao một người gục, để bảng tin hiện đúng hình. */
export type Weapon = GunId | "grenade" | "barrel";
