import { HALF_LENGTH, HALF_WIDTH, STEP, clamp, wrapAngle, type Surface } from "./pitch";

/**
 * `run` là chạy bình thường; `kick`, `header` chỉ để diễn; `slide` xoạc, `down` ngã, `dive` thủ môn
 * bay người, `cheer` ăn mừng.
 */
export type Act = "run" | "kick" | "header" | "slide" | "down" | "dive" | "cheer";

/** Hướng mặt `heading`: 0 nhìn về +x, tăng dần về phía +z. */
export type Body = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  stamina: number;
  /** Hết hơi thì phải hồi một ít mới tăng tốc lại được. */
  isWinded: boolean;
  act: Act;
  /** Số nhịp còn lại của `act`. */
  left: number;
};
export type Stick = { x: number; z: number; sprint: boolean };

export const RUN_SPEED = 5.9;
export const SPRINT_SPEED = 8.1;
/** Có bóng thì chậm hơn, để người đuổi theo còn cửa. */
const DRIBBLE = 0.9;
const STAMINA = { drain: 24, regain: 13, ready: 25 };
const MARGIN = 0.45;
export const SLIDE_TICKS = 11;
export const KICK_TICKS = 5;

/** Một nhịp di chuyển. Server và trình duyệt chạy chung hàm này, nên người của mình đi ngay khi bấm. */
export function stepBody<T extends Body>(
  body: T,
  stick: Stick,
  hasBall: boolean,
  { pace }: Surface,
): T {
  const next = { ...body };
  const size = Math.hypot(stick.x, stick.z);
  const pull = Math.min(1, size);
  if (next.act !== "run") {
    next.left -= 1;
    if (next.left <= 0) {
      next.act = "run";
      next.left = 0;
    }
  }
  const isFree = next.act === "run" || next.act === "kick" || next.act === "header";
  const isSprinting = stick.sprint && pull > 0.3 && !next.isWinded && next.act === "run";

  if (isSprinting) next.stamina = Math.max(0, next.stamina - STAMINA.drain * STEP);
  else next.stamina = Math.min(100, next.stamina + STAMINA.regain * STEP);
  if (next.stamina <= 0) next.isWinded = true;
  else if (next.stamina >= STAMINA.ready) next.isWinded = false;

  if (isFree) {
    const speed =
      (isSprinting ? SPRINT_SPEED : RUN_SPEED) *
      pace *
      (hasBall ? DRIBBLE : 1) *
      (next.act === "run" ? 1 : 0.6) *
      pull;
    const [wx, wz] = size > 0.05 ? [(stick.x / size) * speed, (stick.z / size) * speed] : [0, 0];
    const grip = 1 - Math.exp(-(size > 0.05 ? 9 : 11) * STEP);
    next.vx += (wx - next.vx) * grip;
    next.vz += (wz - next.vz) * grip;
    if (size > 0.05) {
      const turn = wrapAngle(Math.atan2(stick.z, stick.x) - next.heading);
      next.heading = wrapAngle(next.heading + clamp(turn, -0.75, 0.75));
    }
  } else {
    // Đang trượt hay đang ngã: chỉ còn đà cũ.
    const fade = next.act === "slide" ? 0.93 : next.act === "dive" ? 0.94 : 0.8;
    next.vx *= fade;
    next.vz *= fade;
  }
  next.x = clamp(next.x + next.vx * STEP, -HALF_LENGTH + MARGIN, HALF_LENGTH - MARGIN);
  next.z = clamp(next.z + next.vz * STEP, -HALF_WIDTH + MARGIN, HALF_WIDTH - MARGIN);
  return next;
}
