import type { LandId } from "@/games/tycoon/board";

/** Bàn vẽ trong khung 1000 × 1000: góc 170, ô cạnh rộng 110. */
export const BOARD = 1000;
export const CORNER = 170;
const SIDE = 110;
/** Bề dày dải màu ở mép trong của ô, cũng là chỗ nhà mọc lên. */
export const BAND = 30;

export type Box = { x: number; y: number; w: number; h: number };
/** 0 dưới, 1 trái, 2 trên, 3 phải. */
export const sideOf = (index: number): number => Math.floor(index / 7);
export const isCorner = (index: number): boolean => index % 7 === 0;

export function tileBox(index: number): Box {
  const side = sideOf(index);
  const step = index % 7;
  const far = BOARD - CORNER;
  if (step === 0) {
    const [x, y] = [
      [far, far],
      [0, far],
      [0, 0],
      [far, 0],
    ][side]!;
    return { x: x!, y: y!, w: CORNER, h: CORNER };
  }
  const back = far - SIDE * step;
  const forth = CORNER + SIDE * (step - 1);
  if (side === 0) return { x: back, y: far, w: SIDE, h: CORNER };
  if (side === 1) return { x: 0, y: back, w: CORNER, h: SIDE };
  if (side === 2) return { x: forth, y: 0, w: SIDE, h: CORNER };
  return { x: far, y: forth, w: CORNER, h: SIDE };
}

export function tileCenter(index: number): [number, number] {
  const { x, y, w, h } = tileBox(index);
  return [x + w / 2, y + h / 2];
}

/** Chỗ quân đứng: trên phần tranh để không che tên ô; nhiều quân thì xếp 2 × 2. */
export function tokenPoint(index: number, order: number, count: number): [number, number] {
  const { x, y, w, h } = tileBox(index);
  const side = sideOf(index);
  const corner = isCorner(index);
  // Tâm phần tranh, sau khi trừ dải màu ở mép trong.
  const middle = x + w / 2 + (corner || side % 2 === 0 ? 0 : (BAND / 2) * (side === 1 ? -1 : 1));
  const top = y + (corner ? 52 : side === 0 ? BAND + 26 : side === 2 ? 28 : 24);
  if (count === 1) return [middle, top];
  const row = order < 2 ? 0 : Math.min(48, h - 76);
  return [middle + (order % 2 === 0 ? -25 : 25), top + row];
}

/** Kinh độ, vĩ độ → toạ độ trên bàn. */
const project = (lon: number, lat: number): [number, number] => [
  Math.round(212 + (lon - 102) * 35.5),
  Math.round(196 + (23.5 - lat) * 37),
];

const OUTLINE: [number, number][] = [
  [102.15, 22.4],
  [102.5, 22.75],
  [103, 22.48],
  [103.5, 22.75],
  [103.97, 22.5],
  [104.4, 22.75],
  [104.85, 22.9],
  [105.3, 23.35],
  [105.9, 22.95],
  [106.7, 22.85],
  [106.55, 22.35],
  [106.72, 22],
  [107.35, 21.65],
  [108, 21.52],
  [107.45, 21.2],
  [107.05, 20.9],
  [106.72, 20.6],
  [106.55, 20.2],
  [106, 19.92],
  [105.82, 19.5],
  [105.65, 18.95],
  [105.85, 18.55],
  [106.45, 18.1],
  [106.5, 17.75],
  [106.7, 17.4],
  [107.2, 16.92],
  [107.85, 16.45],
  [108.3, 16.1],
  [108.7, 15.45],
  [108.98, 15.15],
  [109.08, 14.6],
  [109.28, 13.75],
  [109.45, 12.85],
  [109.25, 12.2],
  [109.2, 11.7],
  [108.98, 11.35],
  [108.1, 10.9],
  [107.1, 10.35],
  [106.75, 10.2],
  [106.65, 9.75],
  [106.2, 9.35],
  [105.5, 9.05],
  [104.75, 8.6],
  [104.85, 9.5],
  [105.05, 9.95],
  [104.45, 10.4],
  [105.1, 10.95],
  [105.8, 10.95],
  [106.15, 11.1],
  [105.85, 11.55],
  [106.45, 11.7],
  [107.05, 12.05],
  [107.55, 12.4],
  [107.5, 13.1],
  [107.45, 13.8],
  [107.35, 14.4],
  [107.58, 14.9],
  [107.45, 15.4],
  [107.2, 15.9],
  [106.7, 16.4],
  [106.6, 16.95],
  [105.95, 17.35],
  [105.6, 17.85],
  [105.15, 18.4],
  [104.5, 18.85],
  [103.9, 19.3],
  [104.5, 19.65],
  [104.85, 19.95],
  [104.4, 20.4],
  [104, 20.85],
  [103.3, 20.8],
  [102.9, 21.3],
  [102.95, 21.7],
  [102.5, 22],
];
export const VIETNAM = `M${OUTLINE.map(([lon, lat]) => project(lon, lat).join(" ")).join("L")}Z`;

export const PINS: Record<LandId, [number, number]> = {
  caoBang: project(106.2, 22.6),
  laoCai: project(103.95, 22.2),
  caMau: project(105.05, 9.05),
  canTho: project(105.7, 9.95),
  giaLai: project(108.05, 14),
  dakLak: project(108.15, 12.85),
  ngheAn: project(105.1, 19.05),
  quangTri: project(106.85, 16.95),
  ninhBinh: project(105.75, 20.2),
  hue: project(107.5, 16.3),
  lamDong: project(108.1, 11.65),
  khanhHoa: project(109, 12.25),
  daNang: project(108.15, 15.7),
  quangNinh: project(107.25, 21.35),
  haNoi: project(105.6, 21.1),
  hoChiMinh: project(106.65, 10.9),
};

export const PARACEL = project(112, 16.4);
export const SPRATLY = project(113.6, 10.2);
/** Đảo nhỏ trong mỗi quần đảo, tính từ tâm. */
export const ISLETS: [number, number, number][] = [
  [-22, -4, 4],
  [-8, 7, 3],
  [2, -9, 3],
  [14, 3, 4],
  [25, -6, 3],
];
export const PHU_QUOC = project(103.95, 10.2);
export const CON_DAO = project(106.65, 8.75);
