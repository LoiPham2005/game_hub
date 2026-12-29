import type { Block, Look } from "./world";

export const MAP_IDS = ["harbor", "oldtown", "rooftop"] as const;
export type MapId = (typeof MAP_IDS)[number];

export type PickupKind =
  "smg" | "shotgun" | "sniper" | "rocket" | "medkit" | "armor" | "grenades" | "power";
export type Spot = { x: number; z: number };
export type Arena = {
  /** Nửa bề dài theo x và theo z, tính tới mặt trong của tường bao. */
  halfX: number;
  halfZ: number;
  blocks: readonly Block[];
  spawns: readonly Spot[];
  pickups: readonly (Spot & { kind: PickupKind })[];
  barrels: readonly Spot[];
};

const block = (
  look: Look,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone = 0,
): Block => ({ look, x, z, w, d, h, tone });

/** Bậc thang đi lên theo một hướng, tới bậc cuối là cao `h`. */
function stairs(x: number, z: number, dx: number, dz: number, h: number, width = 2): Block[] {
  const count = Math.ceil(h / 0.4);
  return Array.from({ length: count }, (_, index) =>
    block(
      "step",
      x + dx * index * 0.55,
      z + dz * index * 0.55,
      dx === 0 ? width : 0.56,
      dz === 0 ? width : 0.56,
      (h * (index + 1)) / count,
    ),
  );
}

/** Sân đối xứng qua tâm, nên hai đầu công bằng như nhau. */
const mirror = <T extends Spot>(items: readonly T[]): T[] =>
  items.flatMap((item) => [item, { ...item, x: -item.x, z: -item.z }]);

const WALL = 1;
const fence = (halfX: number, halfZ: number, h: number): Block[] => [
  block("wall", 0, -halfZ - WALL / 2, halfX * 2 + WALL * 2, WALL, h),
  block("wall", 0, halfZ + WALL / 2, halfX * 2 + WALL * 2, WALL, h),
  block("wall", -halfX - WALL / 2, 0, WALL, halfZ * 2, h),
  block("wall", halfX + WALL / 2, 0, WALL, halfZ * 2, h),
];

const harbor: Arena = {
  halfX: 22,
  halfZ: 17,
  blocks: [
    ...fence(22, 17, 3.4),
    // Bệ cẩu giữa bến: lên bằng hai cầu thang, trên có súng phóng lựu.
    block("stone", 0, 0, 5, 5, 1.6),
    ...stairs(-4.15, 0, 1, 0, 1.6),
    ...stairs(4.15, 0, -1, 0, 1.6),
    ...mirror([
      block("sandbag", 0, 2.2, 3.2, 0.5, 2.45),
      block("container", -8.5, -7, 6.2, 2.5, 2.6, 0),
      block("container", -8.5, -9.6, 6.2, 2.5, 5.2, 1),
      block("crate", -13.6, -7, 1.2, 1.2, 1),
      block("crate", -12.4, -7, 1.2, 1.2, 1.8),
      block("container", 3.6, -8.6, 2.5, 6.2, 2.6, 2),
      block("crate", 1.5, -10.4, 1.2, 1.2, 1.1),
      block("crate", 1.5, -9.1, 1.2, 1.2, 1.8),
      block("container", 11.5, -3.2, 6.2, 2.5, 2.6, 3),
      block("container", 16.6, -10, 2.5, 6.2, 5.2, 4),
      block("crate", 14.6, -8, 1.3, 1.3, 1.1),
      block("barrier", 9, -11.6, 3.2, 0.6, 1.05),
      block("barrier", -4.2, -13.4, 0.6, 2.8, 1.05),
      block("barrier", -13.4, -1.4, 0.6, 3.2, 1.05),
      block("sandbag", -7.4, -2.6, 2.6, 0.7, 1),
      block("crate", 18.8, -1.2, 1.4, 1.4, 1.1),
      block("crate", 18.8, 0.4, 1.4, 1.4, 1.1),
      block("container", -17.8, -4.6, 2.5, 6.2, 2.6, 5),
      block("crate", -16, -13.4, 1.6, 1.6, 1.1),
    ]),
  ],
  spawns: mirror([
    { x: -18.4, z: -13.6 },
    { x: 0, z: -13.4 },
    { x: 20, z: -15 },
    { x: -20.4, z: 0.4 },
    { x: 12.6, z: -8 },
    { x: -12.8, z: -10 },
  ]),
  pickups: [
    { kind: "rocket", x: 0, z: 0 },
    ...mirror([
      { kind: "shotgun" as const, x: 7.4, z: -6.6 },
      { kind: "sniper" as const, x: -8.5, z: -7 },
      { kind: "smg" as const, x: -19.6, z: -10 },
      { kind: "medkit" as const, x: 14.4, z: -14.6 },
      { kind: "armor" as const, x: -6, z: 0.8 },
      { kind: "grenades" as const, x: 6.4, z: -14.8 },
    ]),
    { kind: "power", x: 0, z: 5.4 },
  ],
  barrels: mirror([
    { x: -11, z: -4.8 },
    { x: 6.4, z: -10.4 },
    { x: 15, z: -4.9 },
    { x: -14.6, z: -14.6 },
  ]),
};

const oldtown: Arena = {
  halfX: 21,
  halfZ: 18,
  blocks: [
    ...fence(21, 18, 4.2),
    block("well", 0, 0, 2.4, 2.4, 1.1),
    ...mirror([
      block("house", -9, -8.4, 6, 5, 4.6, 0),
      block("house", 7.4, -11, 5, 4.6, 5.2, 1),
      block("house", 16.6, -4.6, 4.4, 5.4, 4.8, 2),
      // Hiên cao trước nhà: đứng trên bắn xuống quảng trường.
      block("stone", -2.2, -8, 3.6, 4.2, 1.6),
      ...stairs(-2.2, -4.3, 0, -1, 1.6, 2.6),
      block("stone", -2.2, -9.9, 3.6, 0.4, 2.6),
      block("stall", 5.6, -4.6, 3, 1.2, 1.05, 0),
      block("stall", 11.2, -7.4, 1.2, 3, 1.05, 1),
      block("stall", -6.2, -2.6, 1.2, 2.8, 1.05, 2),
      block("planter", -13.6, -3.4, 1.6, 1.6, 0.8),
      block("planter", 3.4, -14.4, 1.6, 1.6, 0.8),
      block("stone", -14.8, -12.8, 0.6, 5, 2.4),
      block("stone", -17.4, -6.4, 4, 0.6, 2.4),
      block("crate", -12.9, -13, 1.2, 1.2, 1.1),
      block("crate", 12.2, -14.4, 1.4, 1.4, 1.1),
      block("crate", 13.6, -14.4, 1.4, 1.4, 1.8),
    ]),
  ],
  spawns: mirror([
    { x: -17.4, z: -14.6 },
    { x: 0.4, z: -14.6 },
    { x: 17.4, z: -14.6 },
    { x: -17.6, z: -2 },
    { x: 11, z: -1.4 },
    { x: -10, z: -13.6 },
  ]),
  pickups: [
    { kind: "power", x: 0, z: -2.8 },
    { kind: "rocket", x: 0, z: 2.8 },
    ...mirror([
      { kind: "sniper" as const, x: -2.2, z: -8 },
      { kind: "shotgun" as const, x: 9, z: -4.4 },
      { kind: "smg" as const, x: -17.6, z: -10 },
      { kind: "medkit" as const, x: 16.6, z: -10.4 },
      { kind: "armor" as const, x: -10, z: -4.4 },
      { kind: "grenades" as const, x: 4, z: -11 },
    ]),
  ],
  barrels: mirror([
    { x: -5, z: -12.4 },
    { x: 13.4, z: -2 },
    { x: 9.8, z: -15 },
    { x: -16, z: -1 },
  ]),
};

const rooftop: Arena = {
  halfX: 20,
  halfZ: 16,
  blocks: [
    ...fence(20, 16, 1.3),
    // Sân đậu trực thăng nhô cao ở giữa.
    block("stone", 0, 0, 8, 8, 0.8),
    ...stairs(-4.8, 0, 1, 0, 0.8, 3),
    ...stairs(4.8, 0, -1, 0, 0.8, 3),
    ...mirror([
      block("barrier", 0, -3, 3.4, 0.5, 1.8),
      block("cooler", -9.6, -5, 2.6, 2.6, 1.7, 0),
      block("cooler", -9.6, -8.2, 2.6, 2.6, 1.7, 1),
      block("crate", -7.6, -8.4, 1.2, 1.2, 0.9),
      block("tank", 9.4, -9.4, 4, 4, 4.4),
      block("house", 15.6, -4.4, 4.6, 4.4, 3.4, 0),
      block("billboard", 1.4, -10.6, 6.4, 0.7, 4.2, 0),
      block("billboard", -15.4, -11, 0.7, 5, 4.2, 1),
      block("barrier", 9.6, -4, 0.6, 3, 1.05),
      block("barrier", -4.4, -7.4, 2.8, 0.6, 1.05),
      block("cooler", 15.6, -12.4, 2.6, 2.6, 1.7, 1),
      block("crate", 13.6, -12, 1.2, 1.2, 0.9),
      block("planter", -14.6, -1.8, 1.4, 4, 0.8),
      block("crate", -17.8, -6, 1.4, 1.4, 1.1),
      block("crate", 5.4, -13.8, 1.4, 1.4, 1.1),
    ]),
  ],
  spawns: mirror([
    { x: -16.6, z: -12.4 },
    { x: 0.6, z: -12.4 },
    { x: 18.4, z: -14.6 },
    { x: -16.6, z: -2 },
    { x: 12.4, z: -6.6 },
    { x: -12.4, z: -12.6 },
  ]),
  pickups: [
    { kind: "rocket", x: 0, z: 0 },
    ...mirror([
      { kind: "sniper" as const, x: 15.6, z: -12.4 },
      { kind: "shotgun" as const, x: -6.6, z: -5 },
      { kind: "smg" as const, x: -13, z: -7 },
      { kind: "medkit" as const, x: 10, z: -13.6 },
      { kind: "armor" as const, x: 6.6, z: -6.4 },
      { kind: "grenades" as const, x: -17.6, z: -9.6 },
    ]),
    { kind: "power", x: 0, z: 12.6 },
  ],
  barrels: mirror([
    { x: -7.4, z: -12.6 },
    { x: 12.4, z: -2 },
    { x: 4.8, z: -8.8 },
    { x: -12.2, z: -3.4 },
  ]),
};

export const ARENAS: Record<MapId, Arena> = { harbor, oldtown, rooftop };

const BARREL_SIZE = 0.8;
export const BARREL_HEIGHT = 1.1;
export const barrelBlock = ({ x, z }: Spot): Block =>
  block("crate", x, z, BARREL_SIZE, BARREL_SIZE, BARREL_HEIGHT);
