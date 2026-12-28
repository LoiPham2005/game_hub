/**
 * Sân đình tính bằng mét. Giàn niêu nằm ngang trên trục x, ở z = 0. Hướng 0 là quay mặt về phía giàn
 * niêu (−z), hướng dương là quay sang phải.
 */
export type Pose = { x: number; z: number; heading: number };
export type PotKind = "gold" | "candy" | "flour" | "water";
export type Pot = { kind: PotKind; x: number; sway: number; phase: number };

export const START_Z = 6;
export const POT_GAP = 1.75;
/** Rào quanh sân. */
export const YARD = { x: 5.4, near: 7.6, far: -2.4 };
/** Đầu gậy cách người ngần này. */
export const REACH = 1.3;
/** Niêu nằm trong khoảng này quanh đầu gậy là vỡ. */
export const HIT_RADIUS = 0.62;
const WALK_STEP = 0.085;
const BACK_STEP = 0.055;
const TURN_STEP = 0.082;

export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

function moved({ x, z, heading }: Pose, { turn, walk }: { turn: number; walk: number }): Pose {
  const next = wrapAngle(heading + turn * TURN_STEP);
  const step = walk > 0 ? WALK_STEP : walk < 0 ? -BACK_STEP : 0;
  return { x: x + Math.sin(next) * step, z: z - Math.cos(next) * step, heading: next };
}

export function stepPose(pose: Pose, steer: { turn: number; walk: number }): Pose {
  const { x, z, heading } = moved(pose, steer);
  return {
    x: Math.max(-YARD.x, Math.min(YARD.x, x)),
    z: Math.max(YARD.far, Math.min(YARD.near, z)),
    heading,
  };
}

/** Bước tiếp là đâm vào rào. */
export function isBlocked(pose: Pose, steer: { turn: number; walk: number }): boolean {
  const { x, z } = moved(pose, steer);
  return Math.abs(x) > YARD.x || z > YARD.near || z < YARD.far;
}

/** Niêu treo dây đung đưa theo nhịp; trình duyệt tính cùng công thức. */
export const potAt = ({ x, sway, phase }: Omit<Pot, "kind">, tick: number) =>
  x + Math.sin(tick * 0.075 + phase) * sway;

export function potUnderStick(pose: Pose, pots: readonly Pot[], tick: number): number | null {
  const tipX = pose.x + Math.sin(pose.heading) * REACH;
  const tipZ = pose.z - Math.cos(pose.heading) * REACH;
  let best: number | null = null;
  let nearest = HIT_RADIUS;
  pots.forEach((pot, index) => {
    const distance = Math.hypot(potAt(pot, tick) - tipX, tipZ);
    if (distance < nearest) [nearest, best] = [distance, index];
  });
  return best;
}

/** Đổi sang toạ độ của người bịt mắt: lúc vừa xoay xong là gốc, đang quay về hướng 0. */
export function toBlind(pose: Pose, origin: Pose): Pose {
  const [dx, dz] = [pose.x - origin.x, pose.z - origin.z];
  const [sin, cos] = [Math.sin(origin.heading), Math.cos(origin.heading)];
  return {
    x: dx * cos + dz * sin,
    z: -dx * sin + dz * cos,
    heading: wrapAngle(pose.heading - origin.heading),
  };
}
