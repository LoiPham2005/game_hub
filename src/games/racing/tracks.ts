/**
 * Đường đua là một đường cong khép kín đi qua các mốc bên dưới, chia sẵn thành những điểm cách đều
 * nhau. Luật, máy lái và cảnh 3D đều đọc chung bộ điểm này nên xe chạy đúng trên mặt đường đang thấy.
 */
export const TRACK_IDS = ["bay", "highland", "city"] as const;
export type TrackId = (typeof TRACK_IDS)[number];

/** Nửa bề rộng mặt đường và lề, tính bằng mét. Hết lề là rào chắn. */
export const HALF_ROAD = 7;
export const SHOULDER = 3.5;
/** Tâm xe không ra quá mốc này. */
export const WALL = HALF_ROAD + SHOULDER - 1;
export const LAPS = 3;
/** Vạch xuất phát nằm ở mét 0; hàng xe đầu đứng sau vạch chừng này. */
const GRID_START = 6;
const GRID_GAP = 5;

/** [x, z, độ cao] */
type Anchor = [number, number, number];
type TrackPlan = {
  anchors: Anchor[];
  /** Tấm tăng tốc: [phần đường đã đi 0..1, lệch ngang]. */
  pads: [number, number][];
  /** Hàng hộp quà, theo phần đường đã đi. */
  boxes: number[];
};

const PLANS: Record<TrackId, TrackPlan> = {
  // Đường ven vịnh: cua rộng, có cầu bắc qua nước.
  bay: {
    anchors: [
      [-20, -112, 2],
      [40, -116, 2],
      [98, -104, 3],
      [134, -62, 5],
      [122, -16, 7],
      [84, 10, 8],
      [78, 48, 6],
      [104, 86, 3],
      [84, 124, 2],
      [34, 128, 3],
      [-6, 100, 6],
      [-44, 78, 9],
      [-92, 92, 7],
      [-134, 66, 4],
      [-138, 14, 2],
      [-104, -20, 2],
      [-100, -62, 2],
      [-72, -100, 2],
    ],
    pads: [
      [0.03, 3.5],
      [0.25, -3.5],
      [0.55, 0],
    ],
    boxes: [0.1, 0.36, 0.6, 0.86],
  },
  // Đèo Đà Lạt: cua chữ S nối nhau, lên xuống nhiều.
  highland: {
    anchors: [
      [0, -120, 4],
      [56, -122, 5],
      [104, -96, 8],
      [104, -50, 13],
      [62, -32, 17],
      [52, 4, 19],
      [92, 30, 17],
      [130, 58, 13],
      [116, 104, 10],
      [66, 112, 12],
      [34, 78, 16],
      [2, 50, 20],
      [-32, 72, 18],
      [-52, 112, 13],
      [-102, 116, 9],
      [-128, 76, 8],
      [-104, 36, 10],
      [-74, 4, 12],
      [-94, -28, 9],
      [-120, -70, 6],
      [-92, -108, 4],
      [-48, -118, 4],
    ],
    pads: [
      [0.03, -3.5],
      [0.27, 3],
      [0.93, 0],
    ],
    boxes: [0.12, 0.33, 0.56, 0.8],
  },
  // Phố Sài Gòn về đêm: đường thẳng dài, cua vuông góc.
  city: {
    anchors: [
      [-30, -110, 0],
      [30, -110, 0],
      [90, -110, 0],
      [126, -98, 0],
      [136, -62, 0],
      [136, -14, 0],
      [122, 18, 1],
      [86, 26, 2],
      [48, 32, 4],
      [36, 66, 6],
      [40, 98, 6],
      [18, 124, 5],
      [-26, 126, 3],
      [-74, 126, 1],
      [-112, 112, 0],
      [-122, 74, 0],
      [-104, 42, 0],
      [-62, 32, 0],
      [-46, 2, 0],
      [-64, -28, 0],
      [-108, -36, 0],
      [-128, -66, 0],
      [-112, -100, 0],
      [-78, -110, 0],
    ],
    pads: [
      [0.05, 3.5],
      [0.2, -3],
      [0.5, 0],
    ],
    boxes: [0.14, 0.37, 0.62, 0.83],
  },
};

export type Point = { x: number; z: number };
export type Pad = Point & { s: number; lateral: number; heading: number };

export type Track = {
  id: TrackId;
  length: number;
  /** Số điểm và khoảng cách giữa hai điểm liền nhau. */
  count: number;
  step: number;
  x: Float64Array;
  z: Float64Array;
  y: Float64Array;
  /** Hướng đi tại mỗi điểm. */
  tx: Float64Array;
  tz: Float64Array;
  /** Độ cong, dương là cua sang phải. */
  curve: Float64Array;
  pads: Pad[];
  boxes: Point[];
  /** Hộp thứ i nằm ở hàng `boxSpots[i / 4]`, làn `boxLanes[i % 4]`. */
  boxSpots: number[];
  boxLanes: readonly number[];
};

/** Vị trí so với đường: đã đi bao xa từ vạch, lệch ngang bao nhiêu (dương là bên phải). */
export type Spot = { s: number; lateral: number; tx: number; tz: number };

const BOX_LANES = [-4.8, -1.6, 1.6, 4.8] as const;
const TARGET_STEP = 2;
const FINE = 40;
/** Các mốc vẽ trên khổ nhỏ cho dễ nhìn, dựng đường thì phóng lên. */
const SCALE = 1.14;
const SMOOTH = { passes: 3, reach: 6 } as const;

function spline(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  );
}

/** Trung bình với các điểm kế bên: gọt những chỗ cua quá gắt so với bề rộng đường. */
function soften(points: Anchor[]): Anchor[] {
  const { reach } = SMOOTH;
  return points.map((_, index) => {
    const sum: Anchor = [0, 0, 0];
    for (let offset = -reach; offset <= reach; offset++) {
      const point = points[(index + offset + points.length) % points.length]!;
      for (const axis of [0, 1, 2] as const) sum[axis] += point[axis];
    }
    return sum.map((value) => value / (2 * reach + 1)) as Anchor;
  });
}

function build(id: TrackId): Track {
  const { anchors, pads, boxes } = PLANS[id];
  let fine: Anchor[] = [];
  anchors.forEach((_, index) => {
    const pick = (offset: number) => anchors[(index + offset + anchors.length) % anchors.length]!;
    const [a, b, c, d] = [pick(-1), pick(0), pick(1), pick(2)];
    for (let i = 0; i < FINE; i++) {
      const at = (axis: 0 | 1 | 2) => spline(a[axis], b[axis], c[axis], d[axis], i / FINE);
      fine.push([at(0) * SCALE, at(1) * SCALE, at(2)]);
    }
  });
  for (let pass = 0; pass < SMOOTH.passes; pass++) fine = soften(fine);
  const lengths = fine.map((p, i) => {
    const next = fine[(i + 1) % fine.length]!;
    return Math.hypot(next[0] - p[0], next[1] - p[1]);
  });
  const length = lengths.reduce((sum, value) => sum + value, 0);
  const count = Math.round(length / TARGET_STEP);
  const step = length / count;

  const make = () => new Float64Array(count);
  const [x, z, y, tx, tz, curve] = [make(), make(), make(), make(), make(), make()];
  let segment = 0;
  let passed = 0;
  for (let i = 0; i < count; i++) {
    while (passed + lengths[segment]! < i * step) passed += lengths[segment++]!;
    const t = (i * step - passed) / lengths[segment]!;
    const [from, to] = [fine[segment]!, fine[(segment + 1) % fine.length]!];
    x[i] = from[0] + (to[0] - from[0]) * t;
    z[i] = from[1] + (to[1] - from[1]) * t;
    y[i] = from[2] + (to[2] - from[2]) * t;
  }
  for (let i = 0; i < count; i++) {
    const [before, after] = [(i - 1 + count) % count, (i + 1) % count];
    const [dx, dz] = [x[after]! - x[before]!, z[after]! - z[before]!];
    const size = Math.hypot(dx, dz);
    tx[i] = dx / size;
    tz[i] = dz / size;
  }
  for (let i = 0; i < count; i++) {
    const [before, after] = [(i - 2 + count) % count, (i + 2) % count];
    const cross = tz[before]! * tx[after]! - tx[before]! * tz[after]!;
    curve[i] = -Math.asin(Math.max(-1, Math.min(1, cross))) / (4 * step);
  }

  const track: Track = {
    id,
    length,
    count,
    step,
    x,
    z,
    y,
    tx,
    tz,
    curve,
    pads: [],
    boxes: [],
    boxSpots: boxes.map((part) => part * length),
    boxLanes: BOX_LANES,
  };
  track.pads = pads.map(([part, lateral]) => {
    const s = part * length;
    const { tx: dx, tz: dz } = directionAt(track, s);
    return { ...pointAt(track, s, lateral), s, lateral, heading: Math.atan2(dx, dz) };
  });
  track.boxes = track.boxSpots.flatMap((s) =>
    BOX_LANES.map((lateral) => pointAt(track, s, lateral)),
  );
  return track;
}

const built = new Map<TrackId, Track>();
export function trackOf(id: TrackId): Track {
  let track = built.get(id);
  if (!track) built.set(id, (track = build(id)));
  return track;
}

function indexAt({ count, step }: Track, s: number): [number, number, number] {
  const at = s / step;
  const floor = Math.floor(at);
  const index = ((floor % count) + count) % count;
  return [index, (index + 1) % count, at - floor];
}

export function directionAt(track: Track, s: number): { tx: number; tz: number } {
  const [a, b, t] = indexAt(track, s);
  const tx = track.tx[a]! + (track.tx[b]! - track.tx[a]!) * t;
  const tz = track.tz[a]! + (track.tz[b]! - track.tz[a]!) * t;
  const size = Math.hypot(tx, tz);
  return { tx: tx / size, tz: tz / size };
}

export function pointAt(track: Track, s: number, lateral = 0): Point {
  const [a, b, t] = indexAt(track, s);
  const { tx, tz } = directionAt(track, s);
  return {
    x: track.x[a]! + (track.x[b]! - track.x[a]!) * t - tz * lateral,
    z: track.z[a]! + (track.z[b]! - track.z[a]!) * t + tx * lateral,
  };
}

export function heightAt(track: Track, s: number): number {
  const [a, b, t] = indexAt(track, s);
  return track.y[a]! + (track.y[b]! - track.y[a]!) * t;
}

/** Độ cong trung bình của quãng đường từ `s`, dài `span` mét. */
export function curveAhead(track: Track, s: number, span: number): number {
  const [from] = indexAt(track, s);
  const points = Math.max(1, Math.round(span / track.step));
  let sum = 0;
  for (let i = 0; i < points; i++) sum += track.curve[(from + i) % track.count]!;
  return sum / points;
}

const REACH = 8;
/** Tìm chỗ gần nhất trên đường, chỉ dò quanh chỗ cũ `near` để không nhảy sang nhánh đường khác. */
export function locate(track: Track, { x, z }: Point, near: number): Spot {
  const { count, step } = track;
  const middle = Math.round(near / step);
  let best = 0;
  let bestDistance = Infinity;
  for (let offset = -REACH; offset <= REACH; offset++) {
    const index = (((middle + offset) % count) + count) % count;
    const distance = (track.x[index]! - x) ** 2 + (track.z[index]! - z) ** 2;
    if (distance < bestDistance) [best, bestDistance] = [index, distance];
  }
  const [tx, tz] = [track.tx[best]!, track.tz[best]!];
  const [dx, dz] = [x - track.x[best]!, z - track.z[best]!];
  const along = Math.max(-step, Math.min(step, dx * tx + dz * tz));
  const s = (best * step + along + track.length) % track.length;
  const direction = directionAt(track, s);
  const center = pointAt(track, s);
  const lateral = -(x - center.x) * direction.tz + (z - center.z) * direction.tx;
  return { s, lateral, ...direction };
}

/** Quãng ngắn nhất từ `a` tới `b` dọc theo đường, có dấu. */
export function gapAlong({ length }: Track, a: number, b: number): number {
  const gap = (((b - a) % length) + length) % length;
  return gap > length / 2 ? gap - length : gap;
}

/** Chỗ xuất phát: hai xe một hàng, so le nhau. `progress` âm vì đứng sau vạch. */
export function gridSpot(
  track: Track,
  order: number,
): Point & { heading: number; progress: number } {
  const progress = -(GRID_START + order * GRID_GAP);
  const { tx, tz } = directionAt(track, progress);
  const lateral = order % 2 === 0 ? -3 : 3;
  return { ...pointAt(track, progress, lateral), heading: Math.atan2(tx, tz), progress };
}
