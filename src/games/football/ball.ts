import { BALL_RADIUS, GOAL, HALF_LENGTH, HALF_WIDTH, STEP, type Surface } from "./pitch";

/** `y` là độ cao đáy bóng so với mặt sân; `curl` là lực xoáy đẩy ngang. */
export type Ball = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  curl: number;
};
export type Knock = "post" | "wall" | "bounce" | "net";

export const GRAVITY = 14;
const AIR_DRAG = 0.1;
const POST = 0.09;
const SUBSTEPS = 6;

export const speedOf = ({ vx, vz }: Pick<Ball, "vx" | "vz">) => Math.hypot(vx, vz);
/** Cả quả bóng đã qua vạch. */
export const isInGoal = ({ x }: Ball) => Math.abs(x) > HALF_LENGTH + BALL_RADIUS;

/** Chạy bóng tự do một nhịp. `watch` được gọi sau mỗi bước nhỏ; trả `true` là dừng ở đó. */
export function stepBall(
  start: Ball,
  surface: Surface,
  watch?: (ball: Ball) => boolean,
): { ball: Ball; knock: Knock | null } {
  const ball = { ...start };
  let knock: Knock | null = null;
  const h = STEP / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    knock = advance(ball, surface, h) ?? knock;
    if (watch?.(ball)) break;
  }
  return { ball, knock };
}

function advance(ball: Ball, { roll, drag, bounce }: Surface, h: number): Knock | null {
  let knock: Knock | null = null;
  const speed = speedOf(ball);
  if (ball.y > 0 || ball.vy > 0) {
    ball.vy -= GRAVITY * h;
    const keep = 1 - AIR_DRAG * h;
    ball.vx *= keep;
    ball.vz *= keep;
    if (speed > 5 && ball.curl !== 0) {
      const push = (ball.curl * h) / speed;
      [ball.vx, ball.vz] = [ball.vx - ball.vz * push, ball.vz + ball.vx * push];
    }
  } else if (speed > 0) {
    const keep = Math.max(0, 1 - (roll * h) / speed - drag * h);
    ball.vx *= keep;
    ball.vz *= keep;
    ball.curl *= 1 - 3 * h;
  }
  const wasInside = Math.abs(ball.x) <= HALF_LENGTH;
  ball.x += ball.vx * h;
  ball.y += ball.vy * h;
  ball.z += ball.vz * h;
  if (ball.y <= 0 && ball.vy < 0) {
    const isAlive = ball.vy < -1.4;
    if (isAlive) knock = "bounce";
    ball.y = 0;
    ball.vy = isAlive ? -ball.vy * bounce : 0;
    ball.vx *= isAlive ? 0.92 : 1;
    ball.vz *= isAlive ? 0.92 : 1;
    ball.curl *= 0.5;
  }

  const side = Math.sign(ball.x);
  const depth = Math.abs(ball.x) - HALF_LENGTH;
  if (depth > -1 && hitFrame(ball, side)) knock = "post";
  const isInMouth = Math.abs(ball.z) < GOAL.half && ball.y + BALL_RADIUS < GOAL.height;
  if (!wasInside && depth > 0) {
    // Đã nằm trong lưới: lưới giữ lại.
    if (depth > GOAL.depth - BALL_RADIUS) {
      ball.x = side * (HALF_LENGTH + GOAL.depth - BALL_RADIUS);
      ball.vx *= -0.06;
      ball.vz *= 0.3;
      knock = "net";
    }
    // Đã qua vạch hẳn thì không lăn ngược ra sân nữa.
    if (depth > BALL_RADIUS && ball.vx * side < 0) ball.vx *= 1 - 8 * h;
    const edge = GOAL.half - BALL_RADIUS;
    if (Math.abs(ball.z) > edge) {
      ball.z = Math.sign(ball.z) * edge;
      ball.vz *= -0.12;
    }
    if (ball.y > GOAL.height - BALL_RADIUS * 2) {
      ball.y = GOAL.height - BALL_RADIUS * 2;
      ball.vy = Math.min(0, ball.vy);
    }
  } else if (!isInMouth && depth > -BALL_RADIUS) {
    ball.x = side * (HALF_LENGTH - BALL_RADIUS);
    if (Math.abs(ball.vx) > 2) knock = "wall";
    ball.vx *= -0.55;
    ball.vz *= 0.85;
    ball.curl = 0;
  }
  if (Math.abs(ball.z) > HALF_WIDTH - BALL_RADIUS) {
    ball.z = Math.sign(ball.z) * (HALF_WIDTH - BALL_RADIUS);
    if (Math.abs(ball.vz) > 2) knock = "wall";
    ball.vz *= -0.6;
    ball.vx *= 0.9;
    ball.curl = 0;
  }
  return knock;
}

/** Dội cột dọc hoặc xà ngang. */
function hitFrame(ball: Ball, side: number): boolean {
  const reach = POST + BALL_RADIUS;
  const dx = ball.x - side * HALF_LENGTH;
  const middle = ball.y + BALL_RADIUS;
  if (middle < GOAL.height + POST) {
    const dz = ball.z - (ball.z < 0 ? -1 : 1) * GOAL.half;
    const gap = Math.hypot(dx, dz);
    if (gap < reach && gap > 0) {
      const [nx, nz] = [dx / gap, dz / gap];
      const into = ball.vx * nx + ball.vz * nz;
      if (into >= 0) return false;
      ball.vx -= 1.7 * into * nx;
      ball.vz -= 1.7 * into * nz;
      ball.x += nx * (reach - gap);
      ball.z += nz * (reach - gap);
      ball.curl = 0;
      return true;
    }
  }
  if (Math.abs(ball.z) >= GOAL.half) return false;
  const dy = middle - GOAL.height;
  const gap = Math.hypot(dx, dy);
  if (gap >= reach || gap === 0) return false;
  const [nx, ny] = [dx / gap, dy / gap];
  const into = ball.vx * nx + ball.vy * ny;
  if (into >= 0) return false;
  ball.vx -= 1.7 * into * nx;
  ball.vy -= 1.7 * into * ny;
  ball.x += nx * (reach - gap);
  ball.y = Math.max(0, ball.y + ny * (reach - gap));
  ball.curl = 0;
  return true;
}
