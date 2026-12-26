/**
 * Bàn Cờ Tỷ Phú: 28 ô, đi theo chiều kim đồng hồ từ góc dưới bên phải.
 * Bốn góc ở 0, 7, 14, 21. Tiền tính bằng triệu đồng.
 */
export const GROUPS = [
  "north",
  "mekong",
  "highland",
  "central",
  "capitals",
  "resort",
  "wonder",
  "metro",
] as const;
export type Group = (typeof GROUPS)[number];

export const LAND_IDS = [
  "caoBang",
  "laoCai",
  "caMau",
  "canTho",
  "giaLai",
  "dakLak",
  "ngheAn",
  "quangTri",
  "ninhBinh",
  "hue",
  "lamDong",
  "khanhHoa",
  "daNang",
  "quangNinh",
  "haNoi",
  "hoChiMinh",
] as const;
export type LandId = (typeof LAND_IDS)[number];

export const STATION_IDS = ["gaHaNoi", "cangHaiPhong", "noiBai", "tanSonNhat"] as const;
export type StationId = (typeof STATION_IDS)[number];

export type LandTile = { kind: "land"; id: LandId; group: Group; price: number };
export type StationTile = { kind: "station"; id: StationId; price: number };
export type SpecialTile = {
  kind: "start" | "jail" | "festival" | "goToJail" | "chance" | "tax";
};
export type Tile = LandTile | StationTile | SpecialTile;
export type LotTile = LandTile | StationTile;

const land = (id: LandId, group: Group, price: number): LandTile => ({
  kind: "land",
  id,
  group,
  price,
});
const station = (id: StationId): StationTile => ({ kind: "station", id, price: 200 });

export const TILES: readonly Tile[] = [
  { kind: "start" },
  land("caoBang", "north", 60),
  { kind: "chance" },
  land("laoCai", "north", 80),
  station("gaHaNoi"),
  land("caMau", "mekong", 100),
  land("canTho", "mekong", 120),
  { kind: "jail" },
  land("giaLai", "highland", 140),
  { kind: "tax" },
  land("dakLak", "highland", 160),
  station("cangHaiPhong"),
  land("ngheAn", "central", 180),
  land("quangTri", "central", 200),
  { kind: "festival" },
  land("ninhBinh", "capitals", 220),
  { kind: "chance" },
  land("hue", "capitals", 240),
  station("noiBai"),
  land("lamDong", "resort", 260),
  land("khanhHoa", "resort", 280),
  { kind: "goToJail" },
  land("daNang", "wonder", 300),
  { kind: "chance" },
  land("quangNinh", "wonder", 320),
  station("tanSonNhat"),
  land("haNoi", "metro", 360),
  land("hoChiMinh", "metro", 400),
];

export const TILE_COUNT = TILES.length;
export const JAIL = TILES.findIndex((tile) => tile.kind === "jail");
export const FESTIVAL = TILES.findIndex((tile) => tile.kind === "festival");

/** Ô mua bán được, hoặc `null`. */
export function lotTile(index: number): LotTile | null {
  const tile = TILES[index];
  return tile && (tile.kind === "land" || tile.kind === "station") ? tile : null;
}

export const LOTS: readonly number[] = TILES.flatMap((_, index) => (lotTile(index) ? [index] : []));
export const STATIONS = LOTS.filter((index) => TILES[index]!.kind === "station");

export const tileOf = (id: LandId): number =>
  TILES.findIndex((tile) => tile.kind === "land" && tile.id === id);

/** Các ô cùng màu với ô này, kể cả chính nó. */
export function groupTiles(index: number): number[] {
  const tile = TILES[index]!;
  if (tile.kind !== "land") return [];
  return LOTS.filter((other) => {
    const candidate = TILES[other]!;
    return candidate.kind === "land" && candidate.group === tile.group;
  });
}
