import { DOUBLES_HALF, HALF_LENGTH, STEP, clamp, sideOf, type Team } from "./court";

/** `ready` là chạy bình thường; các dáng khác chỉ diễn trong `left` nhịp. */
export type Act = "ready" | "swing" | "jump" | "lunge" | "whiff";
export type Body = { x: number; z: number; vx: number; vz: number; act: Act; left: number };
export type Stick = { x: number; z: number };

export const RUN_SPEED = 4.7;
export const SWING_TICKS = 6;
export const JUMP_TICKS = 9;
export const LUNGE_TICKS = 9;
/** Vụt trượt thì khựng lại lâu hơn. */
export const WHIFF_TICKS = 8;
/** Vừa đánh xong thì chân còn vướng, chạy chậm hơn chừng này. */
const HEAVY: Record<Act, number> = { ready: 1, swing: 0.6, jump: 0.35, lunge: 0.25, whiff: 0.4 };

/** Một nhịp chạy. Server và trình duyệt chạy chung, nên người của mình đi ngay khi bấm. */
export function stepBody<T extends Body>(body: T, stick: Stick, team: Team): T {
  const next = { ...body };
  if (next.act !== "ready" && --next.left <= 0) Object.assign(next, { act: "ready", left: 0 });
  const size = Math.hypot(stick.x, stick.z);
  const speed = RUN_SPEED * HEAVY[next.act] * Math.min(1, size);
  const [wx, wz] = size > 0.05 ? [(stick.x / size) * speed, (stick.z / size) * speed] : [0, 0];
  const grip = 1 - Math.exp(-(size > 0.05 ? 11 : 14) * STEP);
  next.vx += (wx - next.vx) * grip;
  next.vz += (wz - next.vz) * grip;
  const side = sideOf(team);
  const depth = clamp((next.x + next.vx * STEP) * side, 0.45, HALF_LENGTH + 1.4);
  next.x = depth * side;
  next.z = clamp(next.z + next.vz * STEP, -DOUBLES_HALF - 0.9, DOUBLES_HALF + 0.9);
  return next;
}
