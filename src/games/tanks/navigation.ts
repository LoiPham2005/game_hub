import { clamp } from "../shootout/world";
import {
  BASES,
  BASE_RADIUS,
  COLUMNS,
  FIELDS,
  ROWS,
  blockAt,
  type Ground,
  type MapId,
  type Spot,
} from "./field";

/**
 * Xe rộng gần hai ô, nên đường đi nối các GÓC ô: đứng ở góc nào thì cần đủ bốn ô quanh góc đó trống.
 * Gạch vẫn đi qua được vì bắn vỡ được, chỉ là tốn công hơn.
 */
const WIDE = COLUMNS - 1;
const TALL = ROWS - 1;
const FAR = 60_000;
const BODY = 0.82;

const costs = new Map<MapId, Int16Array>();
function costOf(map: MapId): Int16Array {
  const ready = costs.get(map);
  if (ready) return ready;
  const { tiles } = FIELDS[map];
  const cost = new Int16Array(WIDE * TALL);
  for (let row = 0; row < TALL; row++)
    for (let column = 0; column < WIDE; column++) {
      let sum = 0;
      for (const [dx, dz] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ] as const) {
        const tile = tiles[(row + dz) * COLUMNS + column + dx]!;
        if (tile === "steel" || tile === "rock" || tile === "water") sum = -1_000;
        if (tile === "brick") sum += 9;
        if (tile === "barrel") sum += 30;
      }
      const isBase = BASES.some(
        ({ x, z }) => Math.hypot(x - column - 1, z - row - 1) < BASE_RADIUS + BODY,
      );
      cost[row * WIDE + column] = sum < 0 || isBase ? -1 : sum;
    }
  costs.set(map, cost);
  return cost;
}

const nodeAt = ({ x, z }: Spot) =>
  (clamp(Math.round(z), 1, TALL) - 1) * WIDE + clamp(Math.round(x), 1, WIDE) - 1;
const spotOf = (node: number): Spot => ({ x: (node % WIDE) + 1, z: Math.floor(node / WIDE) + 1 });

/** Góc đi được gần nhất, phòng khi đích nằm sát tường. */
function openNode(map: MapId, spot: Spot): number {
  const cost = costOf(map);
  const node = nodeAt(spot);
  if (cost[node]! >= 0) return node;
  let best = node;
  let low = Infinity;
  for (let i = 0; i < cost.length; i++) {
    if (cost[i]! < 0) continue;
    const { x, z } = spotOf(i);
    const far = Math.hypot(x - spot.x, z - spot.z);
    if (far < low) [best, low] = [i, far];
  }
  return best;
}

const SIDES = [-1, 0, 1].flatMap((dx) =>
  [-1, 0, 1].flatMap((dz) => (dx === 0 && dz === 0 ? [] : [[dx, dz] as const])),
);
function* nextTo(cost: Int16Array, node: number) {
  const [column, row] = [node % WIDE, Math.floor(node / WIDE)];
  for (const [dx, dz] of SIDES) {
    const [c, r] = [column + dx, row + dz];
    if (c < 0 || r < 0 || c >= WIDE || r >= TALL) continue;
    const next = r * WIDE + c;
    if (cost[next]! < 0) continue;
    if (dx !== 0 && dz !== 0 && (cost[node + dx]! < 0 || cost[node + dz * WIDE]! < 0)) continue;
    yield { next, step: dx !== 0 && dz !== 0 ? 14 : 10 };
  }
}

/** Từ mọi góc tới một đích phải đi bao xa. Sân có hạn nên nhớ lại được hết. */
const fields = new Map<string, Uint16Array>();
function fieldTo(map: MapId, goal: number): Uint16Array {
  const key = `${map}:${goal}`;
  const ready = fields.get(key);
  if (ready) return ready;
  const cost = costOf(map);
  const field = new Uint16Array(cost.length).fill(FAR);
  field[goal] = 0;
  let edge = [goal];
  while (edge.length > 0) {
    const later = new Set<number>();
    for (const node of edge)
      for (const { next, step } of nextTo(cost, node)) {
        const total = field[node]! + step + cost[node]!;
        if (total >= field[next]!) continue;
        field[next] = total;
        later.add(next);
      }
    edge = [...later];
  }
  fields.set(key, field);
  return field;
}

/** Quãng đường phải đi, tính cả công bắn gạch; `null` là không tới được. */
export function driveDistance(map: MapId, from: Spot, to: Spot): number | null {
  const far = fieldTo(map, openNode(map, to))[openNode(map, from)]!;
  return far >= FAR ? null : far / 10;
}

/** Thân xe đặt ở đây có đụng gì không. */
export function isOpen(ground: Ground, { x, z }: Spot): boolean {
  for (let row = Math.floor(z - BODY); row <= Math.floor(z + BODY); row++)
    for (let column = Math.floor(x - BODY); column <= Math.floor(x + BODY); column++) {
      if (blockAt(ground, column, row) === null) continue;
      const [dx, dz] = [x - clamp(x, column, column + 1), z - clamp(z, row, row + 1)];
      if (Math.hypot(dx, dz) < BODY) return false;
    }
  return true;
}
function isStraight(ground: Ground, from: Spot, to: Spot): boolean {
  const far = Math.hypot(to.x - from.x, to.z - from.z);
  for (let gone = 0.4; gone < far + 0.2; gone += 0.4) {
    const part = Math.min(1, gone / far);
    if (!isOpen(ground, { x: from.x + (to.x - from.x) * part, z: from.z + (to.z - from.z) * part }))
      return false;
  }
  return true;
}

/** Điểm nên chạy tới ngay lúc này để đến đích. */
export function wayTo(ground: Ground, from: Spot, to: Spot): Spot {
  const { map } = ground;
  const cost = costOf(map);
  const field = fieldTo(map, openNode(map, to));
  let node = openNode(map, from);
  let best: Spot | null = null;
  for (let ahead = 0; ahead < 9 && field[node]! > 0; ahead++) {
    let next = -1;
    let low = FAR;
    for (const { next: other, step } of nextTo(cost, node)) {
      const total = field[other]! + step + cost[other]!;
      if (total < low) [next, low] = [other, total];
    }
    if (next < 0) break;
    const spot = spotOf(next);
    if (best && !isStraight(ground, from, spot)) break;
    best = spot;
    node = next;
  }
  return best ?? to;
}
