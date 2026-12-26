/** Bảng đòn đánh. Thời gian tính bằng nhịp 50 ms, khoảng cách bằng cm. */
export const FIGHTERS = ["dragon", "tiger", "monkey", "crane"] as const;
export type FighterId = (typeof FIGHTERS)[number];

export type AttackKind =
  "jab1" | "jab2" | "jab3" | "kick" | "sweep" | "upper" | "airkick" | "special" | "super";

export type Attack = {
  /** Lấy đà, ra đòn, thu đòn. */
  startup: number;
  active: number;
  recover: number;
  damage: number;
  /** Với tới bao xa phía trước, và khoảng cao trúng được. */
  reach: number;
  low: number;
  high: number;
  /** Đẩy lùi mỗi nhịp lúc mới trúng. */
  push: number;
  stun: number;
  effect: "hurt" | "launch" | "fall";
  /** Trừ vào thanh đỡ. */
  guard: number;
  /** Lao tới: tốc độ và khoảng nhịp. */
  lunge?: { speed: number; from: number; to: number };
  /** Không ai đụng được trong mấy nhịp đầu. */
  safeFor?: number;
};

const COMMON: Record<Exclude<AttackKind, "special" | "super">, Attack> = {
  jab1: hit({
    startup: 3,
    active: 2,
    recover: 4,
    damage: 4,
    reach: 88,
    push: 6,
    stun: 7,
    guard: 7,
  }),
  jab2: hit({
    startup: 2,
    active: 2,
    recover: 4,
    damage: 4,
    reach: 92,
    push: 7,
    stun: 8,
    guard: 7,
  }),
  jab3: hit({
    startup: 3,
    active: 2,
    recover: 7,
    damage: 7,
    reach: 98,
    push: 20,
    stun: 10,
    guard: 12,
  }),
  // Đá cao: xa và đau, nhưng ngồi xuống là né được.
  kick: hit({
    startup: 5,
    active: 2,
    recover: 7,
    damage: 10,
    reach: 122,
    low: 112,
    push: 17,
    stun: 10,
    guard: 18,
    lunge: { speed: 9, from: 1, to: 5 },
  }),
  sweep: hit({
    startup: 5,
    active: 2,
    recover: 9,
    damage: 7,
    reach: 118,
    low: 0,
    high: 38,
    push: 5,
    stun: 0,
    guard: 24,
    effect: "fall",
  }),
  upper: hit({
    startup: 3,
    active: 3,
    recover: 13,
    damage: 9,
    reach: 80,
    low: 60,
    high: 260,
    push: 6,
    stun: 0,
    guard: 14,
    effect: "launch",
  }),
  airkick: hit({
    startup: 2,
    active: 30,
    recover: 0,
    damage: 8,
    reach: 92,
    low: -30,
    high: 130,
    push: 13,
    stun: 9,
    guard: 12,
  }),
};

/** Đòn riêng của từng võ sĩ. `super` là bản dùng cả thanh nộ. */
const SPECIALS: Record<FighterId, { special: Attack; super: Attack }> = {
  // Rồng: phun cầu lửa bay xa, `reach: 0` vì sát thương nằm ở quả cầu.
  dragon: {
    special: hit({ startup: 8, active: 1, recover: 12, damage: 10, reach: 0, stun: 10, push: 18 }),
    super: hit({
      startup: 9,
      active: 1,
      recover: 11,
      damage: 27,
      reach: 0,
      stun: 0,
      push: 22,
      guard: 45,
      effect: "launch",
      safeFor: 9,
    }),
  },
  // Hổ: chồm tới vồ.
  tiger: {
    special: hit({
      startup: 6,
      active: 5,
      recover: 9,
      damage: 14,
      reach: 88,
      push: 16,
      stun: 0,
      guard: 26,
      effect: "fall",
      lunge: { speed: 33, from: 5, to: 11 },
    }),
    super: hit({
      startup: 7,
      active: 8,
      recover: 10,
      damage: 29,
      reach: 100,
      push: 20,
      stun: 0,
      guard: 50,
      effect: "launch",
      lunge: { speed: 42, from: 6, to: 14 },
      safeFor: 8,
    }),
  },
  // Khỉ: gậy như ý vươn dài, ngồi xuống thì né được.
  monkey: {
    special: hit({
      startup: 6,
      active: 3,
      recover: 8,
      damage: 13,
      reach: 290,
      low: 96,
      high: 130,
      push: 22,
      stun: 11,
      guard: 20,
    }),
    super: hit({
      startup: 9,
      active: 4,
      recover: 11,
      damage: 27,
      reach: 460,
      low: 40,
      high: 200,
      push: 26,
      stun: 0,
      guard: 45,
      effect: "launch",
      safeFor: 9,
    }),
  },
  // Hạc: xoáy người bay lên, chống được đòn trên không.
  crane: {
    special: hit({
      startup: 3,
      active: 6,
      recover: 14,
      damage: 13,
      reach: 90,
      low: 20,
      high: 260,
      push: 9,
      stun: 0,
      guard: 22,
      effect: "launch",
      lunge: { speed: 15, from: 2, to: 9 },
      safeFor: 5,
    }),
    super: hit({
      startup: 5,
      active: 11,
      recover: 13,
      damage: 28,
      reach: 112,
      low: 0,
      high: 300,
      push: 14,
      stun: 0,
      guard: 48,
      effect: "launch",
      lunge: { speed: 25, from: 4, to: 16 },
      safeFor: 9,
    }),
  },
};

/** Sức đánh, tốc độ và tầm với so với mức chuẩn. */
export const TRAITS: Record<FighterId, { power: number; speed: number; reach: number }> = {
  dragon: { power: 1, speed: 1, reach: 0 },
  tiger: { power: 1.18, speed: 0.9, reach: 0 },
  monkey: { power: 1, speed: 1.05, reach: 10 },
  crane: { power: 0.93, speed: 1.15, reach: 0 },
};

/** Đang ra đòn nào mà đã trúng thì được nối ngay sang những đòn này. */
export const CHAINS: Record<AttackKind, readonly AttackKind[]> = {
  jab1: ["jab2", "kick", "sweep", "upper", "special", "super"],
  jab2: ["jab3", "kick", "sweep", "upper", "special", "super"],
  jab3: ["special", "super"],
  kick: ["special", "super"],
  sweep: [],
  upper: ["super"],
  airkick: [],
  special: [],
  super: [],
};

function hit(attack: Partial<Attack> & Pick<Attack, "startup" | "active" | "recover">): Attack {
  return {
    damage: 0,
    reach: 0,
    low: 40,
    high: 165,
    push: 0,
    stun: 0,
    effect: "hurt",
    guard: 12,
    ...attack,
  };
}

export const attackOf = (fighter: FighterId, kind: AttackKind): Attack =>
  kind === "special" || kind === "super" ? SPECIALS[fighter][kind] : COMMON[kind];

export const isAttack = (kind: string): kind is AttackKind => kind in CHAINS;
export const lengthOf = ({ startup, active, recover }: Attack) => startup + active + recover;
