import { shuffle } from "../rng";
import type { Rng } from "../types";
import {
  BALL_RADIUS,
  STEP_MS,
  Simulation,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  type Balls,
  type Point,
  type Shot,
} from "./physics";

/** `solids`: bi trơn 1–7, `stripes`: bi sọc 9–15. */
export type BallGroup = "solids" | "stripes";
export type Foul = "scratch" | "noHit" | "wrongBall" | "noRail";
export type BilliardsMove = Shot & { cue?: { x: number; y: number } };

export type LastShot = {
  seat: number;
  /** Bàn ngay trước cú đánh, để trình duyệt chiếu lại. */
  before: Balls;
  shot: Shot;
  durationMs: number;
  pocketed: number[];
  foul: Foul | null;
};

export type BilliardsState = {
  balls: Balls;
  turn: number;
  /** Nhóm bi của từng ghế, `null` khi chưa ai có nhóm. */
  groups: [BallGroup, BallGroup] | null;
  /** Được đặt lại bi cái: sau vạch đầu bàn (cú phá) hoặc ở đâu cũng được (đối thủ vừa lỗi). */
  placing: "kitchen" | "anywhere" | null;
  shotCount: number;
  lastShot: LastShot | null;
  winner: number | null;
};

export const EIGHT = 8;
/** Vạch đầu bàn: cú phá phải đánh từ phía trái vạch này. */
export const KITCHEN_X = 50;
const FOOT_X = 150;
const RACK_GAP = 0.05;
const CENTER_Y = TABLE_HEIGHT / 2;
/** Ngần này cú mà chưa xong thì hoà, để phòng không treo mãi. */
const SHOT_LIMIT = 400;

export const groupOf = (ball: number): BallGroup | null =>
  ball === 0 || ball === EIGHT ? null : ball < EIGHT ? "solids" : "stripes";
const otherGroup = (group: BallGroup): BallGroup => (group === "solids" ? "stripes" : "solids");

export const ballsLeft = (balls: Balls, group: BallGroup): number[] =>
  balls.flatMap((point, ball) => (point && groupOf(ball) === group ? [ball] : []));

/** Các bi mà ghế này được chạm trước. */
export function legalTargets(state: BilliardsState, seat: number): number[] {
  if (state.groups) {
    const own = ballsLeft(state.balls, state.groups[seat]!);
    return own.length > 0 ? own : [EIGHT];
  }
  const open = [...ballsLeft(state.balls, "solids"), ...ballsLeft(state.balls, "stripes")];
  return state.shotCount === 0 ? [...open, EIGHT] : open;
}

/** Xếp bi hình tam giác: số 8 ở giữa, hai góc sau là một trơn một sọc. */
export function createBilliardsState(startSeat: number, rng: Rng): BilliardsState {
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7], rng);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15], rng);
  const corners = shuffle([solids.pop()!, stripes.pop()!], rng);
  const rest = shuffle([...solids, ...stripes], rng);
  const balls: (Point | null)[] = Array.from({ length: 16 }, () => null);
  balls[0] = [KITCHEN_X - 5, CENTER_Y];
  // Khe hở lệch nhau một chút như xếp bằng tay: khít hoàn hảo thì lực truyền thẳng qua đống bi,
  // chỉ vài bi ngoài cùng văng ra.
  const spacing = BALL_RADIUS * 2 + RACK_GAP;
  const nudge = () => (rng() - 0.5) * RACK_GAP * 0.7;
  for (let row = 0; row < 5; row++) {
    for (let place = 0; place <= row; place++) {
      const isCorner = row === 4 && (place === 0 || place === 4);
      const ball = row === 2 && place === 1 ? EIGHT : isCorner ? corners.pop()! : rest.pop()!;
      balls[ball] = [
        FOOT_X + row * spacing * 0.8661 + nudge(),
        CENTER_Y + (place - row / 2) * spacing + nudge(),
      ];
    }
  }
  return {
    balls,
    turn: startSeat,
    groups: null,
    placing: "kitchen",
    shotCount: 0,
    lastShot: null,
    winner: null,
  };
}

/** Đặt bi cái ở đây được không: trong bàn, đúng vùng, không đè lên bi khác. */
export function canPlaceCue(state: BilliardsState, x: number, y: number): boolean {
  if (!state.placing) return false;
  const right = state.placing === "kitchen" ? KITCHEN_X : TABLE_WIDTH - BALL_RADIUS;
  if (x < BALL_RADIUS || x > right || y < BALL_RADIUS || y > TABLE_HEIGHT - BALL_RADIUS) {
    return false;
  }
  return isFree(state.balls, x, y, 0);
}

function isFree(balls: Balls, x: number, y: number, except: number): boolean {
  return balls.every(
    (ball, index) =>
      !ball || index === except || (ball[0] - x) ** 2 + (ball[1] - y) ** 2 > 4 * BALL_RADIUS ** 2,
  );
}

/** Chỗ trống gần điểm này nhất trên trục giữa bàn. */
function freeSpot(balls: Balls, x: number, except: number): Point {
  for (let offset = 0; offset < TABLE_WIDTH; offset += BALL_RADIUS / 2) {
    for (const spot of [x + offset, x - offset]) {
      if (spot < BALL_RADIUS * 3 || spot > TABLE_WIDTH - BALL_RADIUS * 3) continue;
      if (isFree(balls, spot, CENTER_Y, except)) return [spot, CENTER_Y];
    }
  }
  return [x, CENTER_Y];
}

/** Đánh một cú và áp luật 8 bi. Trả `null` nếu đặt bi cái sai chỗ hoặc không có hướng đánh. */
export function shoot(state: BilliardsState, move: BilliardsMove): BilliardsState | null {
  const { cue, ...shot } = move;
  if (shot.dx === 0 && shot.dy === 0) return null;
  if (cue && !canPlaceCue(state, cue.x, cue.y)) return null;
  const before = cue ? state.balls.with(0, [cue.x, cue.y]) : state.balls;

  const seat = state.turn;
  const isBreak = state.shotCount === 0;
  const targets = legalTargets(state, seat);
  const run = new Simulation(before, shot).finish();
  const { pocketed, firstHit } = run;
  const objects = pocketed.filter((ball) => ball !== 0);

  const foul: Foul | null = pocketed.includes(0)
    ? "scratch"
    : firstHit === null
      ? "noHit"
      : !targets.includes(firstHit)
        ? "wrongBall"
        : objects.length === 0 && !run.railAfterHit
          ? "noRail"
          : null;

  let balls = run.balls;
  let winner: number | null = null;
  if (objects.includes(EIGHT)) {
    if (isBreak) balls = balls.with(EIGHT, freeSpot(balls, FOOT_X, EIGHT));
    else winner = !foul && targets[0] === EIGHT ? seat : 1 - seat;
  }
  if (!balls[0]) balls = balls.with(0, freeSpot(balls, KITCHEN_X, 0));

  let { groups } = state;
  const firstGroup = objects.map(groupOf).find((group) => group !== null);
  if (!groups && !isBreak && !foul && firstGroup) {
    groups =
      seat === 0 ? [firstGroup, otherGroup(firstGroup)] : [otherGroup(firstGroup), firstGroup];
  }
  const own = groups?.[seat];
  const keepsTurn = !foul && objects.some((ball) => !own || groupOf(ball) === own);

  return {
    balls,
    turn: keepsTurn ? seat : 1 - seat,
    groups,
    placing: foul ? "anywhere" : null,
    shotCount: state.shotCount + 1,
    lastShot: { seat, before, shot, durationMs: run.steps * STEP_MS, pocketed, foul },
    winner,
  };
}

export const isOver = (state: BilliardsState) =>
  state.winner !== null || state.shotCount >= SHOT_LIMIT;
