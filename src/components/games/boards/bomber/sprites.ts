import { CELLS, COLS, ROWS, type ArenaId } from "@/games/bomber/arenas";
import type { ItemKind } from "@/games/bomber/logic";
import { seededRng } from "@/games/rng";

/** Mọi hình của sân vẽ bằng canvas trong khung ô 64 × 64, rồi giữ lại thành ảnh để dán cho nhanh. */
export const TILE = 64;
/** Khối nhô lên khỏi mặt đất chừng này, tạo cảm giác nhìn chéo từ trên xuống. */
export const RISE = 22;
export const FRAME = { left: 44, top: 76, right: 44, bottom: 40 } as const;
export const WIDTH = COLS * TILE + FRAME.left + FRAME.right;
export const HEIGHT = ROWS * TILE + FRAME.top + FRAME.bottom;

type Ctx = CanvasRenderingContext2D;
export type Theme = {
  floor: [string, string];
  rim: string;
  /** Mặt trên, mặt trước, viền sáng của tường cứng. */
  wall: [string, string, string];
  crate: [string, string, string];
  chips: string[];
  dust: string;
  scorch: string;
};

export const THEMES: Record<ArenaId, Theme> = {
  garden: {
    floor: ["#9bd873", "#8dcd66"],
    rim: "#3f7d38",
    wall: ["#c9cfd8", "#8790a0", "#eef1f5"],
    crate: ["#d99a55", "#a8682f", "#f0bd80"],
    chips: ["#d99a55", "#a8682f", "#8a5426"],
    dust: "#d8e6bd",
    scorch: "#3c4a22",
  },
  snow: {
    floor: ["#eef6fc", "#deebf6"],
    rim: "#8fb4d4",
    wall: ["#a9e1f7", "#5fa8d3", "#f4fdff"],
    crate: ["#c88a5a", "#8f5735", "#ffffff"],
    chips: ["#c88a5a", "#ffffff", "#8f5735"],
    dust: "#ffffff",
    scorch: "#6d7f90",
  },
  volcano: {
    floor: ["#6b5560", "#5f4a55"],
    rim: "#2a1a22",
    wall: ["#4a4250", "#2b2530", "#786c80"],
    crate: ["#b4573a", "#743022", "#e08a5c"],
    chips: ["#b4573a", "#743022", "#ffb14a"],
    dust: "#b09aa4",
    scorch: "#1d1216",
  },
};

export function makeCanvas(width: number, height: number, scale: number, draw: (ctx: Ctx) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  draw(ctx);
  return canvas;
}

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
export function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, ry = r) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
export function line(ctx: Ctx, points: number[], width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.stroke();
}
function shape(ctx: Ctx, path: string, fill: string) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(path));
}

// --- Nền sân --------------------------------------------------------------------

/** Nền, viền quanh sân và mọi thứ trang trí không đổi trong ván. */
export function drawGround(ctx: Ctx, arena: ArenaId): void {
  const theme = THEMES[arena];
  const rng = seededRng(ARENA_SEED[arena]);
  const range = (min: number, max: number) => min + rng() * (max - min);
  ctx.fillStyle = theme.rim;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawRim(ctx, arena, range);

  const [x0, y0] = [FRAME.left, FRAME.top];
  box(ctx, x0 - 9, y0 - 9, COLS * TILE + 18, ROWS * TILE + 18, 16, theme.wall[1]);
  box(ctx, x0 - 9, y0 - 12, COLS * TILE + 18, ROWS * TILE + 18, 16, theme.wall[0]);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, COLS * TILE, ROWS * TILE, 8);
  ctx.clip();
  for (let cell = 0; cell < CELLS; cell++) {
    const [col, row] = [cell % COLS, Math.floor(cell / COLS)];
    const [x, y] = [x0 + col * TILE, y0 + row * TILE];
    ctx.fillStyle = theme.floor[(col + row) % 2]!;
    ctx.fillRect(x, y, TILE, TILE);
    decorate(ctx, arena, x, y, rng, range);
  }
  // Bóng của thành sân đổ xuống hàng trên cùng.
  const shade = ctx.createLinearGradient(0, y0, 0, y0 + 20);
  shade.addColorStop(0, "#00000038");
  shade.addColorStop(1, "#00000000");
  ctx.fillStyle = shade;
  ctx.fillRect(x0, y0, COLS * TILE, 20);
  ctx.restore();
}

const ARENA_SEED: Record<ArenaId, number> = { garden: 11, snow: 23, volcano: 37 };

function drawRim(ctx: Ctx, arena: ArenaId, range: (min: number, max: number) => number): void {
  const spots: [number, number][] = [];
  for (let x = 0; x <= WIDTH; x += 34) spots.push([x, range(6, 30)], [x, HEIGHT - range(2, 12)]);
  for (let y = 40; y < HEIGHT; y += 34) spots.push([range(4, 14), y], [WIDTH - range(4, 14), y]);
  spots.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of spots) {
    if (arena === "garden") {
      const r = range(20, 30);
      disc(ctx, x, y + 6, r, "#2f6430");
      disc(ctx, x, y, r, "#57a045");
      disc(ctx, x - r * 0.3, y - r * 0.35, r * 0.5, "#74bd58");
      if (range(0, 1) < 0.35) disc(ctx, x + range(-10, 10), y + range(-8, 8), 4.5, "#ff7f9f");
    } else if (arena === "snow") {
      if (range(0, 1) < 0.55) pine(ctx, x, y + 26, range(0.75, 1.05));
      else disc(ctx, x, y + 8, range(20, 30), "#f5fbff", 18);
    } else {
      const r = range(16, 28);
      disc(ctx, x, y + 7, r + 5, "#ff6a1f");
      disc(ctx, x, y + 4, r + 1, "#ffb02e");
      disc(ctx, x, y, r, "#3a2830");
      disc(ctx, x - r * 0.25, y - r * 0.3, r * 0.5, "#55404a");
    }
  }
}

function pine(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  shape(ctx, "M-4 0H4V10H-4Z", "#6a4a36");
  for (const [top, half] of [
    [-58, 14],
    [-44, 20],
    [-28, 26],
  ] as const) {
    shape(ctx, `M0 ${top}L${half} ${top + 30}H${-half}Z`, "#3f7f6d");
    shape(
      ctx,
      `M0 ${top}L${half * 0.55} ${top + 16}L0 ${top + 12}L${-half * 0.55} ${top + 16}Z`,
      "#ffffff",
    );
  }
  ctx.restore();
}

function decorate(
  ctx: Ctx,
  arena: ArenaId,
  x: number,
  y: number,
  rng: () => number,
  range: (min: number, max: number) => number,
): void {
  const [cx, cy] = [x + range(12, 52), y + range(16, 54)];
  const luck = rng();
  if (arena === "garden") {
    if (luck < 0.45) {
      line(ctx, [cx - 5, cy - 7, cx, cy, cx + 1, cy - 9], 2.4, "#74b54e");
      line(ctx, [cx, cy, cx + 6, cy - 6], 2.4, "#74b54e");
    } else if (luck < 0.58) {
      const petal = ["#ffffff", "#ffd94a", "#ff9ec2"][Math.floor(range(0, 3))]!;
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        disc(ctx, cx + Math.cos(angle) * 4, cy + Math.sin(angle) * 4, 2.8, petal);
      }
      disc(ctx, cx, cy, 2.6, "#f59a23");
    }
  } else if (arena === "snow") {
    if (luck < 0.4) disc(ctx, cx, cy, range(5, 11), "#ffffff", 3.5);
    else if (luck < 0.52) {
      line(ctx, [cx - 9, cy, cx + 9, cy - 5], 2, "#c3dcee");
      line(ctx, [cx - 3, cy - 1, cx + 2, cy + 7], 2, "#c3dcee");
    }
  } else if (luck < 0.2) {
    const crack = [cx - 16, cy - 4, cx - 6, cy + 3, cx + 2, cy - 5, cx + 15, cy + 4];
    line(ctx, crack, 6, "#8f3a1d");
    line(ctx, crack, 2.6, "#ffa733");
  } else if (luck < 0.5) {
    disc(ctx, cx, cy, range(3, 6), "#4d3a45", 3);
  }
}

// --- Khối -------------------------------------------------------------------------

/** Ảnh khối cao hơn ô một đoạn `RISE` ở phía trên, chừa 6 px mỗi bên cho bóng. */
export const BLOCK = { width: TILE + 12, height: TILE + RISE + 12, dx: -6, dy: -RISE } as const;

function block(ctx: Ctx, [top, front, light]: readonly string[], radius: number): void {
  box(ctx, 9, RISE + 8, TILE - 2, TILE - 2, radius, "#00000030");
  box(ctx, 7, RISE + 2, TILE - 2, TILE - 3, radius, front!);
  box(ctx, 7, 1, TILE - 2, TILE - 3, radius, light!);
  box(ctx, 7, 4, TILE - 2, TILE - 6, radius, top!);
}

export function drawWall(ctx: Ctx, arena: ArenaId): void {
  block(ctx, THEMES[arena].wall, arena === "snow" ? 13 : 10);
  if (arena === "garden") {
    box(ctx, 15, 13, TILE - 18, TILE - 24, 7, "#b8bfca");
    shape(ctx, "M8 20C8 6 14 4 26 4C24 12 18 12 18 20C14 28 10 26 8 20Z", "#7cbb55");
    shape(ctx, "M68 66C68 74 60 78 50 76C50 68 60 70 62 62Z", "#7cbb55");
    line(ctx, [20, 72, 34, 72], 3, "#747d8d");
  } else if (arena === "snow") {
    shape(
      ctx,
      "M8 16C8 4 16 1 38 1S68 4 68 16C62 24 58 14 50 19S38 24 31 17S14 25 8 16Z",
      "#ffffff",
    );
    line(ctx, [20, 46, 34, 32], 5, "#e6faff");
    line(ctx, [30, 50, 38, 42], 4, "#e6faff");
    line(ctx, [54, 68, 60, 76], 4, "#8fd0ee");
  } else {
    const vein = [18, 10, 26, 22, 20, 34, 34, 44, 30, 60, 38, 72];
    line(ctx, vein, 7, "#a83a17");
    line(ctx, vein, 3, "#ffa42b");
    line(ctx, [34, 44, 52, 36, 58, 22], 5, "#a83a17");
    line(ctx, [34, 44, 52, 36, 58, 22], 2, "#ffa42b");
  }
}

export function drawCrate(ctx: Ctx, arena: ArenaId): void {
  const [top, front, light] = THEMES[arena].crate;
  const colors = arena === "snow" ? ["#c88a5a", front, "#e0ab7c"] : [top, front, light];
  block(ctx, colors, 7);
  box(ctx, 14, 11, TILE - 16, TILE - 20, 4, front);
  box(ctx, 17, 14, TILE - 22, TILE - 26, 3, colors[0]!);
  line(ctx, [22, 19, 54, 47], 8, front);
  line(ctx, [22, 18, 54, 46], 5, colors[2]!);
  for (const x of [26, 50]) line(ctx, [x, 64, x, 80], 3, "#00000026");
  for (const [x, y] of [
    [11, 8],
    [65, 8],
    [11, 56],
    [65, 56],
  ] as const) {
    disc(ctx, x, y, 2.4, "#00000045");
  }
  if (arena === "snow") {
    shape(
      ctx,
      "M8 13C8 3 14 1 38 1S68 3 68 13C62 20 56 12 48 15S36 20 28 14S12 21 8 13Z",
      "#ffffff",
    );
  }
}

/** Đá rơi lúc sân thu hẹp: cùng một kiểu ở mọi sân để nhìn là biết. */
export function drawRock(ctx: Ctx): void {
  block(ctx, ["#8d8796", "#55505f", "#b5afbf"], 12);
  shape(ctx, "M14 14 32 8 40 26 22 34Z", "#a29cab");
  shape(ctx, "M46 30 64 26 62 50 44 52Z", "#7a7484");
  line(ctx, [30, 34, 38, 44, 34, 58], 3, "#5d5868");
}

// --- Đồ nhặt và bom ----------------------------------------------------------------

export const ITEM_COLORS: Record<ItemKind, string> = {
  bombs: "#4b6bff",
  fire: "#ff5a2a",
  speed: "#16a56b",
  kick: "#a14be0",
  shield: "#1b9fd8",
};

export function drawItem(ctx: Ctx, kind: ItemKind): void {
  box(ctx, 9, 13, 46, 46, 14, "#00000030");
  box(ctx, 8, 8, 48, 48, 14, "#ffffff");
  box(ctx, 12, 12, 40, 40, 11, ITEM_COLORS[kind]);
  box(ctx, 15, 14, 34, 12, 8, "#ffffff33");
  drawIcon(ctx, kind);
}

function drawIcon(ctx: Ctx, kind: ItemKind): void {
  if (kind === "bombs") {
    disc(ctx, 30, 35, 12, "#171a28");
    disc(ctx, 26, 30, 3.4, "#ffffff");
    line(ctx, [38, 26, 43, 21], 3.4, "#f2d9a8");
    disc(ctx, 44, 19, 3.6, "#ffd94a");
  } else if (kind === "fire") {
    shape(
      ctx,
      "M32 14C34 22 45 26 44 37C43 46 38 50 32 50S20 46 20 37C20 31 24 29 25 24C28 26 29 28 30 30C32 26 33 20 32 14Z",
      "#fff0b8",
    );
    shape(
      ctx,
      "M32 31C33 35 38 37 38 42C38 46 35 48 32 48S26 46 26 42C26 38 31 37 32 31Z",
      "#ff8a1f",
    );
  } else if (kind === "speed") {
    shape(ctx, "M36 13 20 35H30L27 51 45 28H34Z", "#fff3a0");
  } else if (kind === "kick") {
    shape(ctx, "M24 15H36V31C40 35 49 35 49 43V46H24Z", "#ffffff");
    shape(ctx, "M23 46H50V50H23Z", "#ffd94a");
    line(ctx, [14, 26, 19, 26], 3, "#ffffff");
    line(ctx, [12, 34, 19, 34], 3, "#ffffff");
  } else {
    shape(ctx, "M32 14 47 19C47 34 43 44 32 50C21 44 17 34 17 19Z", "#ffffff");
    shape(ctx, "M32 19 42 22.500C42 34 39 41 32 45Z", "#8fdcff");
  }
}

/** Thân bom, chưa có ngòi cháy. Tâm ở giữa khung 64 × 64. */
export function drawBomb(ctx: Ctx, band: string, hot: boolean): void {
  disc(ctx, 32, 36, 23, hot ? "#8e1a12" : "#0e1019");
  disc(ctx, 32, 34, 22.5, hot ? "#e2382a" : "#252a3d");
  ctx.save();
  ctx.beginPath();
  ctx.arc(32, 34, 22.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = band;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(32, 34, 26, 9, 0, 0.1, Math.PI - 0.1);
  ctx.stroke();
  ctx.restore();
  box(ctx, 26, 6, 12, 9, 3, hot ? "#b3281d" : "#3d4460");
  ctx.save();
  ctx.translate(23, 24);
  ctx.rotate(-0.7);
  disc(ctx, 0, 0, 7.5, "#ffffffd9", 4.5);
  ctx.restore();
  disc(ctx, 16, 34, 2, "#ffffffb0");
}
