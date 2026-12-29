import { clamp } from "../shootout/world";

export const COLUMNS = 40;
export const ROWS = 28;
export const MAP_IDS = ["meadow", "desert", "snow"] as const;
export type MapId = (typeof MAP_IDS)[number];
export type Spot = { x: number; z: number };

/**
 * Nửa trên của sân, nửa dưới là nửa trên xoay 180 độ nên hai phe luôn công bằng.
 *
 * `#` gạch bắn vỡ được · `S` tường thép, đạn nảy lại · `R` đá hoặc cây to · `~` nước, đạn bay qua được ·
 * `=` cầu · `*` bụi rậm để nấp · `i` băng trơn · `B` thùng dầu · `s` chỗ xuất phát · `p` chỗ có quà.
 * Giữa hàng đầu là chỗ đặt căn cứ, để trống.
 */
const HALVES: Record<MapId, readonly string[]> = {
  meadow: [
    "................#......#................",
    "..s.............#......#.............s..",
    ".......RR.......#......#......***.......",
    ".......RR.......########......****......",
    "..##........s..............s...***..##..",
    "..##...####..................####...##..",
    "..##...#..#....SS......SS....#..#...##..",
    ".......#p.........####.........p#.......",
    "****...####.......#B.#.......####...****",
    "*****........**.............**.....*****",
    ".***...SS....***....p.....***....SS.***.",
    ".......SS.....##........##.......SS.....",
    "........................................",
    "~~~~~~~===~~~~~~~~====~~~~~~~~===~~~~~~~",
  ],
  desert: [
    "................#......#................",
    "...s............#......#............s...",
    "................#......#................",
    "....RRR...##....########....##...RRR....",
    "....RRR...##..s..........s..##...RRR....",
    "..........##................##..........",
    "..SS..........SSS..##..SSS..........SS..",
    "..S...p............##............p...S..",
    ".......####..B............B..####.......",
    ".......#.......RR......RR.......#.......",
    "###....#..*....RR..##..RR....*..#....###",
    "..........**.......##.......**..........",
    "....SS....***...p......p...***....SS....",
    "....S.....***......SS......***.....S....",
  ],
  snow: [
    "................#......#................",
    "..s.............#......#.............s..",
    "......****......#......#......****......",
    "......****......########......****......",
    "...........s................s...........",
    "..####..........RR....RR..........####..",
    "..#..#....SSS...RR....RR...SSS....#..#..",
    "..#p......S..........p.......S......p#..",
    "..####....S....iiiiiiiiii....S....####..",
    "..............iiiiiiiiiiii..............",
    ".B....##....iiiii.####.iiiii....##....B.",
    "......##...iiiii..#..#..iiiii...##......",
    "***.......iiiiii........iiiiii.......***",
    "****..RR..iiiiii...SS...iiiiii..RR..****",
  ],
};

export type Tile =
  "ground" | "brick" | "steel" | "rock" | "water" | "bridge" | "bush" | "ice" | "barrel";
const TILES: Record<string, Tile> = {
  "#": "brick",
  S: "steel",
  R: "rock",
  "~": "water",
  "=": "bridge",
  "*": "bush",
  i: "ice",
  B: "barrel",
};

/** Khối bắn vỡ được, theo thứ tự cố định: trạng thái ván chỉ cần nhớ khối thứ mấy đang vỡ. */
export type Crumble = { column: number; row: number; isBarrel: boolean };
export type Field = {
  tiles: readonly Tile[];
  crumbles: readonly Crumble[];
  /** Ô nào ứng với khối vỡ thứ mấy, -1 là không phải. */
  crumbleAt: readonly number[];
  spawns: readonly Spot[];
  pickups: readonly Spot[];
};

function build(half: readonly string[]): Field {
  const turned = half.map((line) => [...line].reverse().join("")).reverse();
  const cells = [...half, ...turned].join("");
  const tiles = [...cells].map((mark) => TILES[mark] ?? "ground");
  const crumbles: Crumble[] = [];
  const crumbleAt = tiles.map((tile, index) => {
    if (tile !== "brick" && tile !== "barrel") return -1;
    return (
      crumbles.push({
        column: index % COLUMNS,
        row: Math.floor(index / COLUMNS),
        isBarrel: tile === "barrel",
      }) - 1
    );
  });
  const find = (mark: string): Spot[] =>
    [...cells].flatMap((cell, index) =>
      cell === mark ? [{ x: (index % COLUMNS) + 0.5, z: Math.floor(index / COLUMNS) + 0.5 }] : [],
    );
  return { tiles, crumbles, crumbleAt, spawns: find("s"), pickups: find("p") };
}

export const FIELDS: Record<MapId, Field> = {
  meadow: build(HALVES.meadow),
  desert: build(HALVES.desert),
  snow: build(HALVES.snow),
};

/** Phe 0 giữ căn cứ phía dưới, phe 1 giữ phía trên. */
export const BASES: readonly [Spot, Spot] = [
  { x: COLUMNS / 2, z: ROWS - 1.7 },
  { x: COLUMNS / 2, z: 1.7 },
];
export const BASE_RADIUS = 1.2;

/** `broken[i]` là nhịp mà khối thứ i mọc lại; 0 là đang đứng. */
export type Ground = { map: MapId; broken: readonly number[] };

export function tileAt(map: MapId, x: number, z: number): Tile {
  const column = clamp(Math.floor(x), 0, COLUMNS - 1);
  const row = clamp(Math.floor(z), 0, ROWS - 1);
  return FIELDS[map].tiles[row * COLUMNS + column]!;
}

/** Ô này có chặn được gì không; ngoài sân coi như tường thép. */
export function blockAt({ map, broken }: Ground, column: number, row: number): Tile | null {
  if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) return "steel";
  const { tiles, crumbleAt } = FIELDS[map];
  const index = row * COLUMNS + column;
  const tile = tiles[index]!;
  if (tile === "brick" || tile === "barrel") return broken[crumbleAt[index]!] === 0 ? tile : null;
  return tile === "steel" || tile === "rock" || tile === "water" ? tile : null;
}

export const stopsShell = (tile: Tile | null) => tile !== null && tile !== "water";

/** Giữa hai điểm có gì chắn đường đạn: trống, chỉ có gạch, hay tường không phá được. */
export function lineBetween(ground: Ground, from: Spot, to: Spot): "clear" | "brick" | "wall" {
  const far = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.ceil(far / 0.25);
  let seen: "clear" | "brick" = "clear";
  for (let i = 1; i < steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const z = from.z + ((to.z - from.z) * i) / steps;
    const tile = blockAt(ground, Math.floor(x), Math.floor(z));
    if (tile === "brick" || tile === "barrel") seen = "brick";
    else if (stopsShell(tile)) return "wall";
  }
  return seen;
}
