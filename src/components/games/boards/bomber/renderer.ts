import { CELLS, COLS, ROWS, layoutOf, type ArenaId } from "@/games/bomber/arenas";
import type { BomberView } from "@/games/bomber/game";
import {
  BURN_TICKS,
  DIRS,
  FUSE_TICKS,
  ITEM_KINDS,
  SKY,
  UNIT,
  fallTick,
  type Blast,
  type Dir,
  type ItemKind,
} from "@/games/bomber/logic";
import type { Effects } from "./effects";
import {
  BLOCK,
  FRAME,
  HEIGHT,
  RISE,
  TILE,
  WIDTH,
  THEMES,
  disc,
  drawBomb,
  drawCrate,
  drawGround,
  drawItem,
  drawRock,
  drawWall,
  line,
  box,
  makeCanvas,
} from "./sprites";

type Ctx = CanvasRenderingContext2D;
type Sprites = {
  ground: HTMLCanvasElement;
  wall: HTMLCanvasElement;
  crate: HTMLCanvasElement;
  rock: HTMLCanvasElement;
  items: Record<ItemKind, HTMLCanvasElement>;
  bombs: { cold: HTMLCanvasElement; hot: HTMLCanvasElement }[];
  skyBomb: { cold: HTMLCanvasElement; hot: HTMLCanvasElement };
  glow: HTMLCanvasElement;
  scorch: HTMLCanvasElement;
  flames: HTMLCanvasElement;
};

export type Actor = {
  seat: number;
  /** Toạ độ theo đơn vị của luật chơi (100 mỗi ô). */
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
};
export type Scene = {
  view: BomberView;
  /** Nhịp hiện tại, có phần lẻ. */
  tick: number;
  seconds: number;
  actors: Actor[];
  bombs: { x: number; y: number; owner: number; boomAt: number }[];
  scorches: { cell: number; at: number }[];
  you: number | null;
  names: string[];
};

const MAX_RATIO = 2;
const WARNING_TICKS = 24;
const DROP_TICKS = 7;
const HEAD = 23;

/** Đơn vị của luật chơi → điểm trên khung vẽ (tâm ô). */
export const toX = (x: number) => FRAME.left + (x / UNIT + 0.5) * TILE;
export const toY = (y: number) => FRAME.top + (y / UNIT + 0.5) * TILE;
const cellX = (cell: number) => FRAME.left + (cell % COLS) * TILE;
const cellY = (cell: number) => FRAME.top + Math.floor(cell / COLS) * TILE;

export class Renderer {
  private readonly ctx: Ctx;
  private readonly font: string;
  private scale = 0;
  private arena: ArenaId | null = null;
  private sprites: Sprites | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly colors: string[],
    private readonly faces: (CanvasImageSource | null)[],
    private readonly effects: Effects,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.font = getComputedStyle(canvas).fontFamily;
  }

  itemIcon(kind: ItemKind): CanvasImageSource | undefined {
    return this.sprites?.items[kind];
  }

  setFace(seat: number, face: CanvasImageSource): void {
    this.faces[seat] = face;
  }

  /** Vẽ lại các hình có sẵn khi đổi sân hoặc đổi cỡ màn hình. */
  private prepare(arena: ArenaId): Sprites {
    const width = this.canvas.clientWidth || WIDTH;
    const scale = (width * Math.min(devicePixelRatio || 1, MAX_RATIO)) / WIDTH;
    if (this.sprites && this.arena === arena && Math.abs(scale - this.scale) < 0.004) {
      return this.sprites;
    }
    this.scale = scale;
    this.arena = arena;
    this.canvas.width = Math.round(WIDTH * scale);
    this.canvas.height = Math.round(HEIGHT * scale);
    const block = (draw: (ctx: Ctx) => void) => makeCanvas(BLOCK.width, BLOCK.height, scale, draw);
    const tile = (draw: (ctx: Ctx) => void) => makeCanvas(TILE, TILE, scale, draw);
    const bomb = (band: string) => ({
      cold: tile((ctx) => drawBomb(ctx, band, false)),
      hot: tile((ctx) => drawBomb(ctx, band, true)),
    });
    this.sprites = {
      ground: makeCanvas(WIDTH, HEIGHT, scale, (ctx) => drawGround(ctx, arena)),
      wall: block((ctx) => drawWall(ctx, arena)),
      crate: block((ctx) => drawCrate(ctx, arena)),
      rock: block(drawRock),
      items: Object.fromEntries(
        ITEM_KINDS.map((kind) => [kind, tile((ctx) => drawItem(ctx, kind))]),
      ) as Record<ItemKind, HTMLCanvasElement>,
      bombs: this.colors.map(bomb),
      skyBomb: bomb("#ffffff"),
      glow: makeCanvas(256, 256, 1, drawGlow),
      scorch: makeCanvas(TILE * 1.5, TILE * 1.5, scale, (ctx) =>
        drawScorch(ctx, THEMES[arena].scorch),
      ),
      flames: makeCanvas(WIDTH, HEIGHT, scale, () => undefined),
    };
    return this.sprites;
  }

  draw(scene: Scene): void {
    const sprites = this.prepare(scene.view.arena);
    const { ctx, scale } = this;
    const { view, tick } = scene;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.drawImage(sprites.ground, 0, 0, WIDTH, HEIGHT);
    const [shakeX, shakeY] = this.effects.offset;
    ctx.setTransform(scale, 0, 0, scale, shakeX * scale, shakeY * scale);
    // Rung cả nền; viền ngoài vẽ sẵn ở trên nên không hở mép.
    if (shakeX || shakeY) ctx.drawImage(sprites.ground, 0, 0, WIDTH, HEIGHT);

    for (const { cell, at } of scene.scorches) {
      ctx.globalAlpha = Math.max(0, 0.6 * (1 - (tick - at) / SCORCH_TICKS));
      ctx.drawImage(
        sprites.scorch,
        cellX(cell) - TILE / 4,
        cellY(cell) - TILE / 4,
        TILE * 1.5,
        TILE * 1.5,
      );
    }
    ctx.globalAlpha = 1;
    this.drawWarnings(scene);

    if (view.blasts.length > 0) this.paintFlames(sprites.flames, view.blasts, scene);
    for (let row = 0; row < ROWS; row++) this.drawRow(sprites, scene, row);
    this.drawFalling(sprites, scene);
    if (view.blasts.length > 0) this.drawLight(sprites.glow, scene);
    this.effects.draw(ctx, WIDTH, HEIGHT, this.font);
    for (const actor of scene.actors) this.drawTag(scene, actor);
  }

  /** Từng hàng từ trên xuống, để khối ở hàng dưới che chân người đứng hàng trên. */
  private drawRow(sprites: Sprites, scene: Scene, row: number): void {
    const { ctx } = this;
    const { view, seconds, tick } = scene;
    const layout = layoutOf(view.arena);
    for (let col = 0; col < COLS; col++) {
      const cell = row * COLS + col;
      const tile = view.grid[cell];
      if (tile === ".") continue;
      // Tường không có trong sân gốc là đá vừa rơi xuống.
      const solid = layout[cell] === "#" ? sprites.wall : sprites.rock;
      const image = tile === "x" ? sprites.crate : solid;
      this.block(image, cellX(cell), cellY(cell));
    }
    for (const { cell, kind, at } of view.items) {
      if (Math.floor(cell / COLS) !== row) continue;
      const age = Math.max(0, tick - at) / 6;
      const pop = age < 1 ? 1 - (1 - age) ** 3 * Math.cos(age * 7) : 1;
      const lift = Math.sin(seconds * 3.4 + cell) * 3;
      this.sprite(sprites.items[kind], cellX(cell) + 32, cellY(cell) + 30 + lift, pop, pop);
    }
    for (const bomb of scene.bombs) {
      if (Math.round(bomb.y / UNIT) === row) this.drawBombAt(sprites, scene, bomb);
    }
    if (view.blasts.length > 0) {
      const { scale } = this;
      const top = FRAME.top + row * TILE;
      ctx.drawImage(
        sprites.flames,
        0,
        top * scale,
        sprites.flames.width,
        TILE * scale,
        0,
        top,
        WIDTH,
        TILE,
      );
    }
    const standing = scene.actors
      .filter((actor) => Math.round(actor.y / UNIT) === row)
      .sort((a, b) => a.y - b.y);
    for (const actor of standing) this.drawActor(scene, actor);
  }

  private block(image: HTMLCanvasElement, x: number, y: number): void {
    this.ctx.drawImage(image, x + BLOCK.dx, y + BLOCK.dy, BLOCK.width, BLOCK.height);
  }

  /** Dán ảnh 64 × 64 có tâm ở (x, y), co giãn quanh đáy cho có độ nảy. */
  private sprite(image: CanvasImageSource, x: number, y: number, sx: number, sy: number): void {
    const [w, h] = [TILE * sx, TILE * sy];
    this.ctx.drawImage(image, x - w / 2, y + TILE / 2 - h, w, h);
  }

  private drawBombAt(sprites: Sprites, { tick, seconds }: Scene, bomb: Scene["bombs"][number]) {
    const { ctx } = this;
    const [x, y] = [toX(bomb.x), toY(bomb.y)];
    const left = bomb.boomAt - tick;
    const urgency = Math.min(1, Math.max(0, 1 - left / FUSE_TICKS));
    // Càng gần nổ càng đập nhanh.
    const pulse = Math.sin(seconds * (7 + urgency * 16));
    const height = bomb.owner === SKY ? Math.max(0, left - 24) * 42 : 0;
    const size = 1 + pulse * 0.06 + urgency * 0.07;
    disc(ctx, x, y + 21, Math.max(6, 22 - height / 30), "#00000045", Math.max(2, 7 - height / 90));
    const hot = left < 16 && Math.floor(left / 2.5) % 2 === 0;
    const set = sprites.bombs[bomb.owner] ?? sprites.skyBomb;
    this.sprite(hot ? set.hot : set.cold, x, y - 4 - height, size, 2 - size + urgency * 0.12);
    if (height > 0) return;
    const [fx, fy] = [x + 10 - urgency * 6, y - 38 * size + urgency * 7];
    line(ctx, [x, y - 30 * size, x + 3, fy + 3, fx, fy], 4, "#c9a06a");
    const flare = 6 + Math.random() * 4;
    disc(ctx, fx, fy, flare, "#ff9a2e");
    disc(ctx, fx, fy, flare * 0.6, "#fff6c9");
    for (let i = 0; i < 3; i++) {
      const angle = Math.random() * Math.PI * 2;
      const reach = 8 + Math.random() * 9;
      line(
        ctx,
        [fx, fy, fx + Math.cos(angle) * reach, fy + Math.sin(angle) * reach],
        1.8,
        "#ffe27a",
      );
    }
  }

  // --- Lửa ---------------------------------------------------------------------

  private paintFlames(canvas: HTMLCanvasElement, blasts: Blast[], { tick, seconds }: Scene): void {
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    // Vẽ hết lớp ngoài của mọi vụ nổ rồi mới tới lớp trong, để chỗ giao nhau liền một khối.
    for (const [width, color] of FLAME_LAYERS) {
      ctx.fillStyle = color;
      for (const blast of blasts) {
        const age = Math.max(0, tick - blast.at) / BURN_TICKS;
        if (age < 1) flameShape(ctx, blast, age, width, seconds);
      }
    }
  }

  private drawLight(glow: HTMLCanvasElement, { view, tick }: Scene): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const { cell, arms, at } of view.blasts) {
      const age = Math.max(0, tick - at) / BURN_TICKS;
      if (age >= 1) continue;
      ctx.globalAlpha = 0.5 * (1 - age);
      const size = TILE * (2.6 + Math.max(...arms) * 1.3);
      const [x, y] = [cellX(cell) + TILE / 2, cellY(cell) + TILE / 2];
      ctx.drawImage(glow, x - size / 2, y - size / 2, size, size);
    }
    ctx.restore();
  }

  // --- Đá rơi --------------------------------------------------------------------

  private drawWarnings({ view, tick, seconds }: Scene): void {
    if (view.overAt !== null || tick < view.shrinkAt - WARNING_TICKS) return;
    const { ctx } = this;
    for (let cell = 0; cell < CELLS; cell++) {
      const left = this.fallsIn(view, cell, tick);
      if (left === null || left > WARNING_TICKS) continue;
      const near = 1 - left / WARNING_TICKS;
      ctx.globalAlpha = 0.25 + near * 0.35 + Math.sin(seconds * 18) * 0.08;
      box(ctx, cellX(cell) + 3, cellY(cell) + 3, TILE - 6, TILE - 6, 10, "#ff3b2f");
      ctx.globalAlpha = 0.55 * near;
      disc(ctx, cellX(cell) + 32, cellY(cell) + 34, 30 * near, "#000000", 22 * near);
    }
    ctx.globalAlpha = 1;
  }

  private drawFalling(sprites: Sprites, { view, tick }: Scene): void {
    if (view.overAt !== null || tick < view.shrinkAt - DROP_TICKS) return;
    for (let cell = 0; cell < CELLS; cell++) {
      const left = this.fallsIn(view, cell, tick);
      if (left === null || left > DROP_TICKS) continue;
      this.block(sprites.rock, cellX(cell), cellY(cell) - (left / DROP_TICKS) ** 1.6 * 420);
    }
  }

  private fallsIn(view: BomberView, cell: number, tick: number): number | null {
    if (view.grid[cell] === "#") return null;
    const left = fallTick(view, cell) - tick;
    return left > -2 ? Math.max(0, left) : null;
  }

  // --- Nhân vật --------------------------------------------------------------------

  private drawActor({ view, tick, seconds, you }: Scene, actor: Actor): void {
    const { ctx } = this;
    const fighter = view.players[actor.seat]!;
    const color = this.colors[actor.seat]!;
    const x = toX(actor.x);
    let y = toY(actor.y);
    if (!fighter.alive) {
      this.drawGhost(actor, x, y, (tick - fighter.diedAt!) / 20);
      return;
    }
    const won = view.overAt !== null;
    const hop = won ? Math.abs(Math.sin(seconds * 6)) * 24 : 0;
    const stride = actor.moving && !won ? seconds * (15 + fighter.speed * 1.6) : 0;
    const bob = stride ? Math.abs(Math.sin(stride)) * 4 : Math.sin(seconds * 3 + actor.seat) * 1.2;
    const [dx, dy] = DIRS[actor.dir];

    disc(ctx, x, y + 22, 21 - hop / 4, "#00000040", 8 - hop / 8);
    if (actor.seat === you) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y + 22, 25, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Vừa vỡ khiên thì nhấp nháy, báo là đang bất tử.
    if (tick > 0 && tick < fighter.safeUntil && Math.floor(tick) % 4 < 2) ctx.globalAlpha = 0.45;
    y -= hop;

    // Chân: đi ngang thì bước trước sau, đi dọc thì nhấc lên xuống.
    for (const side of [-1, 1]) {
      const swing = Math.sin(stride) * side * (stride ? 1 : 0);
      disc(ctx, x + side * 8 + dx * swing * 8, y + 20 - Math.max(0, swing) * 6, 7.5, "#262b3f", 6);
    }
    const top = y - bob;
    for (const side of [-1, 1]) {
      const swing = won ? -16 : Math.sin(stride + Math.PI) * side * 6;
      disc(ctx, x + side * 17, top + 7 + (won ? swing : Math.abs(dy) * swing), 6, "#ffffff");
      disc(ctx, x + side * 14, top + 5 + (won ? swing * 0.4 : 0), 6, color);
    }
    box(ctx, x - 14, top - 6, 28, 25, 11, color);
    box(ctx, x - 14, top + 8, 28, 5, 2, "#00000038");
    box(ctx, x - 4, top + 7, 8, 7, 2, "#ffd94a");

    this.drawHead(actor.seat, x + dx * 3, top - 21 + dy * 2, color);
    ctx.globalAlpha = 1;
    if (fighter.shield) this.drawShield(x, top - 8, seconds);
    if (won) drawCrown(ctx, x + dx * 3, top - 47);
  }

  private drawHead(seat: number, x: number, y: number, color: string): void {
    const { ctx } = this;
    line(ctx, [x, y - HEAD, x, y - HEAD - 8], 4, "#262b3f");
    disc(ctx, x, y - HEAD - 11, 6, color);
    disc(ctx, x - 2, y - HEAD - 13, 2, "#ffffffb0");
    disc(ctx, x, y, HEAD + 3, "#ffffff");
    disc(ctx, x, y + 1.5, HEAD + 0.5, color);
    const face = this.faces[seat];
    if (face) ctx.drawImage(face, x - HEAD, y - HEAD, HEAD * 2, HEAD * 2);
    ctx.strokeStyle = "#ffffff90";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, HEAD - 3, Math.PI * 1.1, Math.PI * 1.45);
    ctx.stroke();
  }

  private drawShield(x: number, y: number, seconds: number): void {
    const { ctx } = this;
    const radius = 38 + Math.sin(seconds * 4) * 1.5;
    disc(ctx, x, y, radius, "#6fd3ff30");
    ctx.strokeStyle = "#9be4ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    line(ctx, [x - 24, y - 16, x - 15, y - 26], 5, "#ffffffc0");
  }

  /** Bị loại: hồn mang vòng sáng bay lên rồi tan. */
  private drawGhost({ seat }: Actor, x: number, y: number, seconds: number): void {
    const { ctx } = this;
    const progress = seconds / 2.4;
    if (progress >= 1 || progress < 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, seconds * 5) * (1 - progress ** 2) * 0.9;
    ctx.translate(x + Math.sin(seconds * 5) * 8, y - 20 - progress * 88);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 25, Math.PI, 0);
    ctx.lineTo(25, 26);
    for (let i = 0; i < 4; i++) {
      const right = 25 - i * 12.5;
      ctx.quadraticCurveTo(right - 3, 36, right - 6.25, 27);
      ctx.quadraticCurveTo(right - 9, 20, right - 12.5, 26);
    }
    ctx.closePath();
    ctx.fill();
    const face = this.faces[seat];
    if (face) ctx.drawImage(face, -19, -19, 38, 38);
    ctx.strokeStyle = "#ffd94a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -35, 15, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** Lúc đếm ngược hiện tên trên đầu mọi người, để biết ai đứng góc nào. */
  private drawTag({ view, tick, names, you, seconds }: Scene, { seat, x, y }: Actor): void {
    const fade = Math.min(1, (30 - tick) / 16);
    if (fade <= 0 || !view.players[seat]!.alive) return;
    const { ctx } = this;
    const mine = seat === you;
    const px = Math.min(Math.max(toX(x), 78), WIDTH - 78);
    const py = toY(y) - 74 + (mine ? Math.sin(seconds * 6) * 4 : 0);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.font = `800 21px ${this.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const text = shorten(ctx, names[seat] ?? "", 128);
    const width = ctx.measureText(text).width + 24;
    box(ctx, px - width / 2, py - 16, width, 32, 16, mine ? "#ffd94a" : "#171a28e0");
    if (mine) {
      ctx.beginPath();
      ctx.moveTo(px - 8, py + 14);
      ctx.lineTo(px + 8, py + 14);
      ctx.lineTo(px, py + 24);
      ctx.fill();
    }
    ctx.fillStyle = mine ? "#2b1f00" : "#ffffff";
    ctx.fillText(text, px, py + 1);
    ctx.restore();
  }
}

export const SCORCH_TICKS = 240;

const FLAME_LAYERS = [
  [31, "#f0441b"],
  [24, "#ff8c1f"],
  [16, "#ffd23e"],
  [8, "#fffbe2"],
] as const;

/** Một lớp lửa: khối tròn ở giữa và bốn lưỡi, mép gợn liên tục. */
function flameShape(ctx: Ctx, blast: Blast, age: number, width: number, seconds: number): void {
  const [cx, cy] = [cellX(blast.cell) + TILE / 2, cellY(blast.cell) + TILE / 2];
  const grow = Math.min(1, age / 0.14);
  // Cuối đời lửa mảnh dần rồi tắt.
  const body = width * (age < 0.5 ? 1 : 1 - ((age - 0.5) / 0.5) ** 2) * (0.7 + grow * 0.3);
  if (body < 0.5) return;
  ctx.beginPath();
  ctx.arc(cx, cy, body * (1.18 + Math.sin(seconds * 40) * 0.05), 0, Math.PI * 2);
  ctx.fill();
  blast.arms.forEach((arm, dir) => {
    if (arm === 0) return;
    const [dx, dy] = DIRS[dir as Dir];
    const length = (arm * TILE + TILE * 0.42) * grow - (31 - width) * 0.9;
    if (length <= 0) return;
    const steps = Math.ceil(length / 12);
    const wave = (step: number, side: number) => {
      const along = step / steps;
      const taper = along > 0.72 ? Math.sqrt(Math.max(0, 1 - ((along - 0.72) / 0.28) ** 2)) : 1;
      const wobble = 1 + 0.17 * Math.sin(step * 1.7 + side * 2 - seconds * 46 + dir);
      return body * taper * wobble * side;
    };
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const point = (step: number, side: number) => {
      const [along, across] = [(step / steps) * length, wave(step, side)];
      ctx.lineTo(cx + dx * along - dy * across, cy + dy * along + dx * across);
    };
    for (let step = 0; step <= steps; step++) point(step, 1);
    for (let step = steps; step >= 0; step--) point(step, -1);
    ctx.fill();
  });
}

function drawGlow(ctx: Ctx): void {
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "#ffb24d");
  gradient.addColorStop(0.4, "#ff7a1f66");
  gradient.addColorStop(1, "#ff5a0000");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
}

function drawScorch(ctx: Ctx, color: string): void {
  const middle = TILE * 0.75;
  const gradient = ctx.createRadialGradient(middle, middle, 4, middle, middle, middle);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.45, `${color}b0`);
  gradient.addColorStop(1, `${color}00`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, TILE * 1.5, TILE * 1.5);
}

function drawCrown(ctx: Ctx, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffc928";
  ctx.fill(new Path2D("M-20 8-24-14-11-4 0-20 11-4 24-14 20 8Z"));
  ctx.fillStyle = "#e09a10";
  ctx.fillRect(-20, 5, 40, 6);
  for (const [cx, cy, color] of [
    [-24, -15, "#ff5a5a"],
    [0, -21, "#4dc3ff"],
    [24, -15, "#ff5a5a"],
  ] as const) {
    disc(ctx, cx, cy, 4, color);
  }
  ctx.restore();
}

function shorten(ctx: Ctx, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export const cellCenter = (cell: number): [number, number] => [
  cellX(cell) + TILE / 2,
  cellY(cell) + TILE / 2 - RISE / 4,
];
