import type { Rng } from "../types";
import type { Ball } from "./ball";
import type { Body } from "./body";
import { GOAL, HALF_LENGTH, HALF_WIDTH, STEP, attackOf, type PitchId, type Team } from "./pitch";

/** Mỗi đội một thủ môn (suất 0) và bốn cầu thủ. */
export const SQUAD = 5;
export const teamOf = (index: number): Team => (index < SQUAD ? 0 : 1);
export const slotOf = (index: number) => index % SQUAD;
export const keeperOf = (team: Team) => team * SQUAD;
export const isKeeper = (index: number) => slotOf(index) === 0;
/** Ghế chẵn đá cho đội 0, ghế lẻ cho đội 1. */
export const teamOfSeat = (seat: number): Team => (seat % 2 === 0 ? 0 : 1);

/** `x`, `z` là hướng cần gạt theo mặt sân. Các nút gửi lên trạng thái đang giữ hay không. */
export type FootballMove = {
  seq: number;
  x: number;
  z: number;
  sprint: boolean;
  pass: boolean;
  shoot: boolean;
};
export type Buttons = Omit<FootballMove, "seq">;

/** Bấm trước khi bóng tới chân: chạm bóng là đá luôn. */
export type Ready = { kind: "shoot" | "pass"; power: number; until: number };

export type Runner = Body & {
  /** Ghế đang điều khiển, `null` là máy tự chạy. */
  seat: number | null;
  /** Số nhịp đã giữ nút sút. */
  charge: number;
  /** Số nhịp đã giữ nút chuyền. */
  passing: number;
  holdsShoot: boolean;
  holdsPass: boolean;
  ready: Ready | null;
  /** Chưa được chạm bóng lại trong bấy nhiêu nhịp. */
  lock: number;
};

export type MatchBall = Ball & {
  owner: number | null;
  /** Người chạm cuối cùng. */
  last: number | null;
  /** Người vừa sút, giữ tới khi có người khống chế được bóng. */
  shooter: number | null;
  /** Người vừa chuyền, để tính kiến tạo. */
  passer: number | null;
  passTo: number | null;
  /** Cú sút lửa. */
  isFire: boolean;
  kickedAt: number;
  /** Đối thủ đã áp sát được mấy nhịp. */
  contest: number;
};

export type MatchEvent = {
  id: number;
  tick: number;
  type:
    | "whistle"
    | "pass"
    | "shot"
    | "fire"
    | "header"
    | "gain"
    | "steal"
    | "slide"
    | "trip"
    | "catch"
    | "save"
    | "burn"
    | "post"
    | "wall"
    | "bounce"
    | "block"
    | "goal"
    | "golden"
    | "over";
  runner: number | null;
  x: number;
  z: number;
  power: number;
};

export type Goal = {
  team: Team;
  runner: number;
  seat: number | null;
  assist: number | null;
  isOwn: boolean;
  /** Giây của trận lúc ghi bàn. */
  second: number;
};

export type SeatPlay = {
  runner: number;
  queue: FootballMove[];
  credit: number;
  missed: number;
  ack: number;
  held: Buttons;
};

export type Stage = "kickoff" | "play" | "goal" | "over";
export type FootballState = {
  pitch: PitchId;
  tick: number;
  stage: Stage;
  /** Nhịp chặng này bắt đầu và kết thúc. */
  since: number;
  until: number;
  /** Số nhịp bóng lăn còn lại, và tổng số nhịp của trận. */
  clock: number;
  length: number;
  isGolden: boolean;
  kicksOff: Team;
  runners: Runner[];
  ball: MatchBall;
  score: [number, number];
  /** Lửa của từng đội; đầy 100 là cú sút mạnh kế tiếp thành cú sút lửa. */
  fever: [number, number];
  shots: [number, number];
  possession: [number, number];
  goals: Goal[];
  seats: SeatPlay[];
  events: MatchEvent[];
  nextEventId: number;
  places: number[] | null;
};

export const IDLE: Buttons = { x: 0, z: 0, sprint: false, pass: false, shoot: false };

export function note(
  state: FootballState,
  type: MatchEvent["type"],
  runner: number | null = null,
  power = 1,
): void {
  const { x, z } = state.ball;
  state.events.push({ id: state.nextEventId++, tick: state.tick, type, runner, x, z, power });
}

export function heat(state: FootballState, team: Team, amount: number): void {
  // Đội đang thua nóng máy nhanh hơn, để trận đấu luôn còn cửa lật.
  const behind = state.score[team === 0 ? 1 : 0] - state.score[team];
  state.fever[team] = Math.min(100, state.fever[team] + amount * (behind > 0 ? 1.5 : 1));
}

export const distance = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Số gần chuẩn, trung bình 0. */
export const wobble = (rng: Rng) => rng() + rng() + rng() - 1.5;

/** Chỗ và thời điểm sớm nhất một cầu thủ với tới quả bóng đang lăn. */
export function meetBall(
  { x, z }: { x: number; z: number },
  ball: MatchBall,
  speed: number,
): { x: number; z: number; time: number } {
  const spot = { x: ball.x, z: ball.z };
  let [vx, vz] = [ball.vx, ball.vz];
  const leap = STEP * 2;
  for (let time = 0; time < 2; time += leap) {
    if (Math.hypot(spot.x - x, spot.z - z) - 0.5 <= speed * time) return { ...spot, time };
    const [nextX, nextZ] = [spot.x + vx * leap, spot.z + vz * leap];
    if (Math.abs(nextX) > HALF_LENGTH) vx *= -0.55;
    else spot.x = nextX;
    if (Math.abs(nextZ) > HALF_WIDTH) vz *= -0.6;
    else spot.z = nextZ;
    vx *= 0.94;
    vz *= 0.94;
  }
  return { ...spot, time: 2 + Math.hypot(spot.x - x, spot.z - z) / speed };
}

/** Bóng đang bay thẳng vào khung thành của `team`: bao lâu nữa tới, tới chỗ nào. */
export function threat(
  ball: MatchBall,
  team: Team,
  lineX: number,
): { time: number; z: number; y: number } | null {
  const toward = -attackOf(team);
  if (ball.owner !== null || ball.vx * toward < 6) return null;
  const time = (lineX - ball.x) / ball.vx;
  if (time < 0 || time > 1.3) return null;
  const z = ball.z + ball.vz * time;
  const y = Math.max(0, ball.y + ball.vy * time - 7 * time * time);
  return Math.abs(z) < GOAL.half + 0.9 && y < GOAL.height + 0.5 ? { time, z, y } : null;
}

type Spot = { x: number; z: number };
/** `rival` đứng chắn đường từ `from` tới `to`. */
export function isInLane(from: Spot, to: Spot, rival: Spot, width = 1.1): boolean {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const far = Math.hypot(dx, dz);
  if (far < 0.5) return false;
  const along = ((rival.x - from.x) * dx + (rival.z - from.z) * dz) / far;
  if (along < 0.8 || along > far) return false;
  return Math.abs((rival.x - from.x) * dz - (rival.z - from.z) * dx) / far < width;
}

export const isInLaneOfAny = (state: FootballState, index: number, to: Spot, width?: number) =>
  state.runners.some(
    (rival, r) => teamOf(r) !== teamOf(index) && isInLane(state.runners[index]!, to, rival, width),
  );
