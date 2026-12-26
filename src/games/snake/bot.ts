import type { BotLevel, Rng } from "../types";
import { lengthOf, radiusOf, wrapAngle } from "./body";
import { hasEffect, type Snake, type SnakeMove, type SnakeState } from "./logic";

type Skill = {
  /** Khả năng nhìn lại tình hình ở mỗi nhịp; còn lại thì cứ đi theo hướng cũ. */
  attention: number;
  /** Nhìn trước bao xa. */
  sight: number;
  /** Có biết chặn đầu rắn khác không. */
  hunts: boolean;
  noise: number;
};
const SKILLS: Record<BotLevel, Skill> = {
  easy: { attention: 0.13, sight: 90, hunts: false, noise: 0.5 },
  medium: { attention: 0.35, sight: 150, hunts: false, noise: 0.12 },
  hard: { attention: 0.8, sight: 230, hunts: true, noise: 0 },
};
const DIRECTIONS = 16;
const FOOD_SIGHT = 380;

/** Chỗ thân rắn khác quanh đây: x, y, bán kính. */
function obstaclesNear(state: SnakeState, me: number, reach: number): number[] {
  const { x, y } = state.snakes[me]!;
  const out: number[] = [];
  state.snakes.forEach((other, seat) => {
    if (seat === me || other.respawnAt !== null) return;
    const radius = radiusOf(other.mass);
    const { nodes } = other;
    let left = lengthOf(other.mass);
    if (Math.hypot(other.x - x, other.y - y) < reach) out.push(other.x, other.y, radius);
    for (let i = nodes.length - 2; i >= 0 && left > 0; i -= 2) {
      const [nx, ny] = [nodes[i]!, nodes[i + 1]!];
      if (Math.abs(nx - x) < reach && Math.abs(ny - y) < reach) out.push(nx, ny, radius);
      left -= 24;
    }
    // Chỗ đầu nó sắp tới cũng nguy hiểm như thân.
    for (const ahead of [30, 60]) {
      out.push(
        other.x + Math.cos(other.heading) * ahead,
        other.y + Math.sin(other.heading) * ahead,
        radius,
      );
    }
  });
  return out;
}

/** Đi thẳng theo hướng này được bao xa trước khi đụng, tối đa `sight`. */
function clearance(
  { x, y, mass }: Snake,
  angle: number,
  sight: number,
  obstacles: number[],
  arena: number,
): number {
  const radius = radiusOf(mass);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let far = 18; far <= sight; far += 22) {
    const [px, py] = [x + cos * far, y + sin * far];
    if (Math.hypot(px, py) > arena - radius - 14) return far;
    for (let i = 0; i < obstacles.length; i += 3) {
      const reach = radius * 0.7 + obstacles[i + 2]! + 9;
      const [dx, dy] = [obstacles[i]! - px, obstacles[i + 1]! - py];
      if (dx * dx + dy * dy < reach * reach) return far;
    }
  }
  return sight;
}

export function chooseSnakeMove(
  state: SnakeState,
  seat: number,
  level: BotLevel,
  rng: Rng,
): SnakeMove {
  const snake = state.snakes[seat]!;
  const seq = Math.max(snake.ack, snake.queue.at(-1)?.seq ?? 0) + 1;
  const { attention, sight, hunts, noise } = SKILLS[level];
  if (rng() > attention) return { seq, aim: snake.aim, boost: snake.boost && rng() < 0.9 };

  const { x, y, heading, mass } = snake;
  const isGhost = hasEffect(snake, "ghost", state.tick + 12);
  const obstacles = isGhost ? [] : obstaclesNear(state, seat, sight + 90);
  // Sân sắp co thì coi như hàng rào đã ở gần hơn.
  const arena = state.radius - (state.tick > state.endAt - 960 ? 60 : 0);

  const pull = Array.from({ length: DIRECTIONS }, () => 0);
  const attract = (tx: number, ty: number, worth: number) => {
    const [dx, dy] = [tx - x, ty - y];
    const far = Math.hypot(dx, dy);
    if (far > FOOD_SIGHT || far < 1) return;
    const angle = wrapAngle(Math.atan2(dy, dx) - heading);
    // Ngay sát mà phải quay gắt thì chỉ chạy vòng quanh nó mãi.
    if (far < 85 && Math.abs(angle) > 1.1) return;
    const slot =
      ((Math.round((angle / (Math.PI * 2)) * DIRECTIONS) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
    pull[slot]! += worth / (far + 40);
  };
  for (const piece of state.food) attract(piece.x, piece.y, piece.value);
  for (const item of state.items) attract(item.x, item.y, item.kind === "apple" ? 40 : 18);

  let boost = false;
  if (hunts && mass > 60) {
    for (const [index, other] of state.snakes.entries()) {
      if (index === seat || other.respawnAt !== null) continue;
      const [dx, dy] = [x - other.x, y - other.y];
      const [cos, sin] = [Math.cos(other.heading), Math.sin(other.heading)];
      const ahead = dx * cos + dy * sin;
      const aside = Math.abs(dx * sin - dy * cos);
      // Đang chạy song song và đã nhỉnh hơn một chút: cắt ngang mũi nó.
      if (ahead < 15 || ahead > 160 || aside > 170) continue;
      if (Math.abs(wrapAngle(other.heading - heading)) > 1) continue;
      attract(other.x + cos * 150, other.y + sin * 150, 60);
      boost ||= ahead < 70;
    }
  }

  let [best, bestScore, bestClear] = [heading, -Infinity, 0];
  for (let slot = 0; slot < DIRECTIONS; slot++) {
    const offset = wrapAngle((slot / DIRECTIONS) * Math.PI * 2);
    const angle = heading + offset;
    const clear = clearance(snake, angle, sight, obstacles, arena);
    const food =
      pull[slot]! +
      0.4 * (pull[(slot + 1) % DIRECTIONS]! + pull[(slot + DIRECTIONS - 1) % DIRECTIONS]!);
    const danger = clear < sight ? ((sight - clear) / sight) * 6 : 0;
    const score = food * 9 - danger - Math.abs(offset) * 0.12 + rng() * noise;
    if (score > bestScore) [best, bestScore, bestClear] = [angle, score, clear];
  }
  // Đường trống và có xác rắn phía trước thì lao tới trước người khác.
  if (level === "medium" && mass > 50 && bestClear >= sight && bestScore > 4) boost = true;
  if (bestClear < 120) boost = false;
  return { seq, aim: Math.round(wrapAngle(best) * 1000) / 1000, boost };
}
