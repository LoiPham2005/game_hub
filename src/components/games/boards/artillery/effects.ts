import { disc, drawGlow, shape, type Ctx } from "./scene/paint";

type Kind = "chip" | "confetti" | "smoke" | "fire" | "spark" | "ring" | "label" | "ghost";
type Particle = {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  /** Bị gió cuốn mạnh hay nhẹ. */
  drag: number;
  size: number;
  grow: number;
  color: string;
  angle: number;
  spin: number;
  age: number;
  life: number;
  text?: string;
  image?: CanvasImageSource;
};

const MAX_PARTICLES = 520;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Khói, lửa, đất đá, chữ bay. Toạ độ theo sân đấu, thời gian theo giây. */
export class Effects {
  private items: Particle[] = [];
  private trauma = 0;
  private flash = 0;

  constructor(private readonly calm: boolean) {}

  shake(amount: number): void {
    if (!this.calm) this.trauma = Math.min(1, this.trauma + amount);
  }

  get offset(): [number, number] {
    const power = this.trauma ** 2 * 22;
    return [random(-power, power), random(-power, power)];
  }

  get flashAlpha(): number {
    return this.flash;
  }

  private add(particle: Partial<Particle> & Pick<Particle, "kind" | "x" | "y" | "life">): void {
    this.items.push({
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 0,
      size: 6,
      grow: 0,
      color: "#fff",
      angle: 0,
      spin: 0,
      age: 0,
      ...particle,
    });
    if (this.items.length > MAX_PARTICLES) this.items.splice(0, this.items.length - MAX_PARTICLES);
  }

  private times(count: number, make: () => void): void {
    for (let i = 0; i < (this.calm ? Math.ceil(count / 5) : count); i++) make();
  }

  chips(x: number, y: number, colors: readonly string[], count: number, speed = 420): void {
    this.times(count, () => {
      const angle = random(-Math.PI * 0.95, -Math.PI * 0.05);
      const power = random(speed * 0.3, speed);
      this.add({
        kind: "chip",
        x: x + random(-14, 14),
        y: y + random(-10, 10),
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        gravity: 900,
        size: random(3, 11),
        color: pick(colors),
        angle: random(0, 6),
        spin: random(-14, 14),
        life: random(0.7, 1.4),
      });
    });
  }

  smoke(x: number, y: number, color: string, count: number, size: number, delay = 0): void {
    this.times(count, () =>
      this.add({
        kind: "smoke",
        x: x + random(-size, size),
        y: y + random(-size, size) * 0.7,
        vx: random(-34, 34),
        vy: random(-70, -16),
        drag: 1,
        size: random(size * 0.5, size),
        grow: size * 0.9,
        color,
        age: -delay * Math.random(),
        life: random(0.7, 1.5),
      }),
    );
  }

  sparks(x: number, y: number, color: string, count: number, speed = 420): void {
    this.times(count, () => {
      const angle = random(0, Math.PI * 2);
      const power = random(speed * 0.3, speed);
      this.add({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power - 60,
        gravity: 460,
        size: random(2, 4.5),
        color,
        life: random(0.25, 0.7),
      });
    });
  }

  ring(x: number, y: number, size: number, color: string, life = 0.45): void {
    this.add({ kind: "ring", x, y, size, color, life });
  }

  boom(x: number, y: number, radius: number, chips: readonly string[]): void {
    const power = radius / 46;
    this.shake(0.38 * power + 0.1);
    if (!this.calm) this.flash = Math.max(this.flash, 0.2 * power);
    this.times(Math.round(13 * power), () =>
      this.add({
        kind: "fire",
        x: x + random(-radius, radius) * 0.4,
        y: y + random(-radius, radius) * 0.4,
        vx: random(-130, 130) * power,
        vy: random(-190, 60) * power,
        size: random(radius * 0.45, radius * 0.95),
        grow: -radius * 0.8,
        color: pick(["#fff0b0", "#ffc23c", "#ff8a1f", "#ff5a2a"]),
        life: random(0.24, 0.55),
      }),
    );
    this.smoke(x, y - 6, "#4c4350", Math.round(7 * power), radius * 0.6, 0.18);
    this.smoke(x, y - 10, "#a79bab", Math.round(5 * power), radius * 0.5, 0.3);
    this.chips(x, y, chips, Math.round(24 * power), 520);
    this.sparks(x, y, "#ffe27a", Math.round(16 * power));
    this.ring(x, y, radius * 2.1, "#fff3cf");
  }

  splash(x: number, y: number, color: string): void {
    this.times(26, () =>
      this.add({
        kind: "spark",
        x: x + random(-14, 14),
        y,
        vx: random(-130, 130),
        vy: random(-470, -120),
        gravity: 900,
        size: random(2.5, 6.5),
        color,
        life: random(0.6, 1.1),
      }),
    );
    this.ring(x, y, 56, color, 0.6);
  }

  puff(x: number, y: number, colors: readonly string[]): void {
    this.smoke(x, y, "#ffffff", 9, 22);
    for (const color of colors) this.sparks(x, y, color, 9, 300);
    this.ring(x, y, 62, colors[0]!);
  }

  label(x: number, y: number, text: string, color: string, size: number): void {
    this.add({ kind: "label", x, y, vy: -58, text, color, size, life: 1.5 });
  }

  ghost(x: number, y: number, image: CanvasImageSource | null): void {
    if (image) this.add({ kind: "ghost", x, y, vy: -46, size: 17, image, life: 2.4 });
  }

  confetti(left: number, right: number, top: number, colors: readonly string[]): void {
    this.times(3, () =>
      this.add({
        kind: "confetti",
        x: random(left, right),
        y: top,
        vx: random(-50, 50),
        vy: random(120, 260),
        gravity: 50,
        drag: 0.4,
        size: random(7, 13),
        color: pick(colors),
        angle: random(0, 6),
        spin: random(-7, 7),
        life: 4,
      }),
    );
  }

  update(seconds: number, wind: number): void {
    this.trauma = Math.max(0, this.trauma - seconds * 1.5);
    this.flash = Math.max(0, this.flash - seconds * 1.4);
    this.items = this.items.filter((item) => {
      item.age += seconds;
      if (item.age < 0) return true;
      item.vy += item.gravity * seconds;
      item.vx += item.drag * wind * 9 * seconds;
      item.x += item.vx * seconds;
      item.y += item.vy * seconds;
      item.size = Math.max(0, item.size + item.grow * seconds);
      item.angle += item.spin * seconds;
      return item.age < item.life;
    });
  }

  draw(ctx: Ctx, zoom: number): void {
    for (const item of this.items) {
      if (item.age < 0) continue;
      const { kind, x, y, size, color, angle } = item;
      const part = item.age / item.life;
      ctx.globalAlpha = 1 - part ** 2;
      switch (kind) {
        case "smoke":
          ctx.globalAlpha = 0.5 * (1 - part);
          disc(ctx, x, y, size, color);
          break;
        case "fire":
          ctx.globalCompositeOperation = "lighter";
          drawGlow(ctx, x, y, size * 1.5, color);
          ctx.globalCompositeOperation = "source-over";
          break;
        case "spark":
          disc(ctx, x, y, size * (1 - part * 0.6), color);
          break;
        case "chip":
        case "confetti": {
          const [cos, sin] = [Math.cos(angle) * size * 0.6, Math.sin(angle) * size * 0.6];
          const flat = kind === "confetti" ? Math.abs(Math.sin(angle * 2)) : 0.8;
          shape(
            ctx,
            [
              x + cos,
              y + sin,
              x - sin * flat,
              y + cos * flat,
              x - cos,
              y - sin,
              x + sin * flat,
              y - cos * flat,
            ],
            color,
          );
          break;
        }
        case "ring":
          ctx.strokeStyle = color;
          ctx.lineWidth = 7 * (1 - part);
          ctx.beginPath();
          ctx.arc(x, y, size * (0.25 + 0.75 * (1 - (1 - part) ** 3)), 0, Math.PI * 2);
          ctx.stroke();
          break;
        case "label": {
          // Chữ giữ cỡ dễ đọc dù máy quay đang ở xa.
          const pop = part < 0.12 ? 0.6 + (part / 0.12) * 0.55 : Math.max(1, 1.15 - (part - 0.12));
          write(ctx, item.text!, x, y, (size * pop) / Math.min(1, zoom * 1.2), color);
          break;
        }
        case "ghost":
          ctx.globalAlpha = 0.85 * (1 - part);
          ctx.save();
          ctx.translate(x + Math.sin(item.age * 4) * 7, y);
          disc(ctx, 0, 0, size + 2, "#ffffff");
          shape(ctx, [-19, 0, 19, 0, 19, 25, 10, 18, 0, 26, -10, 18, -19, 25], "#ffffff");
          ctx.drawImage(item.image!, -size, -size, size * 2, size * 2);
          ctx.restore();
          ctx.strokeStyle = "#ffd23c";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(x + Math.sin(item.age * 4) * 7, y - 25, 12, 4, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Chữ đậm viền tối, đọc được trên mọi nền. */
export function write(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.font = `800 ${size}px ${getFont()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.28;
  ctx.strokeStyle = "rgb(24 14 36 / 0.85)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

let font = "";
const getFont = () => (font ||= getComputedStyle(document.body).fontFamily);
