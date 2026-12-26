export const WEAPON_IDS = ["shell", "triple", "bouncer", "drill", "kite", "storm"] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];
/** Loại có số lượng; đạn thường bắn thoải mái, sao băng thì đợi đầy nộ. */
export const LIMITED = ["triple", "bouncer", "drill", "kite"] as const;
export type LimitedId = (typeof LIMITED)[number];

export type Blast = {
  damage: number;
  /** Trong tầm này thì dính sát thương, càng gần tâm càng đau. */
  reach: number;
  /** Bán kính hố khoét vào đất. */
  crater: number;
  /** Tốc độ hất văng ở sát tâm. */
  push: number;
};

export const BLASTS = {
  shell: { damage: 24, reach: 70, crater: 44, push: 170 },
  triple: { damage: 12, reach: 56, crater: 32, push: 110 },
  bouncer: { damage: 31, reach: 84, crater: 52, push: 240 },
  drill: { damage: 27, reach: 88, crater: 68, push: 190 },
  meteor: { damage: 14, reach: 66, crater: 38, push: 130 },
} satisfies Record<string, Blast>;
export type BlastId = keyof typeof BLASTS;

export const START_AMMO: Record<LimitedId, number> = { triple: 2, bouncer: 1, drill: 1, kite: 1 };
export const TRIPLE_SPREAD = 5;
export const MAX_BOUNCES = 3;
/** Mũi khoan chui sâu chừng này rồi mới nổ. */
export const DRILL_DEPTH = 74;
export const DRILL_SPEED = 240;
export const METEORS = 6;
export const FULL_RAGE = 100;
