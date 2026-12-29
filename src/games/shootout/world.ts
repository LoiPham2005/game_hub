/** Hình học của sân đấu. Mặt đất là y = 0, mọi vật cản là khối hộp dựng từ mặt đất lên. */
export const TICK_MS = 50;
export const STEP = TICK_MS / 1000;
export const TICKS_PER_SECOND = 1000 / TICK_MS;

export type Point = { x: number; y: number; z: number };
export type Look =
  | "wall"
  | "crate"
  | "container"
  | "house"
  | "stone"
  | "step"
  | "sandbag"
  | "barrier"
  | "stall"
  | "well"
  | "cooler"
  | "tank"
  | "billboard"
  | "planter";
/** `x`, `z` là tâm; `w`, `d` là bề ngang theo x và z; `h` là chiều cao tính từ đất. */
export type Block = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  look: Look;
  /** Để bản đồ chọn màu. */
  tone?: number;
};

export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));
export const round = (value: number) => Math.round(value * 1000) / 1000;
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export function wrapAngle(angle: number): number {
  const turn = (angle + Math.PI) % (Math.PI * 2);
  return (turn < 0 ? turn + Math.PI * 2 : turn) - Math.PI;
}

/** Hướng nhìn: `yaw` 0 là nhìn về +z và quay dần sang +x, `pitch` dương là ngước lên. */
export function directionOf(yaw: number, pitch: number): Point {
  const flat = Math.cos(pitch);
  return { x: Math.sin(yaw) * flat, y: Math.sin(pitch), z: Math.cos(yaw) * flat };
}

export function aimAt(from: Point, to: Point): { yaw: number; pitch: number } {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/** Đoạn tia nằm giữa hai mặt phẳng song song; `null` nếu không bao giờ. */
function between(from: number, along: number, low: number, high: number): [number, number] | null {
  if (Math.abs(along) < 1e-9) return from >= low && from <= high ? [-1e9, 1e9] : null;
  const [a, b] = [(low - from) / along, (high - from) / along];
  return a < b ? [a, b] : [b, a];
}

/** Tia chạm khối ở cách bao xa; `null` nếu không chạm. Đứng bên trong thì tính là 0. */
export function rayBlock(from: Point, along: Point, block: Block): number | null {
  const x = between(from.x, along.x, block.x - block.w / 2, block.x + block.w / 2);
  const z = x && between(from.z, along.z, block.z - block.d / 2, block.z + block.d / 2);
  const y = z && between(from.y, along.y, 0, block.h);
  if (!x || !z || !y) return null;
  const enter = Math.max(x[0], y[0], z[0]);
  const leave = Math.min(x[1], y[1], z[1]);
  return leave < Math.max(0, enter) ? null : Math.max(0, enter);
}

/** Đi dọc tia tới vật cản đầu tiên hoặc mặt đất, xa nhất `reach`. */
export function raycast(blocks: readonly Block[], from: Point, along: Point, reach: number) {
  let far = reach;
  if (along.y < 0) far = Math.min(far, -from.y / along.y);
  for (const block of blocks) {
    const hit = rayBlock(from, along, block);
    if (hit !== null && hit < far) far = hit;
  }
  return Math.max(0, far);
}

/** Hai điểm nhìn thấy nhau, không bị vật cản nào chắn. */
export function canSee(blocks: readonly Block[], from: Point, to: Point): boolean {
  const far = distance(from, to);
  if (far < 0.01) return true;
  const along = {
    x: (to.x - from.x) / far,
    y: (to.y - from.y) / far,
    z: (to.z - from.z) / far,
  };
  return blocks.every((block) => {
    const hit = rayBlock(from, along, block);
    return hit === null || hit >= far - 0.02;
  });
}

export const isOver = (block: Block, x: number, z: number, radius: number) =>
  Math.abs(x - block.x) < block.w / 2 + radius && Math.abs(z - block.z) < block.d / 2 + radius;

/** Độ cao đứng được tại một chỗ, chỉ kể những khối không cao quá `limit`. */
export function floorAt(
  blocks: readonly Block[],
  x: number,
  z: number,
  radius: number,
  limit: number,
): number {
  let floor = 0;
  for (const block of blocks)
    if (block.h <= limit && block.h > floor && isOver(block, x, z, radius)) floor = block.h;
  return floor;
}

export const add = (from: Point, along: Point, far: number): Point => ({
  x: from.x + along.x * far,
  y: from.y + along.y * far,
  z: from.z + along.z * far,
});
