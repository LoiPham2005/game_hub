import type { BotLevel, Rng } from "../types";
import { RUN_SPEED, SPRINT_SPEED } from "./body";
import { FULL_CHARGE } from "./kicks";
import {
  IDLE,
  distance,
  isInLane,
  isKeeper,
  meetBall,
  slotOf,
  teamOf,
  wobble,
  type Buttons,
  type FootballState,
} from "./match";
import { GOAL, HALF_LENGTH, HALF_WIDTH, attackOf, clamp } from "./pitch";

type Skill = {
  /** Tốc độ chạy so với hết sức. */
  pace: number;
  /** Xác suất mỗi nhịp nhìn ra đường chuyền hoặc cơ hội sút. */
  vision: number;
  /** Độ lệch khi ngắm góc, tính bằng mét ở khung thành. */
  error: number;
  tackle: number;
  sprint: number;
};
export const SKILLS: Record<BotLevel | "mate", Skill> = {
  easy: { pace: 0.76, vision: 0.06, error: 2.6, tackle: 0.004, sprint: 0.15 },
  mate: { pace: 0.9, vision: 0.2, error: 1.3, tackle: 0.012, sprint: 0.55 },
  medium: { pace: 0.92, vision: 0.2, error: 1.2, tackle: 0.02, sprint: 0.6 },
  hard: { pace: 1, vision: 0.5, error: 0.5, tackle: 0.05, sprint: 0.95 },
};

type Spot = { x: number; z: number };

/** Máy nghĩ một nhịp cho cầu thủ `index`: trả về đúng những nút mà người chơi cũng bấm được. */
export function think(state: FootballState, index: number, skill: Skill, rng: Rng): Buttons {
  const { ball } = state;
  if (ball.owner === index) return carry(state, index, skill, rng);
  const team = teamOf(index);
  if (ball.owner !== null && teamOf(ball.owner) === team)
    return runTo(state, index, supportSpot(state, index), skill);
  return ball.owner === null ? chase(state, index, skill, rng) : defend(state, index, skill, rng);
}

function runTo(
  state: FootballState,
  index: number,
  spot: Spot,
  skill: Skill,
  isUrgent = false,
): Buttons {
  const me = state.runners[index]!;
  const [dx, dz] = [spot.x - me.x, spot.z - me.z];
  const far = Math.hypot(dx, dz);
  if (far < 0.25) return IDLE;
  const pull = Math.min(1, far / 1.4) * skill.pace;
  const sprint = me.stamina > 30 && (isUrgent ? far > 1.5 : far > 9) && skill.sprint > 0.3;
  return { ...IDLE, x: (dx / far) * pull, z: (dz / far) * pull, sprint };
}

/** Đội mình có bóng: dạt ra chỗ trống để nhận chuyền. */
function supportSpot(state: FootballState, index: number): Spot {
  const { ball, runners } = state;
  const team = teamOf(index);
  const attack = attackOf(team);
  // Tính theo chiều tấn công: `depth` càng lớn càng gần gôn đối phương.
  const depth = ball.x * attack;
  const lane = Math.sign(ball.z) || 1;
  const [ahead, z] = (
    [
      [0, 0],
      [-8, ball.z * 0.35],
      [4.5, -8],
      [4.5, 8],
      [9, -lane * 2.5],
    ] as const
  )[slotOf(index)]!;
  const spot = { x: clamp(depth + ahead, -14, HALF_LENGTH - 4.5) * attack, z };
  // Lách khỏi người kèm gần nhất.
  let near: Spot | null = null;
  runners.forEach((rival, other) => {
    if (teamOf(other) === team || isKeeper(other)) return;
    if (!near || distance(rival, spot) < distance(near, spot)) near = rival;
  });
  if (near) {
    const gap = distance(near, spot);
    if (gap < 3) {
      spot.x += ((spot.x - (near as Spot).x) / (gap || 1)) * (3 - gap) * 0.7;
      spot.z += ((spot.z - (near as Spot).z || lane) / (gap || 1)) * (3 - gap);
    }
  }
  return { x: spot.x, z: clamp(spot.z, -HALF_WIDTH + 1.5, HALF_WIDTH - 1.5) };
}

/** Bóng lỏng: ai tới trước thì lao vào, còn lại giữ vị trí. */
function chase(state: FootballState, index: number, skill: Skill, rng: Rng): Buttons {
  const { ball, runners } = state;
  const me = runners[index]!;
  const team = teamOf(index);
  const mine = meetBall(me, ball, RUN_SPEED * skill.pace);
  const isMine =
    ball.passTo === index ||
    (ball.passTo === null || teamOf(ball.passTo) !== team
      ? runners.every(
          (mate, other) =>
            other === index ||
            teamOf(other) !== team ||
            isKeeper(other) ||
            meetBall(mate, ball, RUN_SPEED).time >= mine.time - 0.01,
        )
      : false);
  if (!isMine) {
    const lastTeam = ball.last === null ? null : teamOf(ball.last);
    return lastTeam === team
      ? runTo(state, index, supportSpot(state, index), skill)
      : runTo(state, index, guardSpot(state, index), skill);
  }
  const buttons = runTo(state, index, mine, skill, mine.time > 0.5);
  // Bóng bổng trước mặt khung thành: sẵn sàng đánh đầu.
  const goal = { x: attackOf(team) * HALF_LENGTH, z: 0 };
  const canHead = ball.y > 0.9 && ball.y < 2.4 && distance(me, ball) < 2.4;
  if (canHead && distance(me, goal) < 11 && rng() < 0.5) return { ...buttons, shoot: true };
  return buttons;
}

/** Chỗ đứng phòng ngự của từng suất. */
function guardSpot(state: FootballState, index: number): Spot {
  const { ball, runners } = state;
  const team = teamOf(index);
  const attack = attackOf(team);
  const home = { x: -attack * HALF_LENGTH, z: 0 };
  const slot = slotOf(index);
  const depth = ball.x * attack;
  if (slot === 4) return { x: attack * clamp(depth - 1, -7, 5), z: ball.z * 0.4 };
  if (slot === 1) {
    const [dx, dz] = [ball.x - home.x, ball.z];
    const far = Math.hypot(dx, dz) || 1;
    const out = clamp(far * 0.45, 3.5, 12);
    return { x: home.x + (dx / far) * out, z: (dz / far) * out };
  }
  // Hai biên kèm người gần khu vực của mình, luôn đứng phía trong.
  const post = { x: attack * clamp(depth - 4, -17, 3), z: slot === 2 ? -5.5 : 5.5 };
  let mark: Spot | null = null;
  runners.forEach((rival, other) => {
    if (teamOf(other) === team || isKeeper(other) || other === ball.owner) return;
    if (distance(rival, post) < (mark ? distance(mark, post) : 7)) mark = rival;
  });
  if (!mark) return post;
  const { x, z } = mark as Spot;
  return { x: x + (home.x - x) * 0.16, z: z + (home.z - z) * 0.16 };
}

function defend(state: FootballState, index: number, skill: Skill, rng: Rng): Buttons {
  const { ball, runners } = state;
  const me = runners[index]!;
  const team = teamOf(index);
  if (isKeeper(ball.owner!)) return runTo(state, index, guardSpot(state, index), skill);
  const mates = runners
    .map((mate, other) => ({ mate, other }))
    .filter(({ mate, other }) => teamOf(other) === team && !isKeeper(other) && mate.act !== "down")
    .sort((a, b) => distance(a.mate, ball) - distance(b.mate, ball));
  const rank = mates.findIndex(({ other }) => other === index);
  // Người thật đang theo bóng mà còn xa thì máy vào hỗ trợ.
  const helps = rank === 1 && mates[0]!.mate.seat !== null && distance(mates[0]!.mate, ball) > 2.5;
  if (rank !== 0 && !helps) return runTo(state, index, guardSpot(state, index), skill);
  const rival = runners[ball.owner!]!;
  const far = distance(me, ball);
  // Đón đầu quả bóng, chếch về phía gôn nhà.
  const goalSide = -attackOf(team) * Math.min(1.2, far * 0.25);
  const lead = Math.min(0.5, far / SPRINT_SPEED);
  const spot = { x: ball.x + rival.vx * lead + goalSide, z: ball.z + rival.vz * lead };
  const buttons = runTo(state, index, far < 1.6 ? ball : spot, skill, true);
  const canSlide = far > 1 && far < 2.4 && me.act === "run" && me.stamina > 40;
  if (canSlide && rng() < skill.tackle) {
    const [dx, dz] = [ball.x + rival.vx * 0.2 - me.x, ball.z + rival.vz * 0.2 - me.z];
    const size = Math.hypot(dx, dz) || 1;
    return { ...IDLE, x: dx / size, z: dz / size, shoot: true };
  }
  return buttons;
}

/** Đang có bóng: sút, chuyền hoặc dắt. */
function carry(state: FootballState, index: number, skill: Skill, rng: Rng): Buttons {
  const { ball, runners } = state;
  const me = runners[index]!;
  const team = teamOf(index);
  const attack = attackOf(team);
  const goal = { x: attack * HALF_LENGTH, z: 0 };
  const far = distance(ball, goal);
  const rivals = runners.filter((_, other) => teamOf(other) !== team && !isKeeper(other));
  const keeper = runners.find((_, other) => teamOf(other) !== team && isKeeper(other))!;
  const nearest = Math.min(...rivals.map((rival) => distance(rival, me)));
  const isFired = state.fever[team] >= 100;

  // Ngắm góc xa thủ môn, có lệch tay.
  const corner = (keeper.z > 0 ? -1 : 1) * (GOAL.half - 0.6);
  const aimAt = (x: number, z: number): Pick<Buttons, "x" | "z"> => {
    const [dx, dz] = [x - ball.x, z - ball.z];
    const size = Math.hypot(dx, dz) || 1;
    return { x: dx / size, z: dz / size };
  };
  if (me.charge > 0) {
    const wanted = clamp((far / 17) * FULL_CHARGE, 4, FULL_CHARGE - 1);
    const isDone = me.charge >= (isFired ? Math.max(8, wanted) : wanted) || nearest < 0.9;
    // Đang nạp lực thì vẫn chạy; tới lúc nhả chân mới xoay về góc đã chọn.
    if (!isDone) return { ...aimAt(goal.x, corner * 0.5), sprint: false, pass: false, shoot: true };
    return { ...IDLE, ...aimAt(goal.x, corner + wobble(rng) * skill.error) };
  }
  if (me.passing > 0) {
    const mate = bestMate(state, index);
    const target = mate === null ? goal : runners[mate.index]!;
    const isLob = mate !== null && mate.isBlocked && mate.far > 8;
    return { ...IDLE, ...aimAt(target.x, target.z), pass: isLob && me.passing < 6 };
  }

  const isOpen = !rivals.some((rival) => isInLane(ball, { x: goal.x, z: corner }, rival, 0.7));
  const range = isFired ? 20 : 14.5;
  if (far < range && Math.abs(ball.z) < 9.5) {
    const urge = (1 - far / (range + 3)) * (isOpen ? 1 : 0.3) * (far < 8 ? 2 : 1);
    if (rng() < urge * skill.vision) return { ...IDLE, ...aimAt(goal.x, corner), shoot: true };
  }
  const isPressed = nearest < 2.4;
  if (rng() < (isPressed ? skill.vision * 0.8 : skill.vision * 0.12)) {
    const mate = bestMate(state, index);
    if (mate && mate.score > (isPressed ? 1.2 : 3.2)) {
      const { x, z } = runners[mate.index]!;
      return { ...IDLE, ...aimAt(x, z), pass: true };
    }
  }

  // Dắt về phía gôn, né người chắn trước mặt và đừng ép sát biên.
  let [dx, dz] = [goal.x - me.x, clamp(me.z * 0.55, -5, 5) - me.z];
  const size = Math.hypot(dx, dz) || 1;
  [dx, dz] = [dx / size, dz / size];
  for (const rival of rivals) {
    const gap = distance(rival, me);
    if (gap > 4.5) continue;
    const isAhead = (rival.x - me.x) * attack > -0.6;
    const push = ((4.5 - gap) / 4.5) * (isAhead ? 1.5 : 0.5);
    const side = Math.sign(me.z - rival.z) || (me.z > 0 ? -1 : 1);
    dz += side * push;
    dx += ((me.x - rival.x) / (gap || 1)) * push * 0.35;
  }
  if (Math.abs(me.z) > HALF_WIDTH - 2.2) dz -= Math.sign(me.z) * 1.1;
  const length = Math.hypot(dx, dz) || 1;
  const sprint = me.stamina > 35 && nearest > 1.8 && far > 9 && rng() < skill.sprint;
  return {
    ...IDLE,
    x: (dx / length) * skill.pace,
    z: (dz / length) * skill.pace,
    sprint,
  };
}

type Option = { index: number; score: number; far: number; isBlocked: boolean };

/** Đồng đội đáng chuyền nhất: thoáng, cao hơn mình, đường chuyền không bị chắn. */
function bestMate(state: FootballState, index: number): Option | null {
  const { runners, ball } = state;
  const team = teamOf(index);
  const attack = attackOf(team);
  let best: Option | null = null;
  runners.forEach((mate, other) => {
    if (other === index || teamOf(other) !== team || isKeeper(other) || mate.act === "down") return;
    const far = distance(ball, mate);
    if (far < 3) return;
    let room = 6;
    let isBlocked = false;
    runners.forEach((rival, r) => {
      if (teamOf(r) === team) return;
      room = Math.min(room, distance(rival, mate));
      isBlocked ||= isInLane(ball, mate, rival, 1);
    });
    const gain = clamp((mate.x - ball.x) * attack, -8, 12);
    const score = room * 0.55 + gain * 0.22 - far * 0.06 - (isBlocked ? 2 : 0);
    if (!best || score > best.score) best = { index: other, score, far, isBlocked };
  });
  return best;
}
