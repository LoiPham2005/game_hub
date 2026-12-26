import type { Fireball, StageId } from "@/games/brawl/logic";
import type { Effects } from "../bomber/effects";
import { disc, line } from "../bomber/sprites";
import type { Actor, Puppet } from "./puppet";
import { GROUND, SCENE, buildStage, type Stage } from "./stages";

type Ctx = CanvasRenderingContext2D;
export type Camera = { x: number; y: number; scale: number };
export type Burst = { x: number; y: number; at: number; size: number; color: string; turn: number };
export type Scene = {
  now: number;
  camera: Camera;
  puppets: Puppet[];
  actors: Actor[];
  /** Người ra đòn sau cùng được vẽ đè lên trên. */
  front: number;
  charged: boolean[];
  fireballs: Fireball[];
  bursts: Burst[];
  /** 0–1: màn tối lại lúc có siêu chiêu. */
  dim: number;
  dimSeat: number;
  tags: { text: string; color: string }[];
};

export const BURST_MS = 170;
const PETALS = 22;

/** Vẽ sàn đấu vào canvas. Toạ độ sàn: x ngang, y lên trên, 0 là mặt sàn. */
export class Renderer {
  width = 0;
  height = 0;
  private readonly ctx: Ctx;
  private readonly stage: Stage;
  private readonly font: string;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    stage: StageId,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.stage = buildStage(stage);
    this.font = getComputedStyle(canvas).fontFamily;
  }

  resize(width: number, height: number, sharpness: number): void {
    this.width = width;
    this.height = height;
    const ratio = Math.min(devicePixelRatio, 2) * sharpness;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
  }

  /** Mặt sàn nằm ở độ cao nào của khung; điện thoại dựng đứng chừa chỗ dưới cho nút bấm. */
  get groundAt(): number {
    return this.height > this.width ? this.height * 0.56 : this.height * 0.87;
  }

  toScreen({ x, y, scale }: Camera, wx: number, wy: number): [number, number] {
    return [this.width / 2 + (wx - x) * scale, this.groundAt - (wy - y) * scale];
  }

  draw(scene: Scene, effects: Effects, air: Effects): void {
    const { ctx, width, height } = this;
    const { camera, now, puppets, actors } = scene;
    const ratio = this.canvas.width / width;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = this.stage.sky;
    ctx.fillRect(0, 0, width, height);
    const [sx, sy] = effects.offset;
    ctx.translate(sx, sy);
    this.drawStage(camera, now);
    if (scene.dim > 0) this.drawDim(scene);

    ctx.save();
    ctx.translate(width / 2 - camera.x * camera.scale, this.groundAt + camera.y * camera.scale);
    ctx.scale(camera.scale, camera.scale);
    puppets.forEach((puppet) => puppet.drawShadow(ctx));
    const order = scene.front === 0 ? [1, 0] : [0, 1];
    for (const seat of order) puppets[seat]!.draw(ctx, actors[seat]!, now, scene.charged[seat]!);
    for (const ball of scene.fireballs) drawFireball(ctx, ball, now);
    for (const burst of scene.bursts) drawBurst(ctx, burst, now);
    effects.draw(ctx, 0, 0, this.font);
    // Đứng sát nhau thì hai cái tên dạt ra, không đè lên nhau.
    const gap = puppets[1]!.x - puppets[0]!.x;
    const apart = (Math.max(0, 84 - Math.abs(gap)) / 2) * (gap < 0 ? -1 : 1);
    scene.tags.forEach((tag, seat) => {
      const { x, y } = puppets[seat]!;
      this.drawTag(x + (seat === 0 ? -apart : apart), y, tag, camera.scale);
    });
    ctx.restore();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    air.draw(ctx, width, height, this.font);
  }

  private drawStage(camera: Camera, now: number): void {
    const { ctx, stage, width, height, groundAt } = this;
    const ground = groundAt + camera.y * camera.scale;
    ctx.fillStyle = stage.soil;
    ctx.fillRect(-30, ground, width + 60, height - ground + 60);
    for (const { image, depth } of stage.layers) {
      // Lớp xa ít phóng to và ít trôi hơn, nên có chiều sâu.
      const scale = camera.scale * (0.78 + depth * 0.22) + (1 - depth) * 0.12;
      const drop = groundAt + camera.y * camera.scale * (0.35 + depth * 0.65);
      const w = SCENE.width * scale;
      const x = width / 2 - camera.x * camera.scale * depth - w / 2;
      const fit = Math.max(1, (width + 60) / w);
      ctx.drawImage(
        image,
        x - (w * (fit - 1)) / 2,
        drop - GROUND * scale,
        w * fit,
        SCENE.height * scale,
      );
    }
    this.drawDrift(now);
  }

  private drawDrift(now: number): void {
    const { ctx, width, height } = this;
    const { colors, size, isGlow } = this.stage.drift;
    for (let i = 0; i < PETALS; i++) {
      const speed = 0.018 + (i % 5) * 0.006;
      const fall = isGlow ? -speed * 0.7 : speed;
      const span = height + 40;
      const y = ((((i * 137 + now * fall) % span) + span) % span) - 20;
      const x = (i * 211 + now * speed * 0.8 + Math.sin(now / 900 + i) * 26) % (width + 40);
      ctx.fillStyle = colors[i % colors.length]!;
      ctx.save();
      ctx.translate(x - 20, y);
      if (isGlow) {
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(now / 300 + i * 2);
        disc(ctx, 0, 0, size, colors[i % colors.length]!);
      } else {
        ctx.rotate(now / 700 + i);
        ctx.scale(1, 0.35 + 0.5 * Math.abs(Math.sin(now / 420 + i)));
        ctx.beginPath();
        ctx.ellipse(0, 0, size, size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Siêu chiêu: nền tối sầm, tia sáng toả ra từ người đang tung. */
  private drawDim({ dim, dimSeat, camera, puppets, now }: Scene): void {
    const { ctx, width, height } = this;
    const { x, y, glow } = puppets[dimSeat]!;
    const [cx, cy] = this.toScreen(camera, x, y + 95);
    ctx.globalAlpha = dim * 0.78;
    ctx.fillStyle = "#0d0720";
    ctx.fillRect(-30, -30, width + 60, height + 60);
    ctx.fillStyle = glow;
    ctx.globalAlpha = dim * 0.3;
    const far = width + height;
    for (let i = 0; i < 14; i++) {
      const turn = (i / 14) * Math.PI * 2 + now / 2600;
      const wide = 0.07 + (i % 3) * 0.035;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(turn - wide) * far, cy + Math.sin(turn - wide) * far);
      ctx.lineTo(cx + Math.cos(turn + wide) * far, cy + Math.sin(turn + wide) * far);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawTag(
    x: number,
    y: number,
    { text, color }: Scene["tags"][number],
    scale: number,
  ): void {
    const { ctx } = this;
    const size = Math.max(13, 12.5 / scale);
    ctx.save();
    ctx.translate(x, -y - 194);
    ctx.font = `800 ${size}px ${this.font}`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.34;
    ctx.strokeStyle = "#1b1230";
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, 0, 0);
    ctx.beginPath();
    ctx.moveTo(-8, size * 0.5);
    ctx.lineTo(8, size * 0.5);
    ctx.lineTo(0, size * 0.5 + 10);
    ctx.closePath();
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
}

function drawFireball(ctx: Ctx, { x, y, vx, isSuper }: Fireball, now: number): void {
  const way = Math.sign(vx);
  const size = isSuper ? 58 : 24;
  for (let i = 5; i >= 0; i--) {
    const wobble = Math.sin(now / 45 + i * 1.7) * size * 0.16;
    ctx.globalAlpha = 0.85 - i * 0.12;
    disc(
      ctx,
      x - way * i * size * 0.42,
      -y + wobble,
      size * (1 - i * 0.13),
      ["#fff6c9", "#ffd23e", "#ffab2e", "#ff7a1f", "#ee4b1f", "#c22a1c"][i]!,
    );
  }
  ctx.globalAlpha = 1;
  disc(ctx, x, -y, size * 1.06, "#ff7a1f");
  disc(ctx, x + way * size * 0.08, -y, size * 0.8, "#ffd23e");
  disc(ctx, x + way * size * 0.18, -y, size * 0.48, "#fffbe4");
  for (let i = 0; i < 3; i++) {
    const turn = now / 90 + i * 2.1;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    line(
      ctx,
      [x + cos * size, -y + sin * size, x + cos * size * 1.4 - way * 12, -y + sin * size * 1.4],
      size * 0.14,
      "#ffd23e",
    );
  }
}

/** Ngôi sao nổ ngay chỗ trúng đòn. */
function drawBurst(ctx: Ctx, { x, y, at, size, color, turn }: Burst, now: number): void {
  const age = (now - at) / BURST_MS;
  if (age >= 1) return;
  const grown = size * (0.55 + 0.6 * (1 - (1 - age) ** 3));
  ctx.save();
  ctx.translate(x, -y);
  ctx.rotate(turn);
  ctx.globalAlpha = Math.min(1, (1 - age) * 2.2);
  for (const [fill, scale] of [
    [color, 1],
    ["#ffffff", 0.6],
  ] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const far = grown * scale * (i % 2 ? 0.42 : i % 4 ? 0.8 : 1.15);
      const angle = (i / 16) * Math.PI * 2;
      ctx.lineTo(Math.cos(angle) * far, Math.sin(angle) * far);
    }
    ctx.fill();
  }
  ctx.restore();
}
