import type { Rng } from "../types";
import { stepBody, type Stick } from "./body";
import { pass, shoot } from "./kicks";
import { distance, isInLaneOfAny, meetBall, teamOf, threat, type FootballState } from "./match";
import { AREA, GOAL, HALF_LENGTH, SURFACES, attackOf, clamp } from "./pitch";

const HOLD_TICKS = 18;
/** Thủ môn cần bấy nhiêu nhịp mới kịp phản ứng với cú sút. */
const REACTION = 4;
const DIVE_SPEED = 7.6;
const DIVE_TICKS = 13;

/** Thủ môn luôn do máy giữ: đứng chắn góc, đổ người, ôm bóng rồi phát lên. */
export function tendGoal(state: FootballState, index: number, rng: Rng): void {
  const { ball, runners, tick } = state;
  const keeper = runners[index]!;
  const team = teamOf(index);
  const attack = attackOf(team);
  const line = -attack * HALF_LENGTH;
  const surface = SURFACES[state.pitch];
  const go = (x: number, z: number, sprint = false) => {
    const [dx, dz] = [x - keeper.x, z - keeper.z];
    const far = Math.hypot(dx, dz);
    const pull = Math.min(1, far / 0.8);
    const stick: Stick =
      far < 0.08
        ? { x: 0, z: 0, sprint: false }
        : { x: (dx / far) * pull, z: (dz / far) * pull, sprint };
    runners[index] = stepBody(keeper, stick, false, surface);
  };

  if (ball.owner === index) {
    if (tick - ball.kickedAt < HOLD_TICKS) {
      go(line + attack * 3.5, keeper.z * 0.9);
      return;
    }
    const mate = freeMate(state, index);
    const target = mate === null ? { x: 0, z: 0 } : runners[mate]!;
    const aim = { x: target.x - keeper.x, z: target.z - keeper.z };
    const size = Math.hypot(aim.x, aim.z) || 1;
    const stick = { x: aim.x / size, z: aim.z / size };
    if (mate === null) shoot(state, index, { x: attack, z: rng() - 0.5 }, 6, rng);
    else pass(state, index, stick, size > 11 || isInLaneOfAny(state, index, target));
    return;
  }
  if (keeper.act === "dive" || keeper.act === "down") {
    go(keeper.x, keeper.z);
    return;
  }

  const shot = threat(ball, team, keeper.x);
  if (shot && tick - ball.kickedAt >= REACTION) {
    const gap = shot.z - keeper.z;
    const reach = Math.abs(gap);
    if (reach < 0.55 && shot.y < 2) {
      go(keeper.x, shot.z, true);
    } else if (shot.time < 0.55) {
      // Đổ người: đà vừa đủ để tay tới đúng chỗ bóng qua.
      const speed = clamp((reach - 0.7) / Math.max(0.08, shot.time), 1.5, DIVE_SPEED);
      runners[index] = {
        ...keeper,
        act: "dive",
        left: DIVE_TICKS,
        vx: 0,
        vz: Math.sign(gap) * speed,
        heading: Math.atan2(0, attack),
      };
    } else {
      go(keeper.x, clamp(shot.z, -GOAL.half, GOAL.half), true);
    }
    return;
  }

  // Bóng lỏng gần gôn mà mình tới trước thì lao ra ôm.
  if (ball.owner === null && Math.abs(ball.z) < AREA.half) {
    const meet = meetBall(keeper, ball, 5.6);
    const isClose = Math.abs(meet.x - line) < AREA.length;
    const isFirst = runners.every(
      (other, i) => teamOf(i) === team || meetBall(other, ball, 6).time > meet.time - 0.1,
    );
    if (isClose && isFirst && meet.time < 1.2) {
      go(meet.x, meet.z, true);
      return;
    }
  }
  const [dx, dz] = [ball.x - line, ball.z];
  const far = Math.hypot(dx, dz) || 1;
  const isAlone =
    ball.owner !== null &&
    teamOf(ball.owner) !== team &&
    far < 11 &&
    !runners.some(
      (mate, i) => i !== index && teamOf(i) === team && distance(mate, { x: line, z: 0 }) < far,
    );
  const out = isAlone ? Math.min(4.2, far * 0.42) : clamp(far * 0.11, 0.7, 2.4);
  go(line + (dx / far) * out, clamp((dz / far) * out, -GOAL.half, GOAL.half));
  const watching = runners[index]!;
  watching.heading = Math.atan2(ball.z - watching.z, ball.x - watching.x);
}

/** Đồng đội thoáng nhất để phát bóng. */
function freeMate(state: FootballState, index: number): number | null {
  const { runners } = state;
  let best: number | null = null;
  let bestRoom = 2;
  runners.forEach((mate, other) => {
    if (other === index || teamOf(other) !== teamOf(index)) return;
    const room = Math.min(
      ...runners.map((rival, r) => (teamOf(r) === teamOf(index) ? 99 : distance(rival, mate))),
    );
    if (room > bestRoom) [best, bestRoom] = [other, room];
  });
  return best;
}
