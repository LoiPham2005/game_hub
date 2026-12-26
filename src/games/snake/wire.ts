import { wrapAngle } from "./body";
import {
  COLOR_COUNT,
  hasEffect,
  type Food,
  type Item,
  type SnakeEvent,
  type SnakeState,
} from "./logic";

/**
 * Khung hình gửi cả phòng 20 lần mỗi giây nên phải nén: mỗi đốt thân hai ký tự, mỗi viên mồi năm ký
 * tự. Hàng trăm viên mồi và tám con rắn dài gói trong khoảng 2–3 KB.
 */
export type SnakeView = Omit<SnakeState, "snakes" | "food" | "nextId"> & {
  snakes: PackedSnake[];
  food: string;
  items: Item[];
  events: SnakeEvent[];
};
export type PackedSnake = {
  /** Đầu: x và y nhân 10, góc nhân 1000. */
  at: [x: number, y: number, heading: number, aim: number];
  boost: boolean;
  mass: number;
  peak: number;
  kills: number;
  respawnAt: number | null;
  /** Hiệu ứng đang có, dạng bit: 1 nam châm, 2 tàng hình, 4 nhân đôi. */
  effects: number;
  ack: number;
  /** Đốt mới nhất, rồi độ lệch của từng đốt cũ hơn. */
  neck: [x: number, y: number];
  trail: string;
};

const BASE = 91;
const FIRST = 35;
const SHIFT = 45;
/** Dời toạ độ thành số dương; sân lớn nhất bán kính 1460. */
const ORIGIN = 4_000;
export const MAGNET = 1;
export const GHOST = 2;
export const FEAST = 4;

const letter = (value: number) => String.fromCharCode(FIRST + value);
const pair = (value: number) => letter(Math.floor(value / BASE)) + letter(value % BASE);

export function packSnakes({ snakes, food, nextId: _nextId, ...rest }: SnakeState): SnakeView {
  return {
    ...rest,
    food: food
      .map(
        ({ x, y, value, color }) =>
          pair(x + ORIGIN) + pair(y + ORIGIN) + letter(value * COLOR_COUNT + color),
      )
      .join(""),
    snakes: snakes.map((snake) => {
      const { x, y, heading, aim, nodes, mass, peak } = snake;
      let trail = "";
      for (let i = nodes.length - 4; i >= 0; i -= 2) {
        trail +=
          letter(nodes[i]! - nodes[i + 2]! + SHIFT) + letter(nodes[i + 1]! - nodes[i + 3]! + SHIFT);
      }
      return {
        at: [
          Math.round(x * 10),
          Math.round(y * 10),
          Math.round(heading * 1000),
          Math.round(wrapAngle(aim) * 1000),
        ],
        boost: snake.boost,
        mass: Math.floor(mass),
        peak: Math.floor(peak),
        kills: snake.kills,
        respawnAt: snake.respawnAt,
        effects:
          (hasEffect(snake, "magnet", rest.tick) ? MAGNET : 0) |
          (hasEffect(snake, "ghost", rest.tick) ? GHOST : 0) |
          (hasEffect(snake, "feast", rest.tick) ? FEAST : 0),
        ack: snake.ack,
        neck: [nodes.at(-2)!, nodes.at(-1)!],
        trail,
      };
    }),
  };
}

/** Các đốt thân, mới nhất trước: x0, y0, x1, y1… */
export function readTrail({ neck, trail }: Pick<PackedSnake, "neck" | "trail">): number[] {
  let [x, y] = neck;
  const nodes = [x, y];
  for (let i = 0; i < trail.length; i += 2) {
    x += trail.charCodeAt(i) - FIRST - SHIFT;
    y += trail.charCodeAt(i + 1) - FIRST - SHIFT;
    nodes.push(x, y);
  }
  return nodes;
}

/** Mồi kèm khoá riêng: cùng khoá ở hai khung hình là cùng một viên. */
export function readFood(packed: string): Map<string, Food> {
  const food = new Map<string, Food>();
  const read = (at: number) =>
    (packed.charCodeAt(at) - FIRST) * BASE + packed.charCodeAt(at + 1) - FIRST - ORIGIN;
  for (let i = 0; i < packed.length; i += 5) {
    const kind = packed.charCodeAt(i + 4) - FIRST;
    food.set(packed.slice(i, i + 5), {
      x: read(i),
      y: read(i + 2),
      value: Math.floor(kind / COLOR_COUNT),
      color: kind % COLOR_COUNT,
    });
  }
  return food;
}
