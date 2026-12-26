import { radiusOf, wrapAngle } from "@/games/snake/body";
import { ITEM_KINDS, type Field, type Food, type Item, type ItemKind } from "@/games/snake/logic";
import { FEAST, GHOST, MAGNET } from "@/games/snake/wire";
import type { Effects } from "../bomber/effects";
import { disc } from "../bomber/sprites";
import type { Stick } from "./controls";
import type { Shape } from "./crawler";
import {
  FOOD_SIZE,
  ITEM_SIZE,
  THEMES,
  foodSprite,
  groundTile,
  itemSprites,
  type Theme,
} from "./sprites";

type Ctx = CanvasRenderingContext2D;
export type Camera = { x: number; y: number; scale: number };
export type Actor = Shape & {
  seat: number;
  aim: number;
  effects: number;
  boost: boolean;
  isLeader: boolean;
};
export type Morsel = Food & { bornAt: number; phase: number };
/** Viên mồi đang bay vào miệng rắn. */
export type Gulp = { x: number; y: number; seat: number; size: number; color: number; at: number };
export type Scene = {
  now: number;
  camera: Camera;
  radius: number;
  isShrinking: boolean;
  actors: Actor[];
  food: Iterable<Morsel>;
  gulps: Gulp[];
  items: Item[];
};

export const GULP_MS = 130;
const foodRadius = (value: number) => 6.5 + Math.min(10, value) * 0.95;

/** Đường cong mượt đi qua trung điểm các đốt. */
function trace(ctx: Ctx, path: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(path[0]!, path[1]!);
  for (let i = 2; i < path.length - 2; i += 2) {
    const [x, y] = [path[i]!, path[i + 1]!];
    ctx.quadraticCurveTo(x, y, (x + path[i + 2]!) / 2, (y + path[i + 3]!) / 2);
  }
  ctx.lineTo(path.at(-2)!, path.at(-1)!);
}

/** Bẻ góc hai lần (Chaikin) cho đuôi cong mềm như phần thân. */
function rounded(points: number[]): number[] {
  let from = points;
  for (let round = 0; round < 2; round++) {
    const next = from.slice(0, 2);
    for (let i = 0; i < from.length - 2; i += 2) {
      const [ax, ay, bx, by] = [from[i]!, from[i + 1]!, from[i + 2]!, from[i + 3]!];
      next.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25);
      next.push(ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75);
    }
    next.push(...from.slice(-2));
    from = next;
  }
  return from;
}

/** Cắt đuôi dài `length` ra khỏi thân: phần thân còn lại và các chấm thon dần của đuôi. */
function splitTail(path: number[], length: number): { body: number[]; tail: number[] } {
  let left = length;
  for (let i = path.length - 2; i >= 4; i -= 2) {
    const far = Math.hypot(path[i]! - path[i - 2]!, path[i + 1]! - path[i - 1]!);
    if (far >= left) {
      const share = left / far;
      const x = path[i]! + (path[i - 2]! - path[i]!) * share;
      const y = path[i + 1]! + (path[i - 1]! - path[i + 1]!) * share;
      return { body: [...path.slice(0, i), x, y], tail: [x, y, ...path.slice(i)] };
    }
    left -= far;
  }
  return { body: path.slice(0, 4), tail: path.slice(2) };
}

export class Renderer {
  private readonly ctx: Ctx;
  private readonly theme: Theme;
  private readonly foods: HTMLCanvasElement[];
  private readonly items: Record<ItemKind, HTMLCanvasElement>;
  private readonly ground: CanvasPattern;
  private readonly tileScale: number;
  private readonly font: string;
  /** Rắn trong suốt vẽ nguyên con ở đây trước, rồi mới dán mờ lên sân. */
  private readonly veil = document.createElement("canvas");
  private ctxNow: Ctx;
  private ratio = 1;
  width = 1;
  height = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly map: HTMLCanvasElement,
    field: Field,
    private readonly colors: string[],
    private readonly names: string[],
    private readonly you: number | null,
  ) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.ctxNow = this.ctx;
    this.theme = THEMES[field];
    this.tileScale = Math.min(2, devicePixelRatio);
    this.foods = this.theme.food.map((color) => foodSprite(color, this.theme.glow, this.tileScale));
    this.items = itemSprites(this.tileScale);
    this.ground = this.ctx.createPattern(groundTile(field, this.tileScale), "repeat")!;
    this.font = getComputedStyle(canvas).fontFamily;
  }

  /** `sharpness` dưới 1 là máy yếu, vẽ ít điểm ảnh hơn. */
  resize(width: number, height: number, sharpness: number): void {
    this.ratio = Math.max(0.75, Math.min(2, devicePixelRatio) * sharpness);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
  }

  toScreen({ x, y, scale }: Camera, px: number, py: number): [number, number] {
    return [(px - x) * scale + this.width / 2, (py - y) * scale + this.height / 2];
  }

  draw(scene: Scene, world: Effects, air: Effects): void {
    const { ctx, ratio, width, height } = this;
    const { camera } = scene;
    const [shakeX, shakeY] = world.offset;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = this.theme.outside;
    ctx.fillRect(0, 0, width, height);
    const zoom = camera.scale * ratio;
    ctx.setTransform(
      zoom,
      0,
      0,
      zoom,
      (width / 2 - camera.x * camera.scale + shakeX * 0.5) * ratio,
      (height / 2 - camera.y * camera.scale + shakeY * 0.5) * ratio,
    );
    const [halfW, halfH] = [width / 2 / camera.scale + 40, height / 2 / camera.scale + 40];
    const sees = (x: number, y: number, margin = 0) =>
      Math.abs(x - camera.x) < halfW + margin && Math.abs(y - camera.y) < halfH + margin;

    this.drawField(scene);
    this.drawFood(scene, sees);
    for (const item of scene.items) {
      if (!sees(item.x, item.y)) continue;
      const size = ITEM_SIZE * (1 + Math.sin(scene.now / 260 + item.id) * 0.06);
      ctx.drawImage(this.items[item.kind], item.x - size / 2, item.y - size / 2, size, size);
    }
    // Con bé vẽ trước, để đầu con lớn không bị thân con bé che.
    const seen = scene.actors
      .filter(({ path }) => {
        for (let i = 0; i < path.length; i += 4) if (sees(path[i]!, path[i + 1]!)) return true;
        return false;
      })
      .sort((a, b) => a.mass - b.mass);
    for (const actor of seen) {
      if (actor.effects & GHOST) this.drawGhost(actor, scene.now);
      else this.drawSnake(actor, scene.now);
    }
    world.draw(ctx, 0, 0, this.font);

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const actor of seen) this.drawName(actor, camera);
    if (scene.isShrinking) this.drawAlarm(scene.now);
    air.draw(ctx, width, height, this.font);
  }

  private drawField({ camera, radius, now, isShrinking }: Scene): void {
    const { ctx, theme } = this;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    this.ground.setTransform(new DOMMatrix().scale(1 / this.tileScale));
    ctx.fillStyle = this.ground;
    ctx.fill();
    // Hàng rào ở xa khung nhìn thì khỏi vẽ.
    const reach = Math.hypot(this.width, this.height) / 2 / camera.scale + 60;
    if (Math.hypot(camera.x, camera.y) + reach < radius) return;
    ctx.lineWidth = 26;
    ctx.strokeStyle = theme.fenceEdge;
    ctx.stroke();
    ctx.lineWidth = 18;
    ctx.strokeStyle = theme.fence[0];
    ctx.stroke();
    ctx.strokeStyle = theme.fence[1];
    const step = (Math.PI * 2 * radius) / Math.round((Math.PI * 2 * radius) / 64);
    ctx.setLineDash([step / 2, step / 2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!isShrinking) return;
    ctx.globalAlpha = 0.35 + Math.sin(now / 130) * 0.25;
    ctx.lineWidth = 40;
    ctx.strokeStyle = "#ff2b2b";
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawFood(
    { now, food, gulps, actors }: Scene,
    sees: (x: number, y: number) => boolean,
  ): void {
    const { ctx } = this;
    const put = (x: number, y: number, r: number, color: number) => {
      const size = (r / 12.4) * FOOD_SIZE;
      ctx.drawImage(this.foods[color]!, x - size / 2, y - size / 2, size, size);
    };
    for (const { x, y, value, color, bornAt, phase } of food) {
      if (!sees(x, y)) continue;
      const age = (now - bornAt) / 260;
      const pop = age >= 1 ? 1 : Math.max(0, 1 + 2.7 * (age - 1) ** 3 + 1.7 * (age - 1) ** 2);
      put(x, y, foodRadius(value) * pop * (1 + Math.sin(now / 320 + phase) * 0.09), color);
    }
    for (const { x, y, seat, size, color, at } of gulps) {
      const eater = actors.find((actor) => actor.seat === seat);
      if (!eater) continue;
      const share = Math.min(1, (now - at) / GULP_MS);
      put(
        x + (eater.x - x) * share,
        y + (eater.y - y) * share,
        foodRadius(size) * (1 - share * 0.6),
        color,
      );
    }
  }

  private drawGhost(actor: Actor, now: number): void {
    const { ctx, canvas, veil } = this;
    if (veil.width !== canvas.width) veil.width = canvas.width;
    if (veil.height !== canvas.height) veil.height = canvas.height;
    const layer = veil.getContext("2d")!;
    layer.setTransform(1, 0, 0, 1, 0, 0);
    layer.clearRect(0, 0, veil.width, veil.height);
    layer.setTransform(ctx.getTransform());
    this.ctxNow = layer;
    this.drawSnake(actor, now);
    this.ctxNow = ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.52 + Math.sin(now / 90) * 0.13;
    ctx.drawImage(veil, 0, 0);
    ctx.restore();
  }

  private drawSnake(actor: Actor, now: number): void {
    const { theme } = this;
    const ctx = this.ctxNow;
    const { path, seat, effects, x, y } = actor;
    const r = radiusOf(actor.mass);
    const color = this.colors[seat]!;
    const isGhost = (effects & GHOST) !== 0;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = "round";
    const split = splitTail(path, r * 4);
    const { body } = split;
    const tail = rounded(split.tail);

    if (!isGhost) {
      ctx.save();
      ctx.translate(r * 0.22, r * 0.36);
      trace(ctx, path);
      ctx.lineWidth = r * 1.9;
      ctx.strokeStyle = theme.shadow;
      ctx.stroke();
      ctx.restore();
    }
    if (actor.boost || effects & FEAST) {
      trace(ctx, body);
      ctx.lineWidth = r * 2 + 16 + Math.sin(now / 60) * 4;
      ctx.strokeStyle = effects & FEAST ? "#ffd54073" : `${color}59`;
      ctx.stroke();
    }

    const dark = `color-mix(in srgb, ${color} 52%, #140c1e)`;
    const light = `color-mix(in srgb, ${color} 58%, #ffffff)`;
    const layer = (widen: number, fill: string) => {
      // Đuôi là chuỗi đoạn ngắn thon dần, vẽ từ chót đuôi vào.
      ctx.strokeStyle = fill;
      const spots = tail.length / 2;
      for (let i = spots - 2; i >= 0; i--) {
        const share = 1 - ((i + 0.5) / spots) * 0.82;
        ctx.beginPath();
        ctx.moveTo(tail[i * 2]!, tail[i * 2 + 1]!);
        ctx.lineTo(tail[i * 2 + 2]!, tail[i * 2 + 3]!);
        ctx.lineWidth = r * 2 * share + widen;
        ctx.stroke();
      }
      trace(ctx, body);
      ctx.lineWidth = r * 2 + widen;
      ctx.stroke();
    };
    layer(5, dark);
    layer(0, color);
    this.drawSkin(body, seat, r, light, dark);
    if (effects & MAGNET) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ff6b5799";
      const pulse = 1 - ((now / 700) % 1);
      ctx.beginPath();
      ctx.arc(x, y, r + 110 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.drawHead(actor, r, color, dark, now);
    ctx.restore();
  }

  /** Bốn kiểu da xen nhau, để hai con màu gần nhau vẫn phân biệt được. */
  private drawSkin(body: number[], seat: number, r: number, light: string, dark: string): void {
    const ctx = this.ctxNow;
    trace(ctx, body);
    const style = seat % 4;
    if (style === 0 || style === 3) {
      ctx.lineCap = "butt";
      ctx.setLineDash([r * 0.6, r * 1.1]);
      ctx.lineDashOffset = -r * 1.5;
      ctx.lineWidth = r * 2;
      ctx.strokeStyle = style === 0 ? light : dark;
      ctx.stroke();
      ctx.lineCap = "round";
    } else if (style === 1) {
      ctx.setLineDash([0.1, r * 1.45]);
      ctx.lineDashOffset = -r * 1.8;
      ctx.lineWidth = r * 0.95;
      ctx.strokeStyle = light;
      ctx.stroke();
    } else {
      ctx.lineWidth = r * 0.7;
      ctx.strokeStyle = light;
      ctx.stroke();
      ctx.lineWidth = r * 0.24;
      ctx.strokeStyle = dark;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  private drawHead(actor: Actor, r: number, color: string, dark: string, now: number): void {
    const ctx = this.ctxNow;
    ctx.save();
    ctx.translate(actor.x, actor.y);
    ctx.rotate(actor.heading);
    // Lưỡi thè ra thụt vào.
    const lick = Math.max(0, Math.sin(now / 210 + actor.seat * 2) - 0.45) * 1.8;
    if (lick > 0) {
      const tip = r * (1.1 + lick * 0.75);
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = r * 0.17;
      ctx.beginPath();
      ctx.moveTo(r * 0.9, 0);
      ctx.lineTo(tip, 0);
      ctx.lineTo(tip + r * 0.28, -r * 0.2);
      ctx.moveTo(tip, 0);
      ctx.lineTo(tip + r * 0.28, r * 0.2);
      ctx.stroke();
    }
    disc(ctx, r * 0.06, 0, r * 1.24 + 2.5, dark, r * 1.16 + 2.5);
    disc(ctx, r * 0.06, 0, r * 1.24, color, r * 1.16);
    const look = Math.max(-1.1, Math.min(1.1, wrapAngle(actor.aim - actor.heading)));
    const [px, py] = [Math.cos(look) * r * 0.17, Math.sin(look) * r * 0.17];
    for (const side of [-1, 1]) {
      const [ex, ey] = [r * 0.42, side * r * 0.56];
      disc(ctx, ex, ey, r * 0.47, dark);
      disc(ctx, ex, ey, r * 0.41, "#ffffff");
      disc(ctx, ex + px, ey + py, r * 0.23, "#17121f");
      disc(ctx, ex + px + r * 0.06, ey + py - r * 0.07, r * 0.07, "#ffffff");
    }
    ctx.restore();
    if (actor.isLeader) this.drawCrown(actor, r);
  }

  private drawCrown({ x, y }: Actor, r: number): void {
    const ctx = this.ctxNow;
    ctx.save();
    ctx.translate(x, y - r * 1.35);
    ctx.scale(r / 14, r / 14);
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    for (const [cx, cy] of [
      [-15, -14],
      [-6, -7],
      [0, -18],
      [6, -7],
      [15, -14],
      [13, 0],
    ] as const)
      ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#7a4a00";
    ctx.stroke();
    ctx.fillStyle = "#ffd23c";
    ctx.fill();
    disc(ctx, 0, -5, 2.4, "#e8463c");
    ctx.restore();
  }

  private drawName(actor: Actor, camera: Camera): void {
    if (actor.seat === this.you) return;
    const { ctx } = this;
    const r = radiusOf(actor.mass);
    const [x, y] = this.toScreen(camera, actor.x, actor.y + r * 1.4);
    ctx.font = `700 13px ${this.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#12142aCC";
    ctx.strokeText(this.names[actor.seat]!, x, y + 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(this.names[actor.seat]!, x, y + 3);
    ctx.textBaseline = "alphabetic";
  }

  /** Mép màn hình ửng đỏ lúc hàng rào đang siết lại. */
  private drawAlarm(now: number): void {
    const { ctx, width, height } = this;
    const [x, y] = [width / 2, height / 2];
    const reach = Math.hypot(x, y);
    const tint = ctx.createRadialGradient(x, y, reach * 0.62, x, y, reach);
    tint.addColorStop(0, "#ff2b2b00");
    tint.addColorStop(1, "#ff2b2b");
    ctx.globalAlpha = 0.24 + Math.sin(now / 300) * 0.1;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  drawStick({ x, y, toX, toY }: Stick, isBoosting: boolean): void {
    const { ctx } = this;
    const [dx, dy] = [toX - x, toY - y];
    const pull = Math.min(1, 52 / Math.max(1, Math.hypot(dx, dy)));
    disc(ctx, x, y, 52, "#0b102238");
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#ffffff8c";
    ctx.beginPath();
    ctx.arc(x, y, 52, 0, Math.PI * 2);
    ctx.stroke();
    disc(ctx, x + dx * pull, y + dy * pull, 24, isBoosting ? "#ffb01fe6" : "#ffffffd9");
  }

  /** Bản đồ nhỏ: cả sân, ai đang ở đâu, vật phẩm nằm chỗ nào. */
  drawMap({ actors, items, radius }: Scene, fullRadius: number): void {
    const { map } = this;
    const size = Math.round(map.clientWidth * Math.min(2, devicePixelRatio));
    if (size === 0) return;
    if (map.width !== size) map.width = map.height = size;
    const ctx = map.getContext("2d")!;
    const scale = (size / 2 - 3) / fullRadius;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.setTransform(scale, 0, 0, scale, size / 2, size / 2);
    disc(ctx, 0, 0, radius, "#0b1022b8");
    ctx.lineWidth = 34;
    ctx.strokeStyle = this.theme.fence[1];
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    for (const { x, y, kind } of items) {
      if (ITEM_KINDS.includes(kind)) disc(ctx, x, y, 34, "#ffffff8c");
    }
    ctx.lineCap = ctx.lineJoin = "round";
    for (const { path, seat, x, y } of actors) {
      const isYou = seat === this.you;
      trace(ctx, path);
      ctx.lineWidth = isYou ? 62 : 46;
      ctx.strokeStyle = this.colors[seat]!;
      ctx.stroke();
      if (isYou) {
        disc(ctx, x, y, 92, "#ffffff");
        disc(ctx, x, y, 62, this.colors[seat]!);
      }
    }
  }
}
