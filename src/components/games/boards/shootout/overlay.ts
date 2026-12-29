import type { Camera } from "three";
import { Vector3 } from "three";
import type { GunId } from "@/games/shootout/guns";
import { ARENAS, type MapId } from "@/games/shootout/maps";
import type { Point } from "@/games/shootout/world";
import { PICKUP_COLORS } from "./scene/props";

export type Tag = {
  at: Point;
  name: string;
  color: string;
  /** 0 tới 1; `null` là không vẽ thanh máu. */
  health: number | null;
  isWanted: boolean;
  isFriend: boolean;
};
export type Aim = {
  gun: GunId;
  /** Bán kính vòng toả đạn, điểm ảnh. */
  spread: number;
  isScoped: boolean;
  isOnFoe: boolean;
  /** Phần đã nạp xong; `null` là không nạp. */
  reload: number | null;
};
export type Blip = { x: number; z: number; color: string; isLoud: boolean };

type Number3 = {
  at: Vector3;
  text: string;
  color: string;
  size: number;
  age: number;
  drift: number;
};
const NUMBER_LIFE = 0.9;
const MARK_LIFE = 0.22;
const HARM_LIFE = 1.1;

/** Lớp vẽ phẳng đè lên cảnh 3D: tâm ngắm, tên, số sát thương, hướng bị bắn và bản đồ nhỏ. */
export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly radar: CanvasRenderingContext2D;
  private readonly plan: HTMLCanvasElement;
  private readonly numbers: Number3[] = [];
  private readonly harms: { from: Point; age: number }[] = [];
  private mark = { age: 9, isKill: false, isHead: false };
  private readonly spot = new Vector3();
  private width = 1;
  private height = 1;
  private ratio = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly radarCanvas: HTMLCanvasElement,
    private readonly map: MapId,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.radar = radarCanvas.getContext("2d")!;
    this.plan = drawPlan(map);
  }

  resize(width: number, height: number): void {
    this.ratio = Math.min(2, devicePixelRatio);
    [this.width, this.height] = [width, height];
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    const side = this.radarCanvas.clientWidth || 120;
    this.radarCanvas.width = this.radarCanvas.height = Math.round(side * this.ratio);
  }

  clear(): void {
    this.numbers.length = this.harms.length = 0;
  }

  damage(at: Point, damage: number, isHead: boolean, isArmor: boolean): void {
    // Bắn dồn vào một người thì số cộng lại cho đỡ rối.
    this.numbers.push({
      at: new Vector3(at.x, at.y + 0.35, at.z),
      text: isHead ? `${damage}!` : String(damage),
      color: isHead ? "#ffd23c" : isArmor ? "#8fd0ff" : "#ffffff",
      size: isHead ? 25 : 15 + Math.min(9, damage / 9),
      age: 0,
      drift: (Math.random() - 0.5) * 46,
    });
    if (this.numbers.length > 24) this.numbers.shift();
  }
  hitMark(isKill: boolean, isHead: boolean): void {
    if (this.mark.isKill && this.mark.age < MARK_LIFE && !isKill) return;
    this.mark = { age: 0, isKill, isHead };
  }
  harm(from: Point): void {
    this.harms.push({ from, age: 0 });
    if (this.harms.length > 5) this.harms.shift();
  }

  draw(
    camera: Camera,
    elapsed: number,
    tags: readonly Tag[],
    aim: Aim | null,
    me: (Point & { yaw: number }) | null,
  ): void {
    const { ctx, width, height } = this;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (aim?.isScoped) this.drawScope();
    for (const tag of tags) this.drawTag(camera, tag);
    this.drawNumbers(camera, elapsed);
    if (me) this.drawHarms(me, elapsed);
    if (aim) this.drawAim(aim, elapsed);
  }

  private project(camera: Camera, at: Point): { x: number; y: number } | null {
    this.spot.set(at.x, at.y, at.z).project(camera);
    if (this.spot.z > 1) return null;
    return {
      x: (this.spot.x * 0.5 + 0.5) * this.width,
      y: (0.5 - this.spot.y * 0.5) * this.height,
    };
  }

  private drawTag(camera: Camera, { at, name, color, health, isWanted, isFriend }: Tag): void {
    const spot = this.project(camera, at);
    if (!spot) return;
    const { ctx } = this;
    ctx.textAlign = "center";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.lineWidth = 3.5;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgb(8 12 24 / 0.75)";
    ctx.fillStyle = isFriend ? "#b9ffd0" : "#ffffff";
    const label = isWanted ? `★ ${name}` : name;
    ctx.strokeText(label, spot.x, spot.y);
    ctx.fillText(label, spot.x, spot.y);
    if (health === null) return;
    ctx.fillStyle = "rgb(8 12 24 / 0.7)";
    ctx.fillRect(spot.x - 24, spot.y + 5, 48, 6);
    ctx.fillStyle = health > 0.35 ? color : "#ff4b3a";
    ctx.fillRect(spot.x - 23, spot.y + 6, 46 * health, 4);
  }

  private drawNumbers(camera: Camera, elapsed: number): void {
    const { ctx } = this;
    for (const number of this.numbers) {
      number.age += elapsed;
      const part = number.age / NUMBER_LIFE;
      const spot = part < 1 ? this.project(camera, number.at) : null;
      if (!spot) continue;
      const pop = part < 0.12 ? 1.5 - part * 4 : 1;
      ctx.globalAlpha = Math.min(1, (1 - part) * 2.2);
      ctx.font = `900 ${number.size * pop}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgb(8 12 24 / 0.8)";
      const [x, y] = [spot.x + number.drift * part, spot.y - 52 * (1 - (1 - part) ** 2)];
      ctx.strokeText(number.text, x, y);
      ctx.fillStyle = number.color;
      ctx.fillText(number.text, x, y);
    }
    ctx.globalAlpha = 1;
    while (this.numbers[0] && this.numbers[0].age > NUMBER_LIFE) this.numbers.shift();
  }

  /** Vành đỏ chỉ về phía vừa bắn mình. */
  private drawHarms(me: Point & { yaw: number }, elapsed: number): void {
    const { ctx, width, height } = this;
    const reach = Math.min(width, height) * 0.27;
    for (const harm of this.harms) {
      harm.age += elapsed;
      const part = harm.age / HARM_LIFE;
      if (part >= 1) continue;
      const angle = me.yaw - Math.atan2(harm.from.x - me.x, harm.from.z - me.z) - Math.PI / 2;
      ctx.strokeStyle = `rgb(255 58 48 / ${0.85 * (1 - part)})`;
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, reach, angle - 0.3, angle + 0.3);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    while (this.harms[0] && this.harms[0].age > HARM_LIFE) this.harms.shift();
  }

  private drawAim({ gun, spread, isScoped, isOnFoe, reload }: Aim, elapsed: number): void {
    const { ctx } = this;
    const [x, y] = [this.width / 2, this.height / 2];
    ctx.strokeStyle = ctx.fillStyle = isOnFoe ? "#ff5146" : "#ffffff";
    ctx.shadowColor = "rgb(0 0 0 / 0.7)";
    ctx.shadowBlur = 3;
    ctx.lineWidth = 2.2;
    if (!isScoped) {
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, 7);
      ctx.fill();
      const gap = Math.max(5, spread);
      ctx.beginPath();
      if (gun === "shotgun" || gun === "rocket") {
        const count = gun === "shotgun" ? 4 : 3;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + Math.PI / 4;
          ctx.moveTo(x + Math.cos(angle - 0.4) * gap, y + Math.sin(angle - 0.4) * gap);
          ctx.arc(x, y, gap, angle - 0.4, angle + 0.4);
        }
      } else if (gun !== "sniper")
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          ctx.moveTo(x + dx * gap, y + dy * gap);
          ctx.lineTo(x + dx * (gap + 9), y + dy * (gap + 9));
        }
      ctx.stroke();
    }
    if (reload !== null) {
      ctx.strokeStyle = "rgb(255 255 255 / 0.25)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, 7);
      ctx.stroke();
      ctx.strokeStyle = "#ffd23c";
      ctx.beginPath();
      ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + reload * Math.PI * 2);
      ctx.stroke();
    }
    this.mark.age += elapsed;
    const life = this.mark.isKill ? MARK_LIFE * 2 : MARK_LIFE;
    if (this.mark.age < life) {
      const part = this.mark.age / life;
      const near = 7 + (1 - part) * 4;
      const far = near + (this.mark.isKill ? 13 : 8);
      ctx.globalAlpha = 1 - part * part;
      ctx.strokeStyle = this.mark.isKill ? "#ff3b30" : this.mark.isHead ? "#ffd23c" : "#ffffff";
      ctx.lineWidth = this.mark.isKill ? 4 : 2.8;
      ctx.beginPath();
      for (const [dx, dy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ] as const) {
        ctx.moveTo(x + dx * near, y + dy * near);
        ctx.lineTo(x + dx * far, y + dy * far);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.shadowBlur = 0;
  }

  private drawScope(): void {
    const { ctx, width, height } = this;
    const [x, y] = [width / 2, height / 2];
    const radius = Math.min(width, height) * 0.44;
    ctx.fillStyle = "#05070c";
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(x, y, radius, 0, Math.PI * 2, true);
    ctx.fill();
    const rim = ctx.createRadialGradient(x, y, radius * 0.8, x, y, radius);
    rim.addColorStop(0, "rgb(0 0 0 / 0)");
    rim.addColorStop(1, "rgb(0 0 0 / 0.75)");
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "rgb(10 14 20 / 0.95)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - radius, y);
    ctx.lineTo(x + radius, y);
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x, y + radius);
    for (let i = 1; i < 6; i++) {
      const at = (radius / 6) * i;
      ctx.moveTo(x - 6, y + at);
      ctx.lineTo(x + 6, y + at);
      ctx.moveTo(x + at, y - 5);
      ctx.lineTo(x + at, y + 5);
      ctx.moveTo(x - at, y - 5);
      ctx.lineTo(x - at, y + 5);
    }
    ctx.stroke();
    ctx.fillStyle = "#ff3b30";
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, 7);
    ctx.fill();
  }

  /** Bản đồ nhỏ xoay theo hướng nhìn: phía trước luôn ở trên. */
  drawRadar(
    me: { x: number; z: number; yaw: number },
    blips: readonly Blip[],
    pickups: readonly number[],
    seconds: number,
  ): void {
    const ctx = this.radar;
    const side = this.radarCanvas.width;
    if (side === 0) return;
    const { halfX, halfZ, pickups: spots } = ARENAS[this.map];
    // Bán kính nhìn thấy trên bản đồ nhỏ, mét.
    const scale = side / 2 / 19;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, side, side);
    ctx.save();
    ctx.beginPath();
    ctx.arc(side / 2, side / 2, side / 2, 0, 7);
    ctx.clip();
    ctx.fillStyle = "rgb(12 18 34 / 0.72)";
    ctx.fillRect(0, 0, side, side);
    ctx.translate(side / 2, side / 2);
    // Trên bản đồ, x thế giới sang phải và z xuống dưới; xoay để hướng nhìn quay lên trên.
    ctx.rotate(me.yaw + Math.PI);
    ctx.scale(scale, scale);
    ctx.translate(-me.x, -me.z);
    ctx.drawImage(this.plan, -halfX - 1, -halfZ - 1, halfX * 2 + 2, halfZ * 2 + 2);
    spots.forEach(({ x, z, kind }, index) => {
      if (pickups[index] !== 0) return;
      ctx.fillStyle = PICKUP_COLORS[kind];
      ctx.beginPath();
      ctx.arc(x, z, kind === "power" || kind === "rocket" ? 0.95 : 0.68, 0, 7);
      ctx.fill();
    });
    for (const { x, z, color, isLoud } of blips) {
      if (isLoud) {
        const beat = (seconds * 2) % 1;
        ctx.strokeStyle = `rgb(255 80 60 / ${1 - beat})`;
        ctx.lineWidth = 0.35;
        ctx.beginPath();
        ctx.arc(x, z, 1 + beat * 1.8, 0, 7);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.32;
      ctx.beginPath();
      ctx.arc(x, z, 1.1, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    const arrow = side * 0.055;
    ctx.fillStyle = "#fff04a";
    ctx.beginPath();
    ctx.moveTo(side / 2, side / 2 - arrow * 1.5);
    ctx.lineTo(side / 2 + arrow, side / 2 + arrow);
    ctx.lineTo(side / 2, side / 2 + arrow * 0.5);
    ctx.lineTo(side / 2 - arrow, side / 2 + arrow);
    ctx.fill();
  }
}

/** Mặt bằng các vật cản, vẽ sẵn một lần. */
function drawPlan(map: MapId): HTMLCanvasElement {
  const { halfX, halfZ, blocks } = ARENAS[map];
  const size = 8;
  const canvas = document.createElement("canvas");
  canvas.width = (halfX * 2 + 2) * size;
  canvas.height = (halfZ * 2 + 2) * size;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(size, size);
  ctx.translate(halfX + 1, halfZ + 1);
  ctx.fillStyle = "rgb(120 140 175 / 0.5)";
  ctx.fillRect(-halfX, -halfZ, halfX * 2, halfZ * 2);
  for (const { x, z, w, d, h } of [...blocks].sort((a, b) => a.h - b.h)) {
    ctx.fillStyle = h < 1.2 ? "#8b9cc0" : h < 2 ? "#b4c1dd" : "#e6ecf8";
    ctx.fillRect(x - w / 2, z - d / 2, w, d);
  }
  return canvas;
}
