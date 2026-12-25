import type { BotLevel, Rng } from "../types";
import { canPlaceCue, legalTargets, shoot, type BilliardsMove, type BilliardsState } from "./logic";
import {
  BALL_RADIUS,
  MAX_SPEED,
  POCKETS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  type Balls,
  type Point,
} from "./physics";

const DIAMETER = BALL_RADIUS * 2;
/** Điểm ngắm: lùi vào trong bàn một chút để bi không quệt mép lỗ. */
const AIM_POINTS: Point[] = POCKETS.map(({ x, y }) => [
  Math.min(TABLE_WIDTH - 1.6, Math.max(1.6, x)),
  Math.min(TABLE_HEIGHT, Math.max(0, y)),
]);

/** `error`: lệch hướng tối đa, tính bằng radian. `tries`: số cú đánh thử trong đầu. */
const LEVELS: Record<BotLevel, { error: number; tries: number; budgetMs: number }> = {
  easy: { error: 0.045, tries: 0, budgetMs: 0 },
  medium: { error: 0.012, tries: 12, budgetMs: 40 },
  hard: { error: 0.0025, tries: 400, budgetMs: 700 },
};

type Pot = { move: BilliardsMove; quality: number };

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const lengthOf = ([x, y]: Point) => Math.sqrt(x * x + y * y);
const unit = (v: Point): Point => {
  const length = lengthOf(v) || 1;
  return [v[0] / length, v[1] / length];
};

/** Đường đi của một bi từ `from` tới `to` có vướng bi nào khác không. */
function isClear(balls: Balls, from: Point, to: Point, ignored: readonly number[]): boolean {
  const path = minus(to, from);
  const length = lengthOf(path);
  const [ux, uy] = unit(path);
  return balls.every((ball, index) => {
    if (!ball || ignored.includes(index)) return true;
    const [x, y] = minus(ball, from);
    const along = x * ux + y * uy;
    if (along < 0 || along > length + BALL_RADIUS) return true;
    return Math.abs(x * uy - y * ux) > DIAMETER;
  });
}

/** Lực vừa đủ để bi mục tiêu lăn tới lỗ, dư một chút. */
function powerFor(toBall: number, toPocket: number, cut: number): number {
  const needed = Math.sqrt(75 * (toBall + toPocket / (cut * cut)));
  return Math.min(1, Math.max(0.12, (needed * 1.45 + 25) / MAX_SPEED));
}

/** Mọi cú vào lỗ thẳng (không qua băng) từ vị trí bi cái này, dễ trước khó sau. */
function findPots(state: BilliardsState, cue: Point, placed: boolean): Pot[] {
  const pots: Pot[] = [];
  for (const target of legalTargets(state, state.turn)) {
    const ball = state.balls[target]!;
    AIM_POINTS.forEach((pocket, index) => {
      const line = unit(minus(pocket, ball));
      // Lỗ giữa hẹp: đi xiên quá thì không lọt.
      const isSide = index % 3 === 1;
      if (isSide && Math.abs(line[1]) < 0.55) return;
      const ghost: Point = [ball[0] - line[0] * DIAMETER, ball[1] - line[1] * DIAMETER];
      const aim = minus(ghost, cue);
      const [dx, dy] = unit(aim);
      const cut = dx * line[0] + dy * line[1];
      if (cut < 0.28) return;
      if (!isClear(state.balls, cue, ghost, [0, target])) return;
      if (!isClear(state.balls, ball, pocket, [0, target])) return;
      const toBall = lengthOf(aim);
      const toPocket = lengthOf(minus(pocket, ball));
      const quality =
        (cut * cut * (isSide ? Math.abs(line[1]) : 1)) / (1 + (toBall * toPocket) / 2500);
      pots.push({
        move: {
          dx,
          dy,
          power: powerFor(toBall, toPocket, cut),
          spin: 0,
          ...(placed ? { cue: { x: cue[0], y: cue[1] } } : {}),
        },
        quality,
      });
    });
  }
  return pots.sort((a, b) => b.quality - a.quality);
}

/** Chỗ đặt bi cái ngay sau một bi mục tiêu, thẳng hàng với lỗ. */
function* cuePlacements(state: BilliardsState): Generator<Point> {
  for (const target of legalTargets(state, state.turn)) {
    const ball = state.balls[target]!;
    for (const pocket of AIM_POINTS) {
      const [x, y] = unit(minus(pocket, ball));
      for (const distance of [16, 30]) {
        const cue: Point = [ball[0] - x * distance, ball[1] - y * distance];
        if (canPlaceCue(state, cue[0], cue[1])) yield cue;
      }
    }
  }
}

/** Hướng đánh khi không có cú vào lỗ: nhắm thẳng từng bi, rồi thử vòng quanh để tìm đường qua băng. */
function* safeties(state: BilliardsState, rng: Rng): Generator<BilliardsMove> {
  const cue = state.balls[0]!;
  for (const target of legalTargets(state, state.turn)) {
    const ball = state.balls[target]!;
    if (!isClear(state.balls, cue, ball, [0, target])) continue;
    const [dx, dy] = unit(minus(ball, cue));
    yield { dx, dy, power: 0.35, spin: 0 };
  }
  for (let i = 0; i < 90; i++) {
    const angle = rng() * Math.PI * 2;
    yield { dx: Math.cos(angle), dy: Math.sin(angle), power: 0.3 + rng() * 0.4, spin: 0 };
  }
}

/** Đánh thử rồi chấm điểm thế bàn sau cú đó. */
function judge(state: BilliardsState, move: BilliardsMove): number {
  const next = shoot(state, move);
  if (!next) return -Infinity;
  if (next.winner !== null) return next.winner === state.turn ? 1000 : -1000;
  const { foul } = next.lastShot!;
  if (foul) return -60;
  const best = findPots(next, next.balls[0]!, false)[0]?.quality ?? 0;
  return next.turn === state.turn ? 40 + best * 30 : -best * 30;
}

function tilt(move: BilliardsMove, error: number, rng: Rng): BilliardsMove {
  // Cộng hai số ngẫu nhiên để lệch ít xảy ra thường hơn lệch nhiều.
  const angle = (rng() + rng() - 1) * error;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { ...move, dx: move.dx * cos - move.dy * sin, dy: move.dx * sin + move.dy * cos };
}

export function chooseBilliardsMove(
  state: BilliardsState,
  level: BotLevel,
  rng: Rng,
): BilliardsMove {
  const { error, tries, budgetMs } = LEVELS[level];
  if (state.shotCount === 0) {
    const y = TABLE_HEIGHT / 2 + (rng() - 0.5) * 20;
    const cue = { x: 44, y };
    const apex = state.balls.reduce((a, b, i) => (i > 0 && b && (!a || b[0] < a[0]) ? b : a), null);
    const [dx, dy] = unit(minus(apex!, [cue.x, cue.y]));
    return tilt({ dx, dy, power: level === "easy" ? 0.75 : 1, spin: 0, cue }, error / 3, rng);
  }

  let pots = findPots(state, state.balls[0]!, false);
  if (state.placing) {
    for (const cue of cuePlacements(state)) pots.push(...findPots(state, cue, true).slice(0, 1));
    pots = pots.sort((a, b) => b.quality - a.quality);
  }
  if (tries === 0 && pots.length > 0) return tilt(pots[0]!.move, error, rng);

  const deadline = performance.now() + budgetMs;
  let best: BilliardsMove | null = null;
  let bestScore = -Infinity;
  let used = 0;
  const consider = (move: BilliardsMove): boolean => {
    const score = judge(state, move);
    if (score > bestScore) [best, bestScore] = [move, score];
    return ++used < Math.max(tries, 8) && performance.now() < deadline;
  };

  // Mức khó thử cả lực và kéo, đẩy để dọn đường cho bi sau.
  const styles =
    level === "hard"
      ? [0, -0.8, 1].flatMap((spin) => [1, 1.5, 0.8].map((force) => ({ spin, force })))
      : [{ spin: 0, force: 1 }];
  search: for (const { spin, force } of styles) {
    for (const { move } of pots.slice(0, 10)) {
      if (!consider({ ...move, spin, power: Math.min(1, move.power * force) })) break search;
    }
  }
  if (bestScore <= 0) {
    // Không có bi nào vào được: tìm cú không phạm lỗi, để lại thế khó cho đối thủ.
    const extra = performance.now() + Math.max(budgetMs / 2, 25);
    for (const move of safeties(state, rng)) {
      const score = judge(state, move);
      if (score > bestScore) [best, bestScore] = [move, score];
      if (performance.now() > extra || (level !== "hard" && bestScore > -60)) break;
    }
  }
  return tilt(best ?? { dx: 1, dy: 0, power: 0.4, spin: 0 }, error, rng);
}
