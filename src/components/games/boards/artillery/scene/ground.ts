import { HEIGHT, SAMPLE, WIDTH, type Layer, type MapId } from "@/games/artillery/maps";
import type { Crater, Terrain } from "@/games/artillery/terrain";
import { seededRng } from "@/games/rng";
import type { Rng } from "@/games/types";
import { palm, stiltHouse } from "./backdrop";
import {
  createLayer,
  curveThrough,
  disc,
  drawGlow,
  fade,
  line,
  oval,
  shape,
  type Ctx,
} from "./paint";
import { THEMES, type Theme } from "./themes";

type Prop = { x: number; y: number; paint: (ctx: Ctx) => void };

/** Đất của sân đấu: vẽ một lần ra ảnh, mỗi vụ nổ chỉ việc khoét thêm một lỗ. */
export class Ground {
  private readonly image: HTMLCanvasElement;
  private readonly ctx: Ctx;
  private readonly theme: Theme;
  private props: Prop[];

  constructor(map: MapId, layers: readonly Layer[], terrain: Terrain, scale: number) {
    this.theme = THEMES[map];
    [this.image, this.ctx] = createLayer(WIDTH, HEIGHT, scale);
    const rng = seededRng(layers[0]!.top.reduce((sum, y) => sum * 31 + y, 7) >>> 0);
    for (const layer of layers) paintLayer(this.ctx, layer, this.theme, map, rng);
    this.props = plantProps(map, layers, rng).filter(({ x, y }) => terrain.solid(x, y + 6));
  }

  /** Khoét hố; trả về những thứ vừa mất chỗ đứng để tung mảnh vụn. */
  carve([x, y, radius]: Crater, terrain: Terrain): { x: number; y: number }[] {
    const { ctx, theme } = this;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    disc(ctx, x, y, radius, "#000");
    // Mép hố cháy sém, chỉ phủ lên phần đất còn lại.
    ctx.globalCompositeOperation = "source-atop";
    for (const [grow, width, color] of [
      [9, 20, theme.scorch.replace(/[\d.]+\)$/, "0.22)")],
      [4, 9, theme.scorch],
      [1, 3, theme.outline],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(x, y, radius + grow, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    const lost = this.props.filter((prop) => !terrain.solid(prop.x, prop.y + 6));
    this.props = this.props.filter((prop) => !lost.includes(prop));
    return lost;
  }

  drawProps(ctx: Ctx): void {
    for (const { x, y, paint } of this.props) {
      ctx.save();
      ctx.translate(x, y + 2);
      paint(ctx);
      ctx.restore();
    }
  }

  draw(ctx: Ctx): void {
    ctx.drawImage(this.image, 0, 0, WIDTH, HEIGHT);
  }
}

function edgePoints({ from }: Layer, line: readonly number[], shift = 0): number[] {
  return line.flatMap((y, index) => [(from + index) * SAMPLE, y + shift]);
}

function paintLayer(ctx: Ctx, layer: Layer, theme: Theme, map: MapId, rng: Rng): void {
  const top = edgePoints(layer, layer.top);
  const bottom = edgePoints(layer, layer.bottom);
  const reversed: number[] = [];
  for (let i = bottom.length - 2; i >= 0; i -= 2) reversed.push(bottom[i]!, bottom[i + 1]!);
  const isFloating = layer.bottom[Math.floor(layer.bottom.length / 2)]! < HEIGHT;
  const high = Math.min(...layer.top);
  const low = isFloating ? Math.max(...layer.bottom) : HEIGHT;
  const [first, last] = [top[0]!, top.at(-2)!];

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(top[0]!, top[1]!);
  curveThrough(ctx, top);
  curveThrough(ctx, reversed);
  ctx.closePath();
  ctx.fillStyle = fade(ctx, [0, high], [0, low], theme.soil);
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Thớ đất chạy song song với mặt đất.
  for (let depth = 34, band = 0; depth < low - high + 200; depth += 34 + band * 5, band++) {
    const phase = rng() * 6;
    const strip = top.map((value, index) =>
      index % 2 === 0
        ? value
        : value + depth + Math.sin(top[index - 1]! / 62 + phase) * (5 + band) + rng() * 2,
    );
    ctx.strokeStyle = band % 2 === 0 ? theme.strata : theme.strataLight;
    ctx.lineWidth = 7 + rng() * 11;
    ctx.beginPath();
    curveThrough(ctx, strip);
    ctx.stroke();
  }
  const area = ((last - first) * (low - high)) / 4_200;
  for (let index = 0; index < area; index++) {
    const x = first + rng() * (last - first);
    const y = high + 40 + rng() * (low - high);
    const size = 2 + rng() ** 2 * 8;
    oval(ctx, x, y + size * 0.3, size * 1.15, size * 0.85, "rgb(0 0 0 / 0.16)");
    oval(ctx, x, y, size, size * 0.72, theme.pebble);
  }
  if (isFloating) {
    ctx.strokeStyle = "rgb(18 14 36 / 0.32)";
    ctx.lineWidth = 34;
    ctx.beginPath();
    curveThrough(ctx, bottom);
    ctx.stroke();
  }
  // Lớp cỏ (lúa, bụi trăng) phủ mặt trên.
  for (const [shift, width, color] of [
    [8, 26, theme.turfDark],
    [3, 18, theme.turf],
    [0, 7, theme.turfLight],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    curveThrough(ctx, edgePoints(layer, layer.top, shift));
    ctx.stroke();
  }
  // Cỏ rủ xuống thành răng cưa cho đỡ thẳng đuột.
  for (let x = first + 6; x < last; x += 9 + rng() * 9) {
    const y = heightAt(layer, x);
    const hang = 14 + rng() * 13;
    shape(ctx, [x - 7, y + 8, x + 7, y + 8, x + rng() * 4 - 2, y + 8 + hang], theme.turfDark);
  }
  ctx.restore();

  if (isFloating && map === "islands") {
    for (let index = 0; index < 7; index++) {
      const column = Math.floor(rng() * layer.bottom.length);
      const x = (layer.from + column) * SAMPLE;
      const y = layer.bottom[column]! - 6;
      const length = 18 + rng() * 34;
      line(
        ctx,
        [x, y, x + rng() * 6 - 3, y + length / 2, x + rng() * 10 - 5, y + length],
        2.5,
        "#3f6b3a",
      );
    }
  }
  tufts(ctx, layer, theme, map, rng);
  ctx.restore();
}

function heightAt({ from, top }: Layer, x: number): number {
  const at = Math.max(0, Math.min(top.length - 1.001, x / SAMPLE - from));
  const index = Math.floor(at);
  return top[index]! + (top[index + 1]! - top[index]!) * (at - index);
}

/** Bông lúa, ngọn cỏ hoặc sỏi trăng nhô lên khỏi mặt đất. */
function tufts(ctx: Ctx, layer: Layer, theme: Theme, map: MapId, rng: Rng): void {
  const [first, last] = [layer.from * SAMPLE, (layer.from + layer.top.length - 1) * SAMPLE];
  const gap = map === "moon" ? 26 : 5;
  for (let x = first + 5; x < last - 5; x += gap * (0.6 + rng() * 0.9)) {
    const y = heightAt(layer, x) + 2;
    if (map === "moon") {
      oval(
        ctx,
        x,
        y - 1,
        3 + rng() * 5,
        2 + rng() * 2.5,
        rng() < 0.5 ? theme.turfDark : theme.turf,
      );
      continue;
    }
    const tall = map === "terrace" ? 7 + rng() * 8 : 4 + rng() * 6;
    const lean = rng() * 6 - 2;
    const color = rng() < 0.4 ? theme.turfLight : rng() < 0.5 ? theme.turf : theme.turfDark;
    line(ctx, [x, y, x + lean * 0.4, y - tall * 0.6, x + lean, y - tall], 1.8, color);
    if (map === "terrace" && rng() < 0.3) {
      line(ctx, [x + lean, y - tall, x + lean + 4, y - tall + 3], 3, "#ffd75a");
    } else if (map === "islands" && rng() < 0.05) {
      disc(ctx, x + lean, y - tall, 2.8, rng() < 0.5 ? "#ff7fa8" : "#fff2a8");
    }
  }
}

// --- Đồ trang trí -------------------------------------------------------------------

const PROPS: Record<MapId, readonly ((ctx: Ctx, rng: Rng) => void)[]> = {
  terrace: [
    (ctx) => stiltHouse(ctx, 0, 0, 0.92),
    haystack,
    (ctx) => palm(ctx, 0, 0, 0.95, "#5f8a35", "#7a5230"),
    buffalo,
    haystack,
  ],
  islands: [
    (ctx) => palm(ctx, 0, 0, 1.08, "#3aa04c", "#8a6238"),
    bush,
    (ctx) => palm(ctx, 0, 0, 0.8, "#54b84e", "#9a6d40"),
    bush,
    pennant,
  ],
  moon: [crystal, mushroom, crystal, rabbit, mushroom],
};

function plantProps(map: MapId, layers: readonly Layer[], rng: Rng): Prop[] {
  const props: Prop[] = [];
  let next = Math.floor(rng() * 5);
  for (const layer of layers) {
    const [first, last] = [layer.from * SAMPLE, (layer.from + layer.top.length - 1) * SAMPLE];
    if (last - first < 180) continue;
    const gap = map === "islands" ? 120 : 190;
    for (let x = first + 44 + rng() * 40; x < last - 40; x += gap * (0.75 + rng() * 0.7)) {
      const y = heightAt(layer, x);
      // Chỗ dốc thì cây nhà trông như đang trượt.
      if (Math.abs(heightAt(layer, x - 24) - heightAt(layer, x + 24)) > 22) continue;
      const paint = PROPS[map][next++ % PROPS[map].length]!;
      const seed = Math.floor(rng() * 1e6);
      const [image, brush] = createLayer(220, 200, 2);
      brush.translate(110, 185);
      if (rng() < 0.5) brush.scale(-1, 1);
      paint(brush, seededRng(seed));
      props.push({ x, y, paint: (ctx) => ctx.drawImage(image, -110, -185, 220, 200) });
    }
  }
  return props;
}

function haystack(ctx: Ctx, rng: Rng): void {
  ctx.fillStyle = fade(ctx, [-24, 0], [26, 0], ["#ffe08a", "#e8b545", "#b27a26"]);
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.quadraticCurveTo(-30, -40, 0, -54);
  ctx.quadraticCurveTo(30, -40, 28, 0);
  ctx.fill();
  for (let index = 0; index < 22; index++) {
    const [x, y] = [(rng() - 0.5) * 46, -4 - rng() * 38];
    line(ctx, [x, y, x * 0.8, y - 9], 1.6, rng() < 0.5 ? "#fff0b0" : "#a06c22");
  }
  line(ctx, [0, -50, 0, -66], 4, "#7a5222");
}

function buffalo(ctx: Ctx): void {
  const [body, dark] = ["#5c5662", "#3e3944"];
  for (const leg of [-22, -12, 10, 20]) line(ctx, [leg, -16, leg, 0], 7, dark);
  oval(ctx, 0, -25, 31, 16, body);
  oval(ctx, -4, -32, 22, 8, "#746d7b");
  oval(ctx, 34, -30, 12, 10, body);
  oval(ctx, 42, -26, 7, 6, "#8a8290");
  disc(ctx, 35, -33, 1.9, "#14121a");
  for (const side of [0, 1]) {
    ctx.strokeStyle = "#d9d0bd";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(30 + side * 6, -38);
    ctx.quadraticCurveTo(14 + side * 4, -44, 12 + side * 4, -54);
    ctx.stroke();
  }
  line(ctx, [-30, -28, -37, -14], 3, dark);
  // Cò trắng đậu trên lưng.
  oval(ctx, -8, -46, 7, 4, "#ffffff");
  line(ctx, [-3, -48, 0, -56], 2.4, "#ffffff");
  line(ctx, [0, -56, 5, -55], 2, "#f2a33a");
  line(ctx, [-8, -42, -8, -37], 1.4, "#e0902f");
}

function bush(ctx: Ctx, rng: Rng): void {
  for (const [x, y, size, color] of [
    [-16, -9, 14, "#2f8a41"],
    [15, -10, 15, "#2f8a41"],
    [0, -17, 17, "#46a94a"],
    [-7, -23, 9, "#7fd05a"],
  ] as const) {
    disc(ctx, x, y, size, color);
  }
  for (let index = 0; index < 7; index++) {
    disc(ctx, (rng() - 0.5) * 42, -6 - rng() * 22, 2.8, index % 2 ? "#ff7fa8" : "#fff2a8");
  }
}

function pennant(ctx: Ctx): void {
  line(ctx, [0, 0, 0, -74], 4, "#8a6238");
  shape(ctx, [2, -74, 40, -64, 2, -50], "#e8323f");
  shape(ctx, [2, -70, 26, -63, 2, -56], "#ffd23c");
  disc(ctx, 0, -76, 4, "#ffd23c");
}

function crystal(ctx: Ctx, rng: Rng): void {
  const [light, base, dark] =
    rng() < 0.5 ? ["#d6fbff", "#6fe0f0", "#3a9ed0"] : ["#ffe0fb", "#f08be0", "#b04fc4"];
  ctx.globalAlpha = 0.5;
  drawGlow(ctx, 0, -22, 56, base);
  ctx.globalAlpha = 1;
  for (const [x, lean, size] of [
    [-13, -10, 0.62],
    [13, 9, 0.7],
    [0, 0, 1],
  ] as const) {
    const [w, h] = [9 * size, 48 * size];
    shape(ctx, [x - w, 0, x - w + lean, -h * 0.75, x + lean, -h, x, 0], base);
    shape(ctx, [x + w, 0, x + w + lean, -h * 0.75, x + lean, -h, x, 0], dark);
    line(ctx, [x - w * 0.4 + lean * 0.8, -h * 0.72, x - w * 0.5, -6], 1.8, light);
  }
}

function mushroom(ctx: Ctx): void {
  for (const [x, size, color] of [
    [-13, 0.7, "#ffb03a"],
    [8, 1, "#ff6fa5"],
  ] as const) {
    ctx.globalAlpha = 0.45;
    drawGlow(ctx, x, -26 * size, 38 * size, color);
    ctx.globalAlpha = 1;
    line(ctx, [x, 0, x + 1, -22 * size], 7 * size, "#efe6ff");
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, -22 * size, 19 * size, 17 * size, 0, Math.PI, 0);
    ctx.fill();
    for (const [dx, dy] of [
      [-9, -29],
      [1, -34],
      [9, -28],
    ] as const) {
      disc(ctx, x + dx * size, dy * size, 2.7 * size, "#fff6d8");
    }
  }
}

/** Thỏ ngọc giã thuốc. */
function rabbit(ctx: Ctx): void {
  oval(ctx, 0, -13, 13, 13, "#ffffff");
  disc(ctx, 6, -30, 9, "#ffffff");
  for (const ear of [2, 9]) {
    line(ctx, [ear, -36, ear - 3, -54], 6, "#ffffff");
    line(ctx, [ear, -38, ear - 2.4, -51], 2.4, "#ffb7cf");
  }
  disc(ctx, 9, -31, 1.7, "#c0304f");
  disc(ctx, -12, -8, 4.4, "#f0ecff");
  shape(ctx, [18, 0, 36, 0, 39, -17, 15, -17], "#8f7bd6");
  line(ctx, [27, -14, 24, -42], 5, "#d9b877");
  line(ctx, [10, -20, 24, -29], 5, "#ffffff");
}
