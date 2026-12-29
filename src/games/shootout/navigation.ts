import { RADIUS, STEP_UP } from "./fighter";
import { ARENAS, barrelBlock, type MapId } from "./maps";
import { floorAt, type Block, type Point } from "./world";

/** Nhảy lên được bậc cao tối đa chừng này. */
const JUMP_UP = 1.15;
const FAR = 60_000;
const FIELDS_MAX = 500;

type Grid = {
  blocks: readonly Block[];
  columns: number;
  rows: number;
  left: number;
  top: number;
  heights: Float32Array;
};
const grids = new Map<MapId, Grid>();

function gridOf(map: MapId): Grid {
  const ready = grids.get(map);
  if (ready) return ready;
  const { halfX, halfZ, blocks: walls, barrels } = ARENAS[map];
  // Thùng xăng coi như luôn có đó: đi vòng thì lúc nào cũng an toàn.
  const blocks = [...walls, ...barrels.map(barrelBlock)];
  const [columns, rows] = [Math.floor(halfX * 2), Math.floor(halfZ * 2)];
  const [left, top] = [-columns / 2 + 0.5, -rows / 2 + 0.5];
  const heights = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      heights[row * columns + column] = floorAt(blocks, left + column, top + row, RADIUS, 99);
  const grid = { blocks, columns, rows, left, top, heights };
  grids.set(map, grid);
  return grid;
}

function cellAt({ columns, rows, left, top }: Grid, x: number, z: number): number {
  const column = Math.max(0, Math.min(columns - 1, Math.round(x - left)));
  const row = Math.max(0, Math.min(rows - 1, Math.round(z - top)));
  return row * columns + column;
}

const SIDES = [-1, 0, 1].flatMap((dx) =>
  [-1, 0, 1].flatMap((dz) => (dx === 0 && dz === 0 ? [] : [[dx, dz] as const])),
);

/** Giá đi từ ô này sang ô kề, `null` nếu không qua được. */
function costBetween(grid: Grid, from: number, height: number, dx: number, dz: number) {
  const { columns, rows, heights } = grid;
  const [column, row] = [(from % columns) + dx, Math.floor(from / columns) + dz];
  if (column < 0 || row < 0 || column >= columns || row >= rows) return null;
  const to = row * columns + column;
  const climb = heights[to]! - height;
  if (climb > JUMP_UP) return null;
  if (dx !== 0 && dz !== 0) {
    // Đi chéo thì hai ô hai bên cũng phải thoáng, không thì vướng góc.
    const limit = Math.max(height, heights[to]!) + 0.05;
    if (heights[from + dx]! > limit || heights[from + dz * columns]! > limit) return null;
    if (climb > STEP_UP) return null;
  }
  return { to, cost: (dx !== 0 && dz !== 0 ? 14 : 10) + (climb > STEP_UP ? 14 : 0) };
}

const fields = new Map<string, Uint16Array>();

/** Từ mọi ô tới một đích phải đi bao xa. Nhớ lại để cả bàn máy chơi dùng chung. */
function fieldTo(map: MapId, goal: number): Uint16Array {
  const key = `${map}:${goal}`;
  const ready = fields.get(key);
  if (ready) return ready;
  const grid = gridOf(map);
  const { heights, columns } = grid;
  const field = new Uint16Array(heights.length).fill(FAR);
  field[goal] = 0;
  let edge = [goal];
  while (edge.length > 0) {
    const next = new Set<number>();
    for (const to of edge)
      for (const [dx, dz] of SIDES) {
        // Tính ngược từ đích, nên hỏi giá đi từ ô kề về ô này.
        const [column, row] = [(to % columns) - dx, Math.floor(to / columns) - dz];
        if (column < 0 || row < 0 || column >= columns || row >= grid.rows) continue;
        const from = row * columns + column;
        const step = costBetween(grid, from, heights[from]!, dx, dz);
        if (!step || field[to]! + step.cost >= field[from]!) continue;
        field[from] = field[to]! + step.cost;
        next.add(from);
      }
    edge = [...next];
  }
  if (fields.size >= FIELDS_MAX) fields.delete(fields.keys().next().value!);
  fields.set(key, field);
  return field;
}

/** Quãng đường phải đi, tính bằng mét; `null` nếu không tới được. */
export function walkDistance(map: MapId, from: Point, to: { x: number; z: number }) {
  const grid = gridOf(map);
  const far = fieldTo(map, cellAt(grid, to.x, to.z))[cellAt(grid, from.x, from.z)]!;
  return far >= FAR ? null : far / 10;
}

/** Đi thẳng một mạch tới đó được không, không phải nhảy hay vòng. */
function isStraight({ blocks }: Grid, from: Point, x: number, z: number): boolean {
  const far = Math.hypot(x - from.x, z - from.z);
  let height = from.y;
  for (let gone = 0.35; gone < far; gone += 0.35) {
    const [px, pz] = [from.x + ((x - from.x) * gone) / far, from.z + ((z - from.z) * gone) / far];
    const floor = floorAt(blocks, px, pz, RADIUS + 0.05, 99);
    if (Math.abs(floor - height) > STEP_UP) return false;
    height = floor;
  }
  return true;
}

/** Điểm nên chạy tới ngay lúc này để đến đích, kèm có phải nhảy hay không. */
export function wayTo(map: MapId, from: Point, to: { x: number; z: number }) {
  const grid = gridOf(map);
  const { columns, left, top, heights } = grid;
  const field = fieldTo(map, cellAt(grid, to.x, to.z));
  let cell = cellAt(grid, from.x, from.z);
  let height = from.y;
  let best: { x: number; z: number; jump: boolean } | null = null;
  for (let ahead = 0; ahead < 6 && field[cell]! > 0; ahead++) {
    let next: number | null = null;
    let low = FAR;
    for (const [dx, dz] of SIDES) {
      const step = costBetween(grid, cell, height, dx, dz);
      if (!step || field[step.to]! + step.cost >= low) continue;
      [next, low] = [step.to, field[step.to]! + step.cost];
    }
    if (next === null) break;
    const x = left + (next % columns);
    const z = top + Math.floor(next / columns);
    if (best && !isStraight(grid, from, x, z)) break;
    best = { x, z, jump: heights[next]! - from.y > STEP_UP };
    if (best.jump) break;
    [cell, height] = [next, heights[next]!];
  }
  return best ?? { x: to.x, z: to.z, jump: false };
}

/** Bước sang phía này có vướng tường không. */
export function isBlocked(map: MapId, from: Point, dx: number, dz: number): boolean {
  const { blocks } = gridOf(map);
  return floorAt(blocks, from.x + dx, from.z + dz, RADIUS, 99) > from.y + STEP_UP;
}
