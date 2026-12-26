import { randomInt, shuffle } from "../rng";
import type { Rng } from "../types";

export const WIDTH = 1800;
export const HEIGHT = 1000;
/** Mép đất lưu thành từng điểm cách nhau chừng này, ở giữa thì nối thẳng. */
export const SAMPLE = 10;

export const MAP_IDS = ["terrace", "islands", "moon"] as const;
export type MapId = (typeof MAP_IDS)[number];

/** Một khối đất: mặt trên và mặt dưới theo từng cột, bắt đầu từ cột `from`. Trục y hướng xuống. */
export type Layer = { from: number; top: number[]; bottom: number[] };

type MapRules = {
  gravity: number;
  /** Tốc độ đạn khi kéo hết cỡ. */
  maxSpeed: number;
  /** Gió mạnh nhất về mỗi phía; 0 là không bao giờ có gió. */
  maxWind: number;
  waterline: number;
  /** Sức hất văng so với mức thường. */
  push: number;
};

export const MAPS: Record<MapId, MapRules> = {
  terrace: { gravity: 420, maxSpeed: 900, maxWind: 7, waterline: 962, push: 1 },
  islands: { gravity: 420, maxSpeed: 900, maxWind: 9, waterline: 940, push: 0.55 },
  moon: { gravity: 230, maxSpeed: 660, maxWind: 0, waterline: 962, push: 0.8 },
};

/** Đi bộ chỉ tới sát mép sân chừng này; ngoài đó là vách đổ xuống nước. */
export const CLIFF = 50;

const COLUMNS = WIDTH / SAMPLE + 1;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Đường lượn ngẫu nhiên quanh 0, cao nhất cỡ 1. */
function wave(rng: Rng, lengths: readonly number[]): (x: number) => number {
  const parts = lengths.map((length, index) => ({
    length,
    phase: rng() * Math.PI * 2,
    weight: 1 / (index + 1),
  }));
  const total = parts.reduce((sum, { weight }) => sum + weight, 0);
  return (x) =>
    parts.reduce(
      (sum, { length, phase, weight }) =>
        sum + Math.sin((x / length) * Math.PI * 2 + phase) * weight,
      0,
    ) / total;
}

/** Hai đầu sân sạt xuống thành vách, để sân trông như một hòn đảo chứ không bị cắt ngang. */
function withCliffs(top: readonly number[]): number[] {
  return top.map((y, column) => {
    const x = column * SAMPLE;
    const beyond = Math.max(0, CLIFF - Math.min(x, WIDTH - x)) / CLIFF;
    return Math.round(Math.min(HEIGHT, y + beyond ** 2.2 * 620));
  });
}

/** Ruộng bậc thang: triền đồi cắt thành từng bậc phẳng, nối nhau bằng bờ dốc đi lên được. */
function terrace(rng: Rng): Layer[] {
  const hills = wave(rng, [1500, 760, 410]);
  const step = 46;
  const top = Array.from({ length: COLUMNS }, (_, column) => {
    const raw = 610 - hills(column * SAMPLE) * 230;
    const level = Math.floor(raw / step);
    const part = raw / step - level;
    // Phần lớn bậc là mặt phẳng, chỉ đoạn cuối mới dốc.
    return Math.round((level + smooth(clamp((part - 0.55) / 0.45, 0, 1))) * step);
  });
  return [{ from: 0, top: withCliffs(top), bottom: top.map(() => HEIGHT) }];
}

function island(rng: Rng, center: number, half: number, surface: number, depth: number): Layer {
  const from = Math.max(0, Math.round((center - half) / SAMPLE));
  const to = Math.min(COLUMNS - 1, Math.round((center + half) / SAMPLE));
  const bumps = wave(rng, [230, 90]);
  const roots = wave(rng, [130, 48]);
  const layer: Layer = { from, top: [], bottom: [] };
  for (let column = from; column <= to; column++) {
    const x = column * SAMPLE;
    const side = clamp(Math.abs(x - center) / half, 0, 1);
    const edge = Math.sqrt(1 - side ** 4);
    const y = surface + bumps(x) * 16 + (1 - edge) * 26;
    layer.top.push(Math.round(y));
    layer.bottom.push(Math.round(y + 14 + edge * (1 - side * 0.75) * (depth + roots(x) * 34)));
  }
  return layer;
}

/** Đảo nổi trên mặt biển: rơi khỏi đảo là xuống nước. */
function islands(rng: Rng): Layer[] {
  const spots = [
    { x: 180, half: 165 },
    { x: 545, half: 150 },
    { x: 900, half: 175 },
    { x: 1255, half: 150 },
    { x: 1620, half: 165 },
  ];
  const levels = shuffle([480, 550, 600, 650, 690], rng);
  const main = spots.map(({ x, half }, index) =>
    island(rng, x + (rng() - 0.5) * 30, half, levels[index]!, 195),
  );
  // Vài tảng nhỏ lơ lửng phía trên làm vật cản, không ai đứng sẵn ở đó.
  const rocks = [360, 720, 1080, 1440]
    .filter(() => rng() < 0.45)
    .map((x) => island(rng, x, 46 + randomInt(rng, 22), 330 + randomInt(rng, 130), 42));
  return [...main, ...rocks];
}

/** Cung trăng: mặt đất đầy hố, hai tảng đá trôi. Trọng lực yếu, không có gió. */
function moon(rng: Rng): Layer[] {
  const hills = wave(rng, [1300, 520, 240]);
  const top = Array.from({ length: COLUMNS }, (_, column) => 700 - hills(column * SAMPLE) * 190);
  for (let index = 0; index < 7; index++) {
    const center = 90 + rng() * (WIDTH - 180);
    const radius = 60 + rng() * 80;
    top.forEach((_, column) => {
      const away = Math.abs(column * SAMPLE - center) / radius;
      if (away < 1) top[column]! += (1 - away ** 2) * radius * 0.42;
      else if (away < 1.35) top[column]! -= (1.35 - away) * radius * 0.3;
    });
  }
  const ground = withCliffs(top.map((y) => clamp(y - 50, 380, 810)));
  const rocks = [470 + rng() * 160, 1180 + rng() * 160].map((x) =>
    island(rng, x, 78 + randomInt(rng, 34), 300 + randomInt(rng, 80), 62),
  );
  return [{ from: 0, top: ground, bottom: ground.map(() => HEIGHT) }, ...rocks];
}

const MAKERS: Record<MapId, (rng: Rng) => Layer[]> = { terrace, islands, moon };

export const makeLayers = (map: MapId, rng: Rng): Layer[] => MAKERS[map](rng);

/** Hoành độ xuất phát theo số người, cách đều nhau và xáo ghế để không ai luôn được chỗ tốt. */
export function spawnColumns(map: MapId, playerCount: number, rng: Rng): number[] {
  const spots =
    map === "islands"
      ? { 2: [545, 1255], 3: [180, 900, 1620], 4: [180, 545, 1255, 1620] }[playerCount]!
      : Array.from(
          { length: playerCount },
          (_, index) => 210 + ((WIDTH - 420) * index) / (playerCount - 1),
        );
  const jitter = map === "islands" ? 40 : 120;
  return shuffle(spots, rng).map((x) => Math.round(x + (rng() - 0.5) * jitter));
}
