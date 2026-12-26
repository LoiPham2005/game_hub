import { CLIFF, MAPS, WIDTH, type MapId } from "./maps";
import type { Terrain } from "./terrain";

export const STEP_SECONDS = 1 / 120;
/** Gió cấp 1 đẩy đạn nhanh thêm chừng này mỗi giây. */
const WIND_PUSH = 9;

/** Toạ độ người chơi là chỗ chân chạm đất. */
export const BODY_RADIUS = 21;
export const BODY_CENTER = 20;
const PIVOT = 27;
const BARREL = 34;

export const MAX_WALK = 150;
/** Mỗi bước 2 đơn vị leo được chừng này, tức dốc khoảng 70 độ. */
const CLIMB = 6;
const DROP = 26;

export type Point = { x: number; y: number };
export type Shell = Point & { vx: number; vy: number };

export const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Góc đo từ hướng phải, tăng khi ngẩng nòng: 90 là bắn thẳng lên trời, 180 là sang trái. */
export function muzzle({ x, y }: Point, angle: number, length = BARREL): Point {
  const radians = toRadians(angle);
  return { x: x + Math.cos(radians) * length, y: y - PIVOT - Math.sin(radians) * length };
}

export function launch(map: MapId, from: Point, angle: number, power: number): Shell {
  const speed = (MAPS[map].maxSpeed * power) / 100;
  const radians = toRadians(angle);
  return {
    ...muzzle(from, angle),
    vx: Math.cos(radians) * speed,
    vy: -Math.sin(radians) * speed,
  };
}

/** Bay một quãng ngắn, sửa thẳng vào `shell`. */
export function glide(shell: Shell, map: MapId, wind: number, seconds = STEP_SECONDS): void {
  shell.vx += wind * WIND_PUSH * seconds;
  shell.vy += MAPS[map].gravity * seconds;
  shell.x += shell.vx * seconds;
  shell.y += shell.vy * seconds;
}

export const touchesBody = (shell: Point, body: Point, extra = 0): boolean =>
  (shell.x - body.x) ** 2 + (shell.y - body.y + BODY_CENTER) ** 2 <= (BODY_RADIUS + extra) ** 2;

/**
 * Đi bộ từ `from` tới gần `toX` nhất có thể: vướng dốc, hết đất hoặc có người chắn thì dừng. Trình
 * duyệt chạy đúng hàm này để xe đi ngay dưới tay, server chạy lại để lấy chỗ đứng thật.
 */
export function walk(
  terrain: Terrain,
  from: Point,
  toX: number,
  others: readonly Point[],
): number[] {
  const path = [from.x, from.y];
  const direction = Math.sign(toX - from.x);
  const goal = Math.min(MAX_WALK, Math.abs(toX - from.x));
  let { x, y } = from;
  for (let gone = 2; gone <= goal; gone += 2) {
    const nextX = x + direction * 2;
    if (nextX < CLIFF || nextX > WIDTH - CLIFF) break;
    const nextY = terrain.groundBelow(nextX, y - CLIMB);
    if (nextY === null || nextY > y + DROP) break;
    // Đầu bị vướng trần thì cũng không qua được.
    if (terrain.solid(nextX, y - CLIMB) || terrain.solid(nextX, nextY - 30)) break;
    if (others.some((other) => blocks(other, nextX, nextY, x))) break;
    [x, y] = [nextX, nextY];
    path.push(x, y);
  }
  return path;
}

/** Đang đứng sát nhau sẵn thì vẫn được đi ra xa. */
const blocks = (other: Point, x: number, y: number, oldX: number): boolean =>
  Math.abs(other.x - x) < 36 &&
  Math.abs(other.y - y) < 44 &&
  Math.abs(other.x - x) < Math.abs(other.x - oldX);
