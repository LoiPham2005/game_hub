import { randomInt } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import {
  NODE_GAP,
  START_MASS,
  canBoost,
  lengthOf,
  radiusOf,
  stepHead,
  type Head,
  type Steer,
} from "./body";

export const TICK_MS = 50;
export const COUNTDOWN_TICKS = 60;
export const RESPAWN_TICKS = 60;
/** Vừa sống lại thì chưa ai làm gì được mình. */
const SAFE_TICKS = 50;
/** Sân co lại trong quãng cuối này; mấy giây chót thì đứng yên cho mọi người phân định. */
export const SHRINK_TICKS = 900;
const SHRINK_STILL = 160;
const SHRINK_TO = 0.5;
/** Hết tàng hình mà đầu còn kẹt trong thân rắn khác thì được thêm ngần này nhịp để chui ra. */
const ESCAPE_TICKS = 30;
/** Phần khối lượng rơi thành mồi khi chết, và phần giữ lại lúc sống lại. */
const DROP_SHARE = 0.6;
const KEEP_SHARE = 0.3;
const FOOD_AREA = 18_000;
const FOOD_MAX = 650;
export const FOOD_VALUE_MAX = 10;
export const COLOR_COUNT = 8;
const APPLE_VALUE = 40;
const ITEM_EVERY = 110;
const ITEM_MAX = 4;
const QUEUE_MAX = 6;
const EVENT_TICKS = 60;

export const ITEM_KINDS = ["magnet", "ghost", "feast", "apple"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export type EffectKind = Exclude<ItemKind, "apple">;
export const EFFECT_TICKS: Record<EffectKind, number> = { magnet: 160, ghost: 100, feast: 180 };

export const FIELDS = ["meadow", "night", "candy"] as const;
export type Field = (typeof FIELDS)[number];

export type Food = { x: number; y: number; value: number; color: number };
export type Item = { id: number; kind: ItemKind; x: number; y: number };
export type SnakeMove = Steer & { seq: number };

export type Snake = Head &
  Steer & {
    /** Các đốt đã đi qua, cũ nhất trước: x0, y0, x1, y1… */
    nodes: number[];
    mass: number;
    peak: number;
    kills: number;
    /** Nhịp sẽ sống lại; `null` là đang sống. */
    respawnAt: number | null;
    /** Hiệu ứng còn tới nhịp nào. */
    until: Record<EffectKind, number>;
    /** Nhịp trước đầu đang nằm trong thân rắn khác (nhờ tàng hình). */
    isInside: boolean;
    queue: SnakeMove[];
    ack: number;
  };

export type SnakeEvent = { id: number; tick: number } & (
  | { type: "death"; seat: number; by: number | null; mass: number }
  | { type: "item"; seat: number; kind: ItemKind }
);

export type SnakeState = {
  tick: number;
  endAt: number;
  field: Field;
  /** Bán kính sân lúc đầu và lúc này. */
  fullRadius: number;
  radius: number;
  snakes: Snake[];
  food: Food[];
  items: Item[];
  events: SnakeEvent[];
  nextId: number;
  overAt: number | null;
  places: number[] | null;
};

const NO_EFFECTS: Record<EffectKind, number> = { magnet: 0, ghost: 0, feast: 0 };

export const shrinkStart = ({ endAt }: { endAt: number }) => endAt - SHRINK_TICKS;

export function createSnakeState(
  playerCount: number,
  seconds: number,
  field: Field,
  startSeat: number,
  rng: Rng,
): SnakeState {
  const fullRadius = 700 + playerCount * 95;
  const snakes = Array.from({ length: playerCount }, (_, seat): Snake => {
    const angle = ((seat + startSeat) / playerCount) * Math.PI * 2;
    const at = fullRadius * 0.62;
    return {
      ...newborn(Math.cos(angle) * at, Math.sin(angle) * at, START_MASS),
      peak: START_MASS,
      kills: 0,
      queue: [],
      ack: 0,
    };
  });
  const state: SnakeState = {
    tick: -COUNTDOWN_TICKS,
    endAt: seconds * (1000 / TICK_MS),
    field,
    fullRadius,
    radius: fullRadius,
    snakes,
    food: [],
    items: [],
    events: [],
    nextId: 1,
    overAt: null,
    places: null,
  };
  return { ...state, food: refill(state, [], Infinity, rng) };
}

/** Rắn mới đặt xuống, quay mặt vào giữa sân, thân nằm thẳng phía sau. */
function newborn(x: number, y: number, mass: number) {
  const heading = Math.round(Math.atan2(-y, -x) * 1000) / 1000;
  const nodes: number[] = [];
  for (let back = lengthOf(mass) + NODE_GAP; back > 0; back -= NODE_GAP) {
    nodes.push(Math.round(x - Math.cos(heading) * back), Math.round(y - Math.sin(heading) * back));
  }
  return {
    x: Math.round(x),
    y: Math.round(y),
    heading,
    aim: heading,
    boost: false,
    nodes,
    mass,
    respawnAt: null,
    until: NO_EFFECTS,
    isInside: false,
  };
}

/** Lệnh chỉ xếp hàng, nhịp sau mới chạy. */
export function enqueue(state: SnakeState, seat: number, move: SnakeMove): SnakeState {
  if (state.overAt !== null) throw new IllegalMoveError("invalidMove");
  const snake = state.snakes[seat]!;
  // Lệnh gửi lúc đếm ngược, lúc đang chết, hoặc trễ thì bỏ qua cho êm.
  if (state.tick < 0 || snake.respawnAt !== null) return state;
  if (move.seq <= (snake.queue.at(-1)?.seq ?? snake.ack)) return state;
  const queue = [...snake.queue, move].slice(-QUEUE_MAX);
  return { ...state, snakes: state.snakes.with(seat, { ...snake, queue }) };
}

export const hasEffect = ({ until }: Snake, kind: EffectKind, tick: number) =>
  until[kind] > Math.max(0, tick);

function crawl(snake: Snake): Snake {
  if (snake.respawnAt !== null) return snake;
  // Mỗi nhịp đúng một bước, gửi nhanh hơn cũng không đi nhanh hơn. Dồn quá nhiều thì bỏ lệnh cũ.
  const queue = snake.queue.length > 3 ? snake.queue.slice(-2) : snake.queue;
  const [move, ...rest] = queue;
  const steer = move ?? snake;
  const head = stepHead(snake, steer, snake.mass);
  let { nodes } = snake;
  const [lastX, lastY] = [nodes.at(-2)!, nodes.at(-1)!];
  if (Math.hypot(head.x - lastX, head.y - lastY) >= NODE_GAP) {
    nodes = [...nodes, Math.round(head.x), Math.round(head.y)];
  }
  return {
    ...snake,
    ...head,
    aim: steer.aim,
    boost: steer.boost && canBoost(snake.mass),
    nodes: trimmed(nodes, lengthOf(snake.mass)),
    queue: rest,
    ack: move?.seq ?? snake.ack,
  };
}

function trimmed(nodes: number[], length: number): number[] {
  let left = length;
  for (let i = nodes.length - 2; i >= 2; i -= 2) {
    left -= Math.hypot(nodes[i]! - nodes[i - 2]!, nodes[i + 1]! - nodes[i - 1]!);
    if (left <= 0) return i > 2 ? nodes.slice(i - 2) : nodes;
  }
  return nodes;
}

/** Khoảng cách bình phương từ điểm tới đoạn thẳng. */
function squareToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const [dx, dy] = [bx - ax, by - ay];
  const span = dx * dx + dy * dy;
  const along = span === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / span));
  const [ex, ey] = [ax + dx * along - px, ay + dy * along - py];
  return ex * ex + ey * ey;
}

/** Đầu rắn `snake` có chạm thân hoặc đầu `other` không. */
function touches(snake: Snake, other: Snake): boolean {
  const reach = radiusOf(snake.mass) * 0.55 + radiusOf(other.mass) * 0.88;
  const { x, y } = snake;
  const { nodes } = other;
  let [ax, ay] = [other.x, other.y];
  let left = lengthOf(other.mass);
  for (let i = nodes.length - 2; i >= 0 && left > 0; i -= 2) {
    const [bx, by] = [nodes[i]!, nodes[i + 1]!];
    if (squareToSegment(x, y, ax, ay, bx, by) < reach * reach) return true;
    left -= Math.hypot(ax - bx, ay - by);
    [ax, ay] = [bx, by];
  }
  return false;
}

/** Ai chết nhịp này: ghế → kẻ hạ, `null` là đâm hàng rào. */
function findDeaths(
  { radius, tick }: SnakeState,
  snakes: Snake[],
): { deaths: Map<number, number | null>; inside: boolean[] } {
  const deaths = new Map<number, number | null>();
  const inside = snakes.map(() => false);
  snakes.forEach((snake, seat) => {
    if (snake.respawnAt !== null) return;
    if (Math.hypot(snake.x, snake.y) > radius - radiusOf(snake.mass) * 0.5) {
      deaths.set(seat, null);
      return;
    }
    const by = snakes.findIndex(
      (other, index) => index !== seat && other.respawnAt === null && touches(snake, other),
    );
    if (by < 0) return;
    inside[seat] = true;
    const isSafe =
      hasEffect(snake, "ghost", tick) ||
      (snake.isInside && tick < snake.until.ghost + ESCAPE_TICKS);
    if (!isSafe) deaths.set(seat, by);
  });
  // Đấu đầu: con nặng hơn sống.
  for (const [seat, by] of [...deaths]) {
    if (by === null || deaths.get(by) !== seat) continue;
    if (snakes[seat]!.mass > snakes[by]!.mass) deaths.delete(seat);
  }
  return { deaths, inside };
}

function dropFood({ mass, nodes }: Snake, seat: number, rng: Rng): Food[] {
  const total = mass * DROP_SHARE;
  const value = Math.max(2, Math.min(FOOD_VALUE_MAX, Math.ceil(total / 36)));
  const count = Math.min(40, Math.max(1, Math.round(total / value)));
  const spots = nodes.length / 2;
  return Array.from({ length: count }, (_, index) => {
    const node = Math.floor((index / count) * spots) * 2;
    return {
      x: nodes[node]! + randomInt(rng, 31) - 15,
      y: nodes[node + 1]! + randomInt(rng, 31) - 15,
      value,
      color: seat % COLOR_COUNT,
    };
  });
}

function randomSpot(radius: number, rng: Rng): { x: number; y: number } {
  const [angle, at] = [rng() * Math.PI * 2, Math.sqrt(rng()) * radius];
  return { x: Math.round(Math.cos(angle) * at), y: Math.round(Math.sin(angle) * at) };
}

/** Rải thêm mồi cho đủ mật độ, mỗi nhịp tối đa `most` viên. */
function refill({ radius }: Pick<SnakeState, "radius">, food: Food[], most: number, rng: Rng) {
  const wanted = Math.floor((Math.PI * radius * radius) / FOOD_AREA);
  const missing = Math.min(most, wanted - food.length);
  if (missing <= 0) return food;
  return [
    ...food,
    ...Array.from({ length: missing }, () => ({
      ...randomSpot(radius - 40, rng),
      value: 2,
      color: randomInt(rng, COLOR_COUNT),
    })),
  ];
}

/** Chỗ xa mọi con rắn nhất trong vài chỗ bốc ngẫu nhiên. */
function safeSpot(radius: number, snakes: Snake[], rng: Rng): { x: number; y: number } {
  let best = { x: 0, y: 0 };
  let farthest = -1;
  for (let i = 0; i < 14; i++) {
    const spot = randomSpot(radius * 0.72, rng);
    let nearest = Infinity;
    for (const { nodes, respawnAt } of snakes) {
      if (respawnAt !== null) continue;
      for (let n = 0; n < nodes.length; n += 4) {
        nearest = Math.min(nearest, Math.hypot(nodes[n]! - spot.x, nodes[n + 1]! - spot.y));
      }
    }
    if (nearest > farthest) [best, farthest] = [spot, nearest];
  }
  return best;
}

export function radiusAt({ endAt, fullRadius }: SnakeState, tick: number): number {
  const span = SHRINK_TICKS - SHRINK_STILL;
  const done = Math.max(0, Math.min(1, (tick - shrinkStart({ endAt })) / span));
  return Math.round(fullRadius * (1 - (1 - SHRINK_TO) * done));
}

/** Hạng theo độ dài lúc hết giờ; bằng nhau thì xét lúc dài nhất. */
export function placesOf(snakes: readonly Pick<Snake, "mass" | "peak">[]): number[] {
  return snakes.map(
    ({ mass, peak }) =>
      1 +
      snakes.filter((other) => other.mass > mass || (other.mass === mass && other.peak > peak))
        .length,
  );
}

export function tickSnake(state: SnakeState, rng: Rng): SnakeState {
  const tick = state.tick + 1;
  if (tick <= 0 || state.overAt !== null) return { ...state, tick };
  const moved: SnakeState = { ...state, tick, radius: radiusAt(state, tick) };
  let snakes = state.snakes.map(crawl);
  let { food, items, nextId } = state;
  const events = state.events.filter((event) => event.tick > tick - EVENT_TICKS);
  const dropped: Food[] = [];

  const { deaths, inside } = findDeaths(moved, snakes);
  for (const by of deaths.values()) {
    if (by !== null) snakes = snakes.with(by, { ...snakes[by]!, kills: snakes[by]!.kills + 1 });
  }
  snakes = snakes.map((snake, seat) => {
    const by = deaths.get(seat);
    if (by !== undefined) {
      events.push({ id: nextId++, tick, type: "death", seat, by, mass: Math.floor(snake.mass) });
      dropped.push(...dropFood(snake, seat, rng));
      return {
        ...snake,
        mass: Math.max(START_MASS, Math.floor(snake.mass * KEEP_SHARE)),
        respawnAt: tick + RESPAWN_TICKS,
        until: NO_EFFECTS,
        boost: false,
        queue: [],
      };
    }
    // Tăng tốc phải trả giá: cứ bốn nhịp nhả một viên ở đuôi.
    if (snake.boost && tick % 4 === 0) {
      dropped.push({
        x: snake.nodes[0]!,
        y: snake.nodes[1]!,
        value: 1,
        color: seat % COLOR_COUNT,
      });
      return { ...snake, isInside: inside[seat]!, mass: snake.mass - 1.5 };
    }
    return { ...snake, isInside: inside[seat]! };
  });

  // Ăn: nhiều con cùng tới một viên thì ghế đổi thứ tự ưu tiên mỗi nhịp.
  const gains = snakes.map(() => 0);
  const order = snakes.map((_, index) => (index + tick) % snakes.length);
  const mouths = order.flatMap((seat) => {
    const snake = snakes[seat]!;
    if (snake.respawnAt !== null) return [];
    const reach = radiusOf(snake.mass) + (hasEffect(snake, "magnet", tick) ? 120 : 16);
    return [{ seat, x: snake.x, y: snake.y, square: reach * reach }];
  });
  const eaterOf = ({ x, y }: { x: number; y: number }) =>
    mouths.find((mouth) => (mouth.x - x) ** 2 + (mouth.y - y) ** 2 < mouth.square)?.seat;
  food = food.filter((piece) => {
    const eater = eaterOf(piece);
    if (eater === undefined) return true;
    gains[eater]! += piece.value * (hasEffect(snakes[eater]!, "feast", tick) ? 2 : 1);
    return false;
  });

  const until = snakes.map((snake) => snake.until);
  items = items.filter(({ x, y, kind }) => {
    const seat = eaterOf({ x, y });
    if (seat === undefined) return true;
    if (kind === "apple") gains[seat]! += APPLE_VALUE;
    else until[seat] = { ...until[seat]!, [kind]: tick + EFFECT_TICKS[kind] };
    events.push({ id: nextId++, tick, type: "item", seat, kind });
    return false;
  });

  snakes = snakes.map((snake, seat) => {
    const mass = snake.mass + gains[seat]!;
    const next = { ...snake, mass, until: until[seat]!, peak: Math.max(snake.peak, mass) };
    if (snake.respawnAt === null || tick < snake.respawnAt) return next;
    const { x, y } = safeSpot(moved.radius, snakes, rng);
    const born = newborn(x, y, mass);
    return { ...next, ...born, until: { ...NO_EFFECTS, ghost: tick + SAFE_TICKS } };
  });

  // Hàng rào siết tới đâu thì mồi ngoài đó mất tới đó.
  const isWithin = ({ x, y }: { x: number; y: number }) => Math.hypot(x, y) < moved.radius - 20;
  food = refill(moved, [...food, ...dropped].filter(isWithin).slice(-FOOD_MAX), 4, rng);
  items = items.filter(isWithin);
  if (tick % ITEM_EVERY === 0 && items.length < ITEM_MAX) {
    const kind = ITEM_KINDS[randomInt(rng, ITEM_KINDS.length)]!;
    items = [...items, { id: nextId++, kind, ...randomSpot(moved.radius * 0.8, rng) }];
  }

  const next: SnakeState = { ...moved, snakes, food, items, events, nextId };
  return tick < state.endAt ? next : { ...next, overAt: tick, places: placesOf(snakes) };
}
