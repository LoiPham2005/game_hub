import { disc, line } from "./sprites";

type Ctx = CanvasRenderingContext2D;
type Kind = "chip" | "confetti" | "smoke" | "spark" | "ring" | "label";

export type Particle = {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  /** Mặt đất: mảnh vỡ rơi tới đây thì nảy lên rồi nằm lại. */
  floor: number;
  size: number;
  color: string;
  angle: number;
  spin: number;
  age: number;
  life: number;
  text?: string;
  icon?: CanvasImageSource;
};

const MAX_PARTICLES = 420;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Mọi thứ bay, rơi, tan trong chốc lát. Toạ độ theo khung vẽ, thời gian theo giây. */
export class Effects {
  private items: Particle[] = [];
  private trauma = 0;
  private flash = 0;

  constructor(private readonly calm: boolean) {}

  clear(): void {
    this.items = [];
    this.trauma = 0;
    this.flash = 0;
  }

  shake(amount: number): void {
    if (!this.calm) this.trauma = Math.min(1, this.trauma + amount);
  }

  get offset(): [number, number] {
    const power = this.trauma ** 2 * 15;
    return [random(-power, power), random(-power, power)];
  }

  private add(particle: Partial<Particle> & Pick<Particle, "kind" | "x" | "y" | "life">): void {
    this.items.push({
      vx: 0,
      vy: 0,
      gravity: 0,
      floor: Infinity,
      size: 6,
      color: "#fff",
      angle: 0,
      spin: 0,
      age: 0,
      ...particle,
    });
    if (this.items.length > MAX_PARTICLES) this.items.splice(0, this.items.length - MAX_PARTICLES);
  }

  /** Thùng vỡ: mảnh gỗ văng ra rồi nằm lại dưới đất. */
  chips(x: number, y: number, colors: readonly string[], count = 11): void {
    for (let i = 0; i < (this.calm ? 4 : count); i++) {
      this.add({
        kind: "chip",
        x: x + random(-18, 18),
        y: y + random(-24, 8),
        vx: random(-210, 210),
        vy: random(-430, -150),
        gravity: 1250,
        floor: y + random(4, 30),
        size: random(5, 13),
        color: pick(colors),
        angle: random(0, 6),
        spin: random(-13, 13),
        life: random(0.7, 1.15),
      });
    }
  }

  smoke(x: number, y: number, color: string, count = 3, size = 15, delay = 0): void {
    for (let i = 0; i < (this.calm ? 1 : count); i++) {
      this.add({
        kind: "smoke",
        x: x + random(-16, 16),
        y: y + random(-14, 14),
        vx: random(-26, 26),
        vy: random(-60, -18),
        size: random(size * 0.7, size * 1.3),
        color,
        age: -delay,
        life: random(0.5, 1),
      });
    }
  }

  sparks(x: number, y: number, color: string, count = 14, speed = 330): void {
    for (let i = 0; i < (this.calm ? 3 : count); i++) {
      const angle = random(0, Math.PI * 2);
      const power = random(speed * 0.35, speed);
      this.add({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power - 60,
        gravity: 420,
        size: random(2, 4.5),
        color,
        life: random(0.25, 0.6),
      });
    }
  }

  ring(x: number, y: number, size: number, color: string, life = 0.4): void {
    this.add({ kind: "ring", x, y, size, color, life });
  }

  label(x: number, y: number, text: string, icon: CanvasImageSource | undefined): void {
    this.add({ kind: "label", x, y, vy: -46, text, icon, life: 1.15 });
  }

  confetti(width: number, colors: readonly string[]): void {
    for (let i = 0; i < (this.calm ? 1 : 5); i++) {
      this.add({
        kind: "confetti",
        x: random(0, width),
        y: random(-40, -10),
        vx: random(-50, 50),
        vy: random(120, 260),
        gravity: 60,
        size: random(8, 14),
        color: pick(colors),
        angle: random(0, 6),
        spin: random(-7, 7),
        life: 3.4,
      });
    }
  }

  boom(x: number, y: number, near: boolean): void {
    this.shake(near ? 0.55 : 0.34);
    if (!this.calm) this.flash = Math.max(this.flash, 0.22);
    this.ring(x, y, 128, "#fff6d6");
    this.sparks(x, y, "#ffd34d", 16, 430);
    this.sparks(x, y, "#ff7a2f", 8, 300);
  }

  update(seconds: number): void {
    this.trauma = Math.max(0, this.trauma - seconds * 1.7);
    this.flash = Math.max(0, this.flash - seconds * 1.6);
    for (const item of this.items) {
      item.age += seconds;
      if (item.age < 0) continue;
      item.vy += item.gravity * seconds;
      item.x += item.vx * seconds;
      item.y += item.vy * seconds;
      item.angle += item.spin * seconds;
      if (item.kind === "smoke") item.vy *= 1 - seconds * 1.5;
      if (item.y > item.floor) {
        item.y = item.floor;
        item.vy *= -0.32;
        item.vx *= 0.45;
        item.spin *= 0.3;
      }
    }
    this.items = this.items.filter(({ age, life }) => age < life);
  }

  draw(ctx: Ctx, width: number, height: number, font: string): void {
    for (const item of this.items) drawParticle(ctx, item, font);
    ctx.globalAlpha = 1;
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash;
      ctx.fillStyle = "#fff3cf";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }
}

function drawParticle(ctx: Ctx, item: Particle, font: string): void {
  const { kind, x, y, size, color, age, life } = item;
  if (age < 0) return;
  const left = 1 - age / life;
  ctx.globalAlpha = Math.min(1, left * 2.4);
  if (kind === "chip" || kind === "confetti") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(item.angle);
    // Giấy màu lật qua lật lại khi rơi.
    if (kind === "confetti") ctx.scale(1, Math.cos(age * 9 + item.angle));
    ctx.fillStyle = color;
    ctx.fillRect(-size / 2, -size / 4, size, size / (kind === "chip" ? 1.7 : 2));
    ctx.restore();
  } else if (kind === "smoke") {
    ctx.globalAlpha = left * 0.42;
    disc(ctx, x, y, size * (1.6 - left * 0.8), color);
  } else if (kind === "spark") {
    line(ctx, [x, y, x - item.vx * 0.03, y - item.vy * 0.03], size, color);
  } else if (kind === "ring") {
    const grown = 1 - left ** 3;
    ctx.globalAlpha = left * 0.75;
    ctx.strokeStyle = color;
    ctx.lineWidth = 11 * left + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, size * grown, size * grown * 0.86, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawLabel(ctx, item, font);
  }
}

function drawLabel(ctx: Ctx, { x, y, text, icon, age }: Particle, font: string): void {
  const pop = Math.min(1, age * 7);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pop, pop);
  if (icon) ctx.drawImage(icon, -20, -44, 40, 40);
  if (text) {
    ctx.font = `800 23px ${font}`;
    ctx.textAlign = "center";
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#171a28";
    ctx.strokeText(text, 0, 14);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, 0, 14);
  }
  ctx.restore();
}
