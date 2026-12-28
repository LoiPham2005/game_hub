import type { Rng } from "../types";
import { GRAVITY } from "./ball";
import { KICK_TICKS } from "./body";
import {
  distance,
  isInLane,
  isKeeper,
  note,
  teamOf,
  wobble,
  type Buttons,
  type FootballState,
} from "./match";
import { GOAL, HALF_LENGTH, HALF_WIDTH, SURFACES, attackOf, clamp, wrapAngle } from "./pitch";

/** Giữ nút chừng này nhịp là đầy lực; giữ quá thì bóng dễ vọt xà. */
export const FULL_CHARGE = 13;
export const OVER_CHARGE = 20;
/** Giữ nút chuyền chừng này nhịp thì thành chuyền bổng. */
export const LOB_HOLD = 5;
const AIR_DRAG = 0.1;
const FIRE_SPEED = 33;

const aimOf = (state: FootballState, index: number, stick: Pick<Buttons, "x" | "z">) =>
  Math.hypot(stick.x, stick.z) > 0.2 ? Math.atan2(stick.z, stick.x) : state.runners[index]!.heading;

/** Bóng rời chân `index`. */
function release(state: FootballState, index: number, act: "kick" | "header"): void {
  const { ball, runners } = state;
  const runner = runners[index]!;
  Object.assign(ball, {
    owner: null,
    last: index,
    passTo: null,
    shooter: null,
    passer: null,
    contest: 0,
    isFire: false,
    kickedAt: state.tick,
  });
  Object.assign(runner, { charge: 0, passing: 0, ready: null, lock: 7, act, left: KICK_TICKS });
}

/** Sút. Hướng cần gạt chọn góc khung thành, lực quyết định bóng đi nhanh và cao tới đâu. */
export function shoot(
  state: FootballState,
  index: number,
  stick: Pick<Buttons, "x" | "z">,
  charge: number,
  rng: Rng,
  isAerial = false,
): void {
  const { ball, runners } = state;
  const runner = runners[index]!;
  const team = teamOf(index);
  const attack = attackOf(team);
  const angle = aimOf(state, index, stick);
  const power = clamp(charge / FULL_CHARGE, 0.15, 1);
  const isRushed = ball.contest > 0 || Math.hypot(runner.vx, runner.vz) > 6.4;
  const isFire = state.fever[team] >= 100 && power >= 0.55 && !isAerial;
  const speed = isFire ? FIRE_SPEED : isAerial ? 16 + 6 * power : 17 + 11 * power;
  // Đường chuyền vừa rồi còn được tính là kiến tạo.
  const { passer } = ball;
  release(state, index, isAerial ? "header" : "kick");
  ball.passer = passer;
  runner.heading = angle;

  const dx = attack * HALF_LENGTH - ball.x;
  const facing = Math.cos(angle) * attack;
  const wanted = ball.z + Math.tan(angle) * dx;
  if (facing > 0.15 && Math.abs(wanted) < GOAL.half + 8) {
    const spread = 0.2 + Math.abs(dx) * 0.03 + (isRushed ? 0.3 : 0) + (isAerial ? 0.35 : 0);
    const edge = GOAL.half - 0.45;
    const z = clamp(wanted, -edge, edge) + wobble(rng) * spread * (isFire ? 0.6 : 1);
    const wild = charge > OVER_CHARGE ? 1.1 : 0;
    const height = 0.2 + 1.45 * power + wobble(rng) * 0.4 + wild * (0.4 + rng());
    const far = Math.hypot(dx, z - ball.z);
    const time = -Math.log(1 - Math.min(0.9, (far * AIR_DRAG) / speed)) / AIR_DRAG;
    const [ux, uz] = [dx / far, (z - ball.z) / far];
    // Chạy ngang lúc sút thì bóng đi cong; bẻ hướng ban đầu để vẫn tới đúng chỗ ngắm.
    const across = runner.vz * ux - runner.vx * uz;
    ball.curl = isFire ? Math.sign(across || rng() - 0.5) * 9 : clamp(across * 1.6, -9, 9);
    const side = -0.5 * ball.curl * time;
    ball.vx = ux * speed - uz * side;
    ball.vz = uz * speed + ux * side;
    ball.vy = Math.min(9, (Math.max(0, height) - ball.y) / time + (GRAVITY * time) / 2);
    ball.shooter = index;
    ball.isFire = isFire;
    state.shots[team] += 1;
    if (isFire) state.fever[team] = 0;
  } else {
    // Quay lưng về khung thành: phá bóng.
    ball.vx = Math.cos(angle) * speed * 0.85;
    ball.vz = Math.sin(angle) * speed * 0.85;
    ball.vy = 3 + 3 * power;
    ball.curl = 0;
  }
  note(state, isFire ? "fire" : isAerial ? "header" : "shot", index, power);
}

/** Đồng đội hợp hướng nhất để chuyền; `null` nếu phía đó không có ai. */
export function pickMate(
  state: Pick<FootballState, "runners" | "ball">,
  index: number,
  angle: number,
): number | null {
  const { runners, ball } = state;
  let best: number | null = null;
  let bestScore = -Infinity;
  runners.forEach((mate, other) => {
    if (other === index || teamOf(other) !== teamOf(index) || mate.act === "down") return;
    const far = distance(ball, mate);
    const off = Math.abs(wrapAngle(Math.atan2(mate.z - ball.z, mate.x - ball.x) - angle));
    if (off > 1.15 || far < 1.5) return;
    const blocked = runners.some(
      (rival, r) => teamOf(r) !== teamOf(index) && isInLane(ball, mate, rival),
    );
    const score = -off * 1.6 - far * 0.02 - (blocked ? 0.35 : 0) - (isKeeper(other) ? 0.9 : 0);
    if (score > bestScore) [best, bestScore] = [other, score];
  });
  return best;
}

export function pass(
  state: FootballState,
  index: number,
  stick: Pick<Buttons, "x" | "z">,
  isLob: boolean,
  isAerial = false,
): number | null {
  const { ball, runners } = state;
  const angle = aimOf(state, index, stick);
  const to = pickMate(state, index, angle);
  const surface = SURFACES[state.pitch];
  release(state, index, isAerial ? "header" : "kick");
  runners[index]!.heading = angle;
  ball.curl = 0;
  ball.passTo = to;
  ball.passer = index;
  note(state, "pass", index, isLob ? 1 : 0.4);
  if (to === null) {
    const speed = isLob ? 14 : 15;
    ball.vx = Math.cos(angle) * speed;
    ball.vz = Math.sin(angle) * speed;
    ball.vy = isLob ? 6 : 0;
    return null;
  }
  const mate = runners[to]!;
  const guess = distance(ball, mate);
  const lead = isLob ? 0.6 + guess * 0.03 : 0.2 + guess * 0.045;
  // Chuyền bổng thả vào khoảng trống phía trước đồng đội.
  const ahead = isLob ? attackOf(teamOf(index)) * 3 : 0;
  const x = clamp(mate.x + mate.vx * lead + ahead, -HALF_LENGTH + 1, HALF_LENGTH - 1);
  const z = clamp(mate.z + mate.vz * lead, -HALF_WIDTH + 1, HALF_WIDTH - 1);
  const far = Math.max(0.5, Math.hypot(x - ball.x, z - ball.z));
  const [ux, uz] = [(x - ball.x) / far, (z - ball.z) / far];
  if (isLob || isAerial) {
    const time = 0.5 + far * 0.034;
    ball.vx = (ux * far) / time;
    ball.vz = (uz * far) / time;
    ball.vy = (GRAVITY * time) / 2 - ball.y / time;
  } else {
    const speed = clamp(surface.drag * far + Math.sqrt(2 * surface.roll * far) + 5, 8, 23);
    ball.vx = ux * speed;
    ball.vz = uz * speed;
    ball.vy = 0;
  }
  return to;
}
