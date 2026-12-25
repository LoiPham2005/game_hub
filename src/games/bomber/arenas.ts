/** Sân chơi: `#` là tường cứng, `.` là ô có thể đặt thùng. Sân đối xứng để bốn góc công bằng. */
export const COLS = 13;
export const ROWS = 11;
export const CELLS = COLS * ROWS;

export const ARENA_IDS = ["garden", "snow", "volcano"] as const;
export type ArenaId = (typeof ARENA_IDS)[number];

const LAYOUTS: Record<ArenaId, readonly string[]> = {
  garden: [
    ".............",
    ".#.#.#.#.#.#.",
    ".............",
    ".#.#.#.#.#.#.",
    ".............",
    ".#.#.#.#.#.#.",
    ".............",
    ".#.#.#.#.#.#.",
    ".............",
    ".#.#.#.#.#.#.",
    ".............",
  ],
  snow: [
    ".............",
    ".#.#..#..#.#.",
    ".............",
    ".#.##...##.#.",
    "......#......",
    ".##.#...#.##.",
    "......#......",
    ".#.##...##.#.",
    ".............",
    ".#.#..#..#.#.",
    ".............",
  ],
  volcano: [
    ".............",
    ".##.#.#.#.##.",
    ".#.........#.",
    "...#.###.#...",
    ".#.........#.",
    "...#.#.#.#...",
    ".#.........#.",
    "...#.###.#...",
    ".#.........#.",
    ".##.#.#.#.##.",
    ".............",
  ],
};

export const cellAt = (col: number, row: number) => row * COLS + col;
export const inside = (col: number, row: number) =>
  col >= 0 && col < COLS && row >= 0 && row < ROWS;

export const layoutOf = (arena: ArenaId): string => LAYOUTS[arena].join("");

/** Bốn góc; hai người thì đứng chéo nhau. */
export const SPAWNS = [
  [0, 0],
  [COLS - 1, ROWS - 1],
  [COLS - 1, 0],
  [0, ROWS - 1],
] as const;

/** Ô luôn trống quanh chỗ xuất phát, đủ để đặt quả bom đầu tiên rồi núp. */
export const isSpawnArea = (cell: number) => {
  const [col, row] = [cell % COLS, Math.floor(cell / COLS)];
  return SPAWNS.some(([x, y]) => Math.abs(col - x) + Math.abs(row - y) <= 2);
};

/** Thứ tự đá rơi lúc sân thu hẹp: xoắn ốc từ ngoài vào, bỏ qua tường có sẵn. */
function spiral(layout: string): number[] {
  const order: number[] = [];
  for (let ring = 0; ring <= Math.floor((ROWS - 1) / 2); ring++) {
    const [left, top, right, bottom] = [ring, ring, COLS - 1 - ring, ROWS - 1 - ring];
    for (let col = left; col <= right; col++) order.push(cellAt(col, top));
    for (let row = top + 1; row <= bottom; row++) order.push(cellAt(right, row));
    if (bottom > top) {
      for (let col = right - 1; col >= left; col--) order.push(cellAt(col, bottom));
    }
    if (right > left) for (let row = bottom - 1; row > top; row--) order.push(cellAt(left, row));
  }
  return order.filter((cell) => layout[cell] !== "#");
}

export const FALL_ORDER = Object.fromEntries(
  ARENA_IDS.map((arena) => [arena, spiral(layoutOf(arena))]),
) as Record<ArenaId, number[]>;

const FALL_RANK = Object.fromEntries(
  ARENA_IDS.map((arena) => {
    const ranks = new Array<number>(CELLS).fill(-1);
    FALL_ORDER[arena].forEach((cell, rank) => (ranks[cell] = rank));
    return [arena, ranks];
  }),
) as Record<ArenaId, number[]>;

/** Ô này rơi thứ mấy; -1 là tường có sẵn. */
export const fallRank = (arena: ArenaId, cell: number) => FALL_RANK[arena][cell]!;
