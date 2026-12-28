export const TICK_MS = 50;
export const STEP = TICK_MS / 1000;

/** Sân nằm dọc theo trục x, tính bằng mét. Đội 0 tấn công về +x, đội 1 về −x. */
export const HALF_LENGTH = 22;
export const HALF_WIDTH = 13;
export const GOAL = { half: 2.75, height: 2.4, depth: 1.7 };
/** Vùng thủ môn được ôm bóng. */
export const AREA = { length: 6, half: 6 };
export const BALL_RADIUS = 0.2;

export const PITCH_IDS = ["stadium", "street", "beach"] as const;
export type PitchId = (typeof PITCH_IDS)[number];

/** Mặt sân: `roll`, `drag` hãm bóng lăn, `bounce` là độ nảy, `pace` là tốc độ chạy. */
export type Surface = { roll: number; drag: number; bounce: number; pace: number };
export const SURFACES: Record<PitchId, Surface> = {
  stadium: { roll: 1.5, drag: 0.42, bounce: 0.6, pace: 1 },
  street: { roll: 1, drag: 0.32, bounce: 0.7, pace: 1 },
  beach: { roll: 3, drag: 0.65, bounce: 0.42, pace: 0.9 },
};

export type Team = 0 | 1;
export const attackOf = (team: Team): 1 | -1 => (team === 0 ? 1 : -1);
export const rivalOf = (team: Team): Team => (team === 0 ? 1 : 0);

export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
