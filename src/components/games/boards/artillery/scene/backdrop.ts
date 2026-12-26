import { HEIGHT, WIDTH, type MapId } from "@/games/artillery/maps";
import { randomInt, seededRng } from "@/games/rng";
import type { Rng } from "@/games/types";
import type { Camera } from "../camera";
import {
  createLayer,
  curveThrough,
  disc,
  drawGlow,
  fade,
  line,
  mix,
  oval,
  shape,
  type Ctx,
} from "./paint";
import { THEMES } from "./themes";

/** Phần vẽ thừa ra hai bên, để máy quay lia tới mép vẫn còn cảnh. */
const MARGIN = 800;
const SPAN = WIDTH + MARGIN * 2;
const BOTTOM = HEIGHT + 260;

type Plane = { depth: number; image: HTMLCanvasElement };
type Cloud = { x: number; y: number; size: number; speed: number; image: HTMLCanvasElement };

/** Trời, núi, mây phía sau sân đấu; lớp càng xa thì trôi càng chậm khi máy quay di chuyển. */
export class Backdrop {
  private readonly planes: Plane[];
  private readonly clouds: Cloud[];
  private readonly stars: { x: number; y: number; size: number; phase: number }[] = [];

  constructor(
    private readonly map: MapId,
    scale: number,
  ) {
    const rng = seededRng(map.length * 97);
    const plane = (depth: number, paint: (ctx: Ctx, rng: Rng) => void): Plane => {
      const [image, ctx] = createLayer(SPAN, BOTTOM, scale);
      ctx.translate(MARGIN, 0);
      paint(ctx, rng);
      return { depth, image };
    };
    this.planes = PLANES[map].map(([depth, paint]) => plane(depth, paint));
    this.clouds = Array.from({ length: map === "moon" ? 7 : 6 }, (_, index) => ({
      x: rng() * SPAN - MARGIN,
      y: map === "moon" ? 90 + rng() * 420 : 60 + rng() * 260,
      size: 0.7 + rng() * 0.7,
      speed: 5 + rng() * 6,
      image: map === "moon" ? lantern(index) : cloud(THEMES[map].cloud, rng),
    }));
    if (map === "moon") {
      this.stars = Array.from({ length: 130 }, () => ({
        x: rng(),
        y: rng(),
        size: 0.5 + rng() ** 3 * 2,
        phase: rng() * 6,
      }));
    }
  }

  draw(ctx: Ctx, camera: Camera, seconds: number, wind: number): void {
    const { width, height, y } = camera;
    // Máy quay lên cao thì trời sẫm dần.
    const lift = (y - HEIGHT * 0.55) * 0.25;
    ctx.fillStyle = fade(ctx, [0, -lift - 120], [0, height - lift], THEMES[this.map].sky);
    ctx.fillRect(0, 0, width, height);
    this.drawSkyLight(ctx, camera, seconds);

    const [far, ...near] = this.planes;
    this.drawPlane(ctx, camera, far!);
    for (const item of this.clouds) {
      const shift = seconds * (item.speed + wind * 2.4);
      const at = ((((item.x + shift + MARGIN) % SPAN) + SPAN) % SPAN) - MARGIN;
      const sway = this.map === "moon" ? Math.sin(seconds * 0.7 + item.x) * 14 : 0;
      this.place(ctx, camera, 0.16, () => {
        const { width: w, height: h } = item.image;
        const size = item.size * (this.map === "moon" ? 0.5 : 1);
        ctx.drawImage(item.image, at, item.y + sway, w * size, h * size);
      });
    }
    for (const item of near) this.drawPlane(ctx, camera, item);
  }

  private drawPlane(ctx: Ctx, camera: Camera, { depth, image }: Plane): void {
    this.place(ctx, camera, depth, () => ctx.drawImage(image, -MARGIN, 0, SPAN, BOTTOM));
  }

  /** Đặt khung vẽ cho một lớp ở độ sâu `depth`: 0 là đứng yên, 1 là đi theo sân. */
  private place(ctx: Ctx, camera: Camera, depth: number, paint: () => void): void {
    const { width, height, x, y, zoom } = camera;
    const cover = Math.max(width / (WIDTH * 1.05), height / (HEIGHT * 1.02));
    const scale = mix(cover, zoom, depth * 0.7);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(
      -WIDTH / 2 - (x - WIDTH / 2) * depth,
      -HEIGHT * 0.56 - (y - HEIGHT * 0.56) * depth,
    );
    paint();
    ctx.restore();
  }

  private drawSkyLight(ctx: Ctx, { width, height }: Camera, seconds: number): void {
    if (this.map === "moon") {
      for (const { x, y, size, phase } of this.stars) {
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(seconds * 1.6 + phase);
        disc(ctx, x * width, y * height * 0.85, size, "#ffffff");
      }
      ctx.globalAlpha = 1;
      return;
    }
    const isSunset = this.map === "terrace";
    const [sx, sy] = isSunset ? [width * 0.7, height * 0.44] : [width * 0.2, height * 0.16];
    const size = Math.max(width, height);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55;
    drawGlow(ctx, sx, sy, size * (isSunset ? 0.5 : 0.36), isSunset ? "#ff9d42" : "#fff2b8");
    ctx.translate(sx, sy);
    ctx.rotate(seconds * 0.02);
    ctx.globalAlpha = 0.06;
    for (let ray = 0; ray < 12; ray++) {
      ctx.rotate((Math.PI * 2) / 12);
      shape(ctx, [0, 0, size * 1.6, -size * 0.1, size * 1.6, size * 0.1], "#fff3cf");
    }
    ctx.restore();
    disc(ctx, sx, sy, size * 0.045, isSunset ? "#fff0b5" : "#fffbe2");
  }
}

// --- Hình từng lớp ------------------------------------------------------------------

type Painter = (ctx: Ctx, rng: Rng) => void;

const left = -MARGIN;
const right = WIDTH + MARGIN;

function ridge(rng: Rng, base: number, height: number, lengths: readonly number[]): number[] {
  const waves = lengths.map((length) => ({ length, phase: rng() * 7 }));
  const points: number[] = [];
  for (let x = left; x <= right; x += 20) {
    const sum = waves.reduce(
      (total, { length, phase }, index) =>
        total + Math.sin((x / length) * Math.PI * 2 + phase) / (index + 1),
      0,
    );
    points.push(x, base - (sum * 0.45 + 0.5) * height);
  }
  return points;
}

function fillRidge(ctx: Ctx, points: readonly number[], color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(left, BOTTOM);
  curveThrough(ctx, points);
  ctx.lineTo(right, BOTTOM);
  ctx.closePath();
  ctx.fill();
}

/** Đỉnh núi nhọn: đường gấp khúc thay vì lượn. */
function peaks(rng: Rng, base: number, height: number, step: number): number[] {
  const points: number[] = [];
  let isPeak = false;
  for (let x = left; x <= right + step; x += step * (0.6 + rng() * 0.7)) {
    points.push(x, isPeak ? base - height * (0.55 + rng() * 0.45) : base - height * rng() * 0.3);
    isPeak = !isPeak;
  }
  return points;
}

function mist(ctx: Ctx, y: number, height: number, color: string): void {
  ctx.fillStyle = fade(ctx, [0, y - height], [0, y], ["rgb(255 255 255 / 0)", color]);
  ctx.fillRect(left, y - height, SPAN, height);
  ctx.fillStyle = color;
  ctx.fillRect(left, y, SPAN, BOTTOM - y);
}

const terraceFar: Painter = (ctx, rng) => {
  for (const [base, height, color] of [
    [620, 330, "#8fa9cf"],
    [680, 270, "#7793ba"],
  ] as const) {
    const points = peaks(rng, base, height, 190);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(left, BOTTOM);
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
    ctx.lineTo(right, BOTTOM);
    ctx.fill();
    // Sườn núi phía mặt trời sáng hơn.
    for (let i = 2; i < points.length - 2; i += 2) {
      const [x, y] = [points[i]!, points[i + 1]!];
      if (y > points[i - 1]! || y > points[i + 3]!) continue;
      shape(
        ctx,
        [x, y, points[i + 2]!, points[i + 3]!, x + 14, y + (points[i + 3]! - y) * 0.9],
        "rgb(255 214 150 / 0.35)",
      );
    }
  }
  mist(ctx, 720, 260, "rgb(255 221 170 / 0.75)");
};

/** Đồi ruộng: các dải bậc xếp chồng, mép mỗi bậc hắt nắng. */
function paddyHills(
  ctx: Ctx,
  rng: Rng,
  base: number,
  height: number,
  colors: readonly string[],
  rim: string,
): number[] {
  const top = ridge(rng, base, height, [1150, 520, 260]);
  const phase = rng() * 6;
  for (let band = 0; band < 15; band++) {
    const points = top.map((value, index) =>
      index % 2 === 0
        ? value
        : value +
          band * (14 + band * 1.5) +
          Math.sin(top[index - 1]! / (90 + band * 7) + phase + band) * (3 + band * 0.8),
    );
    fillRidge(ctx, points, colors[band % colors.length]!);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    curveThrough(ctx, points);
    ctx.stroke();
  }
  return top;
}

const surfaceOf = (points: readonly number[], x: number) =>
  points[Math.round((x - left) / 20) * 2 + 1]!;

const terraceMiddle: Painter = (ctx, rng) => {
  paddyHills(ctx, rng, 740, 220, ["#8fae7c", "#a9b978", "#c2bd74"], "rgb(255 236 170 / 0.45)");
  mist(ctx, 900, 230, "rgb(255 217 150 / 0.4)");
};

const terraceNear: Painter = (ctx, rng) => {
  const top = paddyHills(
    ctx,
    rng,
    880,
    230,
    ["#7f9f3e", "#a4b140", "#c9b03c", "#93a53c"],
    "rgb(255 233 140 / 0.6)",
  );
  for (let index = 0; index < 9; index++) {
    const x = left + 120 + index * 370 + rng() * 160;
    const y = surfaceOf(top, x) + 26 + rng() * 60;
    if (index % 2 === 0) stiltHouse(ctx, x, y, 0.62);
    else palm(ctx, x, y, 0.72, "#5b7a34", "#6b4a2c");
  }
  mist(ctx, 1060, 260, "rgb(120 92 40 / 0.32)");
};

export function stiltHouse(ctx: Ctx, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (const post of [-34, -12, 12, 34]) line(ctx, [post, 0, post, -30], 5, "#5a3521");
  shape(ctx, [-44, -28, 44, -28, 40, -60, -40, -60], "#a9693a");
  for (const plank of [-30, -18, -6, 6, 18, 30]) {
    line(ctx, [plank, -30, plank * 0.95, -58], 1.4, "rgb(70 34 18 / 0.5)");
  }
  shape(ctx, [-10, -28, 10, -28, 10, -52, -10, -52], "#4a2718");
  shape(ctx, [17, -38, 32, -38, 32, -52, 17, -52], "#ffd873");
  shape(ctx, [-60, -54, 60, -54, 34, -98, -34, -98], "#c99a4b");
  shape(ctx, [-60, -54, 60, -54, 55, -62, -55, -62], "#8d6229");
  for (let straw = -48; straw <= 48; straw += 12) {
    line(ctx, [straw, -58, straw * 0.62, -96], 2, "rgb(255 232 160 / 0.45)");
  }
  line(ctx, [-38, -100, 38, -100], 6, "#7a5222");
  line(ctx, [-58, 0, -34, -30], 4, "#7a4a2a");
  ctx.restore();
}

export function palm(
  ctx: Ctx,
  x: number,
  y: number,
  scale: number,
  leaf: string,
  trunk: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = trunk;
  ctx.lineCap = "round";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.quadraticCurveTo(4, -50, 18, -98);
  ctx.stroke();
  ctx.strokeStyle = "rgb(0 0 0 / 0.18)";
  ctx.lineWidth = 2;
  for (let ring = 1; ring < 8; ring++) {
    const at = ring / 8;
    const cx = 2 * (1 - at) * at * 4 + at * at * 18;
    line(ctx, [cx - 4, -98 * at, cx + 4, -98 * at - 2], 1.6, "rgb(30 14 6 / 0.35)");
  }
  for (const [angle, length] of [
    [-2.95, 58],
    [-2.5, 62],
    [-1.95, 50],
    [-1.25, 50],
    [-0.7, 62],
    [-0.2, 58],
    [0.35, 46],
    [2.8, 46],
  ] as const) {
    const [tx, ty] = [18 + Math.cos(angle) * length, -98 + Math.sin(angle) * length + 20];
    const [mx, my] = [18 + Math.cos(angle) * length * 0.55, -98 + Math.sin(angle) * length * 0.85];
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(18, -98);
    ctx.quadraticCurveTo(mx, my - 9, tx, ty);
    ctx.quadraticCurveTo(mx, my + 10, 18, -98);
    ctx.fill();
    ctx.strokeStyle = "rgb(255 255 200 / 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, -98);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.stroke();
  }
  for (const [cx, cy] of [
    [13, -92],
    [23, -91],
    [18, -87],
  ] as const) {
    disc(ctx, cx, cy, 5, "#8a5a2c");
  }
  ctx.restore();
}

/** Núi đá vôi dựng đứng giữa biển. */
function karst(
  ctx: Ctx,
  rng: Rng,
  x: number,
  base: number,
  width: number,
  height: number,
  [light, dark, green]: readonly [string, string, string],
): void {
  const points: number[] = [x - width * 0.62, base];
  for (let step = 0; step <= 12; step++) {
    const part = step / 12;
    const round = Math.sin(part * Math.PI) ** 0.42;
    points.push(
      x + (part - 0.5) * width * (0.8 + rng() * 0.12),
      base - height * round * (0.88 + rng() * 0.16),
    );
  }
  points.push(x + width * 0.62, base);
  ctx.save();
  ctx.fillStyle = fade(ctx, [x - width / 2, 0], [x + width / 2, 0], [light, light, dark]);
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  curveThrough(ctx, points);
  ctx.closePath();
  ctx.fill();
  ctx.clip();
  for (let crack = 0; crack < width / 13; crack++) {
    const cx = x + (rng() - 0.5) * width;
    const top = base - height * (0.35 + rng() * 0.6);
    line(ctx, [cx, top, cx + rng() * 8 - 4, top + height * (0.15 + rng() * 0.3)], 3, dark);
  }
  for (let bush = 0; bush < width / 7; bush++) {
    const part = rng();
    const cx = x + (part - 0.5) * width * 0.95;
    const surface = base - height * Math.sin(part * Math.PI) ** 0.42;
    oval(ctx, cx, surface + rng() * height * 0.24, 11 + rng() * 15, 8 + rng() * 9, green);
  }
  ctx.restore();
}

function junk(ctx: Ctx, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  shape(ctx, [-46, -10, 48, -14, 36, 8, -34, 8], "#6b3a24");
  shape(ctx, [-46, -10, 48, -14, 46, -9, -44, -5], "#a5623a");
  for (const [mast, size] of [
    [-20, 0.8],
    [12, 1],
  ] as const) {
    line(ctx, [mast, -8, mast, -88 * size], 3, "#4b2a1a");
    ctx.fillStyle = "#c8552b";
    ctx.beginPath();
    ctx.moveTo(mast - 4, -14);
    ctx.quadraticCurveTo(mast - 24 * size, -52 * size, mast + 2, -88 * size);
    ctx.quadraticCurveTo(mast + 34 * size, -60 * size, mast + 26 * size, -16);
    ctx.fill();
    for (const rib of [0.3, 0.52, 0.74]) {
      line(
        ctx,
        [mast - 14 * size, -88 * size * rib, mast + 27 * size, -88 * size * rib - 4],
        2,
        "#7d2f17",
      );
    }
  }
  ctx.restore();
}

function sea(ctx: Ctx, rng: Rng, horizon: number, colors: readonly string[]): void {
  ctx.fillStyle = fade(ctx, [0, horizon], [0, BOTTOM], colors);
  ctx.fillRect(left, horizon, SPAN, BOTTOM - horizon);
  for (let index = 0; index < 170; index++) {
    const depth = rng() ** 1.6;
    const y = horizon + 5 + depth * 330;
    const x = left + rng() * SPAN;
    line(ctx, [x, y, x + 12 + depth * 60, y], 1 + depth * 2.4, "rgb(255 255 255 / 0.3)");
  }
}

const islandsFar: Painter = (ctx, rng) => {
  for (let index = 0; index < 15; index++) {
    karst(ctx, rng, left + index * 240 + rng() * 110, 668, 90 + rng() * 120, 90 + rng() * 150, [
      "#a5d3e4",
      "#8dc0d8",
      "#93cbc9",
    ]);
  }
  sea(ctx, rng, 664, ["#a5e6ea", "#43bccb", "#1185a8"]);
};

const islandsMiddle: Painter = (ctx, rng) => {
  for (let index = 0; index < 9; index++) {
    const x = left + index * 400 + rng() * 170;
    const [width, height] = [130 + rng() * 130, 190 + rng() * 210];
    oval(ctx, x, 744, width * 0.72, 11, "rgb(12 98 124 / 0.35)");
    karst(ctx, rng, x, 742, width, height, ["#8fb9ae", "#5f8f92", "#4f9c6b"]);
    line(ctx, [x - width * 0.6, 743, x + width * 0.6, 743], 4, "rgb(255 255 255 / 0.65)");
  }
  junk(ctx, 330, 768, 0.75);
  junk(ctx, 1380, 780, 0.95);
  junk(ctx, -240, 776, 0.8);
};

const moonFar: Painter = (ctx, rng) => {
  for (const [x, y, size, color] of [
    [260, 330, 460, "#7a2f9a"],
    [1340, 210, 520, "#2f48b8"],
    [820, 500, 420, "#c2478f"],
  ] as const) {
    ctx.globalAlpha = 0.32;
    drawGlow(ctx, x, y, size, color);
  }
  ctx.globalAlpha = 1;
  // Trái Đất nhìn từ cung trăng.
  const [ex, ey, er] = [1290, 270, 122];
  ctx.globalAlpha = 0.6;
  drawGlow(ctx, ex, ey, er * 1.9, "#5fb4ff");
  ctx.globalAlpha = 1;
  ctx.save();
  disc(ctx, ex, ey, er, "#2f86dd");
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.clip();
  for (let index = 0; index < 13; index++) {
    const [dx, dy] = [(rng() - 0.5) * er * 1.8, (rng() - 0.5) * er * 1.8];
    oval(ctx, ex + dx, ey + dy, 16 + rng() * 34, 10 + rng() * 22, "#58c27d");
  }
  for (let index = 0; index < 9; index++) {
    const y = ey - er + rng() * er * 2;
    const x = ex + (rng() - 0.5) * er * 1.4;
    oval(ctx, x, y, 30 + rng() * 46, 5 + rng() * 6, "rgb(255 255 255 / 0.75)");
  }
  disc(ctx, ex - er * 0.55, ey + er * 0.4, er * 1.24, "rgb(10 10 50 / 0.34)");
  ctx.restore();
  fillRidge(ctx, ridge(rng, 800, 210, [900, 330, 150]), "#3b2f78");
};

const moonNear: Painter = (ctx, rng) => {
  const top = ridge(rng, 900, 230, [1200, 470, 190]);
  fillRidge(ctx, top, fade(ctx, [0, 640], [0, 1000], ["#6a5bb0", "#30276a"]));
  ctx.strokeStyle = "rgb(214 202 255 / 0.5)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  curveThrough(ctx, top);
  ctx.stroke();
  for (let index = 0; index < 26; index++) {
    const x = left + rng() * SPAN;
    const y = surfaceOf(top, x) + 34 + rng() * 150;
    const size = 12 + rng() * 34;
    oval(ctx, x, y, size, size * 0.36, "rgb(34 24 86 / 0.5)");
    oval(ctx, x, y + size * 0.1, size * 0.86, size * 0.24, "rgb(150 136 214 / 0.35)");
  }
  banyan(ctx, 420, surfaceOf(top, 420) + 12, 1.35);
};

/** Cây đa chú Cuội: tán tròn, rễ buông, có người ngồi gốc. */
function banyan(ctx: Ctx, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const [trunk, leaf, shine] = ["#3a2766", "#4c3b96", "#7f6bd0"];
  shape(ctx, [-24, 4, -11, -70, 13, -74, 28, 4], trunk);
  for (const root of [-46, -34, 36, 50]) line(ctx, [root * 0.85, -92, root, 2], 4, trunk);
  for (const [dx, dy, size] of [
    [-62, -104, 36],
    [-28, -134, 44],
    [22, -140, 46],
    [62, -108, 38],
    [0, -100, 46],
  ] as const) {
    disc(ctx, dx, dy, size, leaf);
  }
  for (const [dx, dy, size] of [
    [-34, -148, 20],
    [18, -158, 24],
    [58, -122, 15],
    [-68, -114, 13],
  ] as const) {
    disc(ctx, dx, dy, size, shine);
  }
  disc(ctx, 62, -34, 9, "#ffd9a8");
  shape(ctx, [48, -38, 76, -38, 62, -54], "#d8b070");
  shape(ctx, [51, -26, 73, -26, 79, 3, 45, 3], "#a3572f");
  ctx.restore();
}

const PLANES: Record<MapId, readonly (readonly [number, Painter])[]> = {
  terrace: [
    [0.08, terraceFar],
    [0.2, terraceMiddle],
    [0.42, terraceNear],
  ],
  islands: [
    [0.07, islandsFar],
    [0.2, islandsMiddle],
  ],
  moon: [
    [0.05, moonFar],
    [0.26, moonNear],
  ],
};

function cloud(color: string, rng: Rng): HTMLCanvasElement {
  const [image, ctx] = createLayer(300, 120);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let index = 0; index < 9; index++) {
    const part = index / 8;
    const size = 16 + Math.sin(part * Math.PI) * 32 + rng() * 9;
    const x = 34 + part * 232;
    ctx.moveTo(x + size, 86 - size * 0.4);
    ctx.arc(x, 86 - size * 0.4, size, 0, Math.PI * 2);
  }
  ctx.fill();
  // Đáy mây phẳng và hơi tối.
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillRect(0, 94, 300, 30);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = fade(ctx, [0, 30], [0, 96], ["rgb(120 140 190 / 0)", "rgb(120 140 190 / 0.3)"]);
  ctx.fillRect(0, 0, 300, 120);
  return image;
}

/** Đèn ông sao trôi trên trời. */
function lantern(index: number): HTMLCanvasElement {
  const [image, ctx] = createLayer(140, 170);
  const color = ["#ff4d5e", "#ffc83d", "#4be0a4", "#ff7ad0"][randomInt(() => index / 7, 4)]!;
  ctx.globalAlpha = 0.6;
  drawGlow(ctx, 70, 70, 70, color);
  ctx.globalAlpha = 1;
  const star = (radius: number) =>
    Array.from({ length: 10 }, (_, point) => {
      const angle = (point / 10) * Math.PI * 2 - Math.PI / 2;
      const reach = point % 2 === 0 ? radius : radius * 0.42;
      return [70 + Math.cos(angle) * reach, 70 + Math.sin(angle) * reach];
    }).flat();
  shape(ctx, star(44), color);
  shape(ctx, star(27), "#fff2b0");
  ctx.strokeStyle = "rgb(255 255 255 / 0.8)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(70, 70, 45, 0, Math.PI * 2);
  ctx.stroke();
  for (const tail of [-9, 0, 9]) line(ctx, [70 + tail, 114, 70 + tail * 1.6, 154], 3, color);
  return image;
}
