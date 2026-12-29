import type { Camera } from "three";
import { Vector3 } from "three";
import { BASES, COLUMNS, FIELDS, ROWS, type MapId, type Spot } from "@/games/tanks/field";
import type { TanksView } from "@/games/tanks/wire";
import { GIFT_COLORS } from "./scene/props";
import { eachTile } from "./scene/ground";

export type Tag = Spot & {
  height: number;
  name: string | null;
  color: string;
  /** 0 tới 1; `null` là không vẽ thanh máu. */
  health: number | null;
  level: number;
  isBig: boolean;
  isMe?: boolean;
};
export type Blip = Spot & { color: string; isMe: boolean; isFoe: boolean };
type Rising = Spot & { text: string; color: string; size: number; age: number; drift: number };
const LIFE = 0.95;

const PLAN_COLORS: Record<MapId, { ground: string; brick: string }> = {
  meadow: { ground: "#5a9a45", brick: "#c1623c" },
  desert: { ground: "#c99d5e", brick: "#8e5a30" },
  snow: { ground: "#c9d9ea", brick: "#a05a4a" },
};

/** Lớp vẽ phẳng đè lên cảnh 3D: tên, thanh máu, số sát thương, tâm ngắm và bản đồ nhỏ. */
export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly plan: CanvasRenderingContext2D;
  private readonly risings: Rising[] = [];
  private readonly spot = new Vector3();
  private width = 1;
  private height = 1;
  private ratio = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly planCanvas: HTMLCanvasElement,
    private readonly map: MapId,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.plan = planCanvas.getContext("2d")!;
  }

  resize(width: number, height: number): void {
    this.ratio = Math.min(2, devicePixelRatio);
    [this.width, this.height] = [width, height];
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    this.planCanvas.width = Math.round((this.planCanvas.clientWidth || 150) * this.ratio);
    this.planCanvas.height = Math.round((this.planCanvas.width * ROWS) / COLUMNS);
  }

  clear(): void {
    this.risings.length = 0;
  }

  rise({ x, z }: Spot, text: string, color: string, size = 20): void {
    // Bắn dồn vào một xe thì các số cộng lại cho đỡ rối.
    const near = this.risings.find(
      (each) => each.color === color && each.age < 0.18 && Math.hypot(each.x - x, each.z - z) < 1.2,
    );
    if (near && /^\d+$/.test(near.text) && /^\d+$/.test(text)) {
      near.text = String(Number(near.text) + Number(text));
      return;
    }
    if (this.risings.length > 28) this.risings.shift();
    this.risings.push({ x, z, text, color, size, age: 0, drift: (Math.random() - 0.5) * 26 });
  }

  private toScreen(camera: Camera, x: number, y: number, z: number): [number, number] | null {
    this.spot.set(x, y, z).project(camera);
    if (this.spot.z > 1) return null;
    return [((this.spot.x + 1) / 2) * this.width, ((1 - this.spot.y) / 2) * this.height];
  }

  draw(
    camera: Camera,
    elapsed: number,
    tags: readonly Tag[],
    aim: (Spot & { from: Spot; reload: number; isAuto: boolean }) | null,
  ): void {
    const { ctx } = this;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    if (aim) this.drawAim(camera, aim);
    for (const tag of tags) this.drawTag(camera, tag);
    for (let i = this.risings.length - 1; i >= 0; i--) {
      const rising = this.risings[i]!;
      rising.age += elapsed;
      const part = rising.age / LIFE;
      if (part >= 1) {
        this.risings.splice(i, 1);
        continue;
      }
      const at = this.toScreen(camera, rising.x, 1.5, rising.z);
      if (!at) continue;
      const grow = part < 0.14 ? 0.6 + (part / 0.14) * 0.65 : Math.max(1, 1.25 - part * 0.6);
      ctx.globalAlpha = part > 0.65 ? (1 - part) / 0.35 : 1;
      ctx.font = `900 ${Math.round(rising.size * grow)}px system-ui, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgb(20 12 8 / 0.85)";
      const [x, y] = [at[0] + rising.drift * part, at[1] - 46 * (1 - (1 - part) ** 2)];
      ctx.strokeText(rising.text, x, y);
      ctx.fillStyle = rising.color;
      ctx.fillText(rising.text, x, y);
      ctx.globalAlpha = 1;
    }
  }

  private drawTag(
    camera: Camera,
    { x, z, height, name, color, health, level, isBig, isMe }: Tag,
  ): void {
    const at = this.toScreen(camera, x, height, z - 0.5);
    if (!at) return;
    const { ctx } = this;
    const [left, top] = at;
    const wide = isBig ? 104 : 46;
    if (health !== null) {
      const tall = isBig ? 9 : 6;
      ctx.fillStyle = "rgb(12 14 22 / 0.78)";
      ctx.beginPath();
      ctx.roundRect(left - wide / 2 - 1.5, top - tall - 1.5, wide + 3, tall + 3, 3);
      ctx.fill();
      ctx.fillStyle = health < 0.3 ? "#ff4b3a" : color;
      ctx.beginPath();
      ctx.roundRect(left - wide / 2, top - tall, Math.max(2, wide * health), tall, 2);
      ctx.fill();
      ctx.fillStyle = "rgb(255 255 255 / 0.35)";
      ctx.fillRect(left - wide / 2, top - tall, wide * health, tall * 0.35);
    }
    if (isMe) {
      // Mũi tên vàng cho dễ tìm xe mình giữa đám đông.
      const tip = top - 11 - Math.abs(Math.sin(performance.now() / 260)) * 4;
      ctx.beginPath();
      ctx.moveTo(left - 8, tip - 10);
      ctx.lineTo(left + 8, tip - 10);
      ctx.lineTo(left, tip);
      ctx.closePath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgb(12 14 22 / 0.8)";
      ctx.stroke();
      ctx.fillStyle = "#ffe14a";
      ctx.fill();
    }
    if (!name) return;
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgb(12 14 22 / 0.8)";
    ctx.fillStyle = "#ffffff";
    const label = `${name.length > 14 ? `${name.slice(0, 13)}…` : name}${level > 0 ? ` ${"★".repeat(level)}` : ""}`;
    ctx.strokeText(label, left, top - 11);
    ctx.fillText(label, left, top - 11);
  }

  private drawAim(
    camera: Camera,
    { x, z, from, reload, isAuto }: Spot & { from: Spot; reload: number; isAuto: boolean },
  ): void {
    const at = this.toScreen(camera, x, 0.7, z);
    const start = this.toScreen(camera, from.x, 0.7, from.z);
    if (!at || !start) return;
    const { ctx } = this;
    const [dx, dy] = [at[0] - start[0], at[1] - start[1]];
    const far = Math.hypot(dx, dy) || 1;
    ctx.save();
    ctx.setLineDash([3, 9]);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgb(255 255 255 / 0.5)";
    ctx.beginPath();
    ctx.moveTo(
      start[0] + (dx / far) * Math.min(46, far),
      start[1] + (dy / far) * Math.min(46, far),
    );
    ctx.lineTo(at[0], at[1]);
    ctx.stroke();
    ctx.restore();
    if (isAuto) return;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgb(12 14 22 / 0.55)";
    ctx.beginPath();
    ctx.arc(at[0], at[1], 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = reload >= 1 ? "#ffe14a" : "#ffffff";
    ctx.beginPath();
    ctx.arc(at[0], at[1], 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * reload);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(at[0], at[1], 2.6, 0, 7);
    ctx.fill();
  }

  drawPlan(view: TanksView, blips: readonly Blip[], seconds: number): void {
    const { plan: ctx, map } = this;
    const scale = this.planCanvas.width / COLUMNS;
    const { ground, brick } = PLAN_COLORS[map];
    const { crumbleAt } = FIELDS[map];
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, COLUMNS, ROWS);
    const colors = {
      steel: "#eef3f8",
      rock: "#69717d",
      water: "#3b9be4",
      bridge: "#b98350",
      bush: "rgb(24 84 40 / 0.6)",
      ice: "#a9dcf6",
      barrel: "#e23b2e",
      brick,
    } as const;
    eachTile(map, (tile, x, z) => {
      if (tile === "ground") return;
      const index = crumbleAt[z * COLUMNS + x]!;
      if (index >= 0 && view.broken[index]) return;
      ctx.fillStyle = colors[tile];
      ctx.fillRect(x, z, 1.03, 1.03);
    });
    view.gifts.forEach(({ kind, backAt }, index) => {
      if (backAt !== 0) return;
      const { x, z } = FIELDS[map].pickups[index]!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 1, z - 1, 2, 2);
      ctx.fillStyle = GIFT_COLORS[kind];
      ctx.fillRect(x - 0.7, z - 0.7, 1.4, 1.4);
    });
    for (const { side, hurtAt } of view.bases) {
      const { x, z } = BASES[side];
      const isHurt = view.tick - hurtAt < 30 && Math.sin(seconds * 18) > 0;
      ctx.fillStyle = isHurt
        ? "#ffffff"
        : view.mode === "defend"
          ? "#ffd23c"
          : side
            ? "#2f7bff"
            : "#ef3b32";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.rect(x - 1.4, z - 1.2, 2.8, 2.4);
      ctx.fill();
      ctx.stroke();
    }
    for (const { x, z, color, isMe, isFoe } of blips) {
      ctx.fillStyle = color;
      ctx.strokeStyle = isMe ? "#ffffff" : "rgb(10 12 20 / 0.85)";
      ctx.lineWidth = isMe ? 0.6 : 0.4;
      ctx.beginPath();
      if (isFoe) ctx.rect(x - 0.75, z - 0.75, 1.5, 1.5);
      else ctx.arc(x, z, isMe ? 1.35 : 1.05, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
  }
}
