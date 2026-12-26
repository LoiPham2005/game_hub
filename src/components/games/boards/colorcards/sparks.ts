import { SUITS } from "./card-face";

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  spin: number;
  angle: number;
  size: number;
  age: number;
  life: number;
  color: string;
  /** Chất bài quyết định hình hạt; -1 là giấy màu. */
  shape: number;
};

const PAPER = SUITS.flatMap(({ main, light }) => [main, light]);
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Hạt bay của từng chất: tàn lửa, tia nắng, lá rơi, giọt nước. Chỉ vẽ khi còn hạt. */
export class Sparks {
  private readonly context: CanvasRenderingContext2D;
  private sparks: Spark[] = [];
  private frame = 0;
  private last = 0;
  private readonly isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d")!;
  }

  /** Bung ra từ một điểm, theo tỉ lệ 0..1 của khung. */
  burst(x: number, y: number, suit: number, count: number): void {
    const { light, glow, main } = SUITS[suit]!;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const unit = Math.min(width, height) / 500;
    for (let i = 0; i < count; i++) {
      const direction = Math.random() * Math.PI * 2;
      const speed = (90 + Math.random() * 260) * unit;
      this.sparks.push({
        x: x * width,
        y: y * height,
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed - 60 * unit,
        // Tàn lửa bay lên, nước rơi nhanh, lá rơi chậm.
        gravity: [-90, 0, 70, 420][suit]! * unit,
        spin: (Math.random() - 0.5) * 9,
        angle: direction,
        size: (4 + Math.random() * 6) * unit,
        age: 0,
        life: 0.55 + Math.random() * 0.6,
        color: pick([light, glow, main]),
        shape: suit,
      });
    }
    this.start();
  }

  confetti(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    for (let i = 0; i < 150; i++) {
      this.sparks.push({
        x: Math.random() * width,
        y: -Math.random() * height * 0.7,
        vx: (Math.random() - 0.5) * 60,
        vy: 120 + Math.random() * 140,
        gravity: 30,
        spin: (Math.random() - 0.5) * 12,
        angle: Math.random() * 6,
        size: 5 + Math.random() * 6,
        age: 0,
        life: 3 + Math.random() * 1.5,
        color: pick(PAPER),
        shape: -1,
      });
    }
    this.start();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.sparks = [];
  }

  private start(): void {
    if (this.isCalm) {
      this.sparks = [];
      return;
    }
    const ratio = Math.min(2, devicePixelRatio);
    this.canvas.width = this.canvas.clientWidth * ratio;
    this.canvas.height = this.canvas.clientHeight * ratio;
    this.context.scale(ratio, ratio);
    cancelAnimationFrame(this.frame);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.draw);
  }

  private readonly draw = (now: number): void => {
    const seconds = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const { context, canvas } = this;
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    this.sparks = this.sparks.filter((spark) => (spark.age += seconds) < spark.life);
    for (const spark of this.sparks) {
      const drag = spark.shape === -1 ? 1 : 1 - 2.2 * seconds;
      spark.vx *= drag;
      spark.vy = spark.vy * drag + spark.gravity * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      spark.angle += spark.spin * seconds;
      const left = 1 - spark.age / spark.life;
      context.save();
      context.globalAlpha = Math.min(1, left * 2.5);
      context.translate(spark.x, spark.y);
      context.rotate(spark.angle);
      context.fillStyle = spark.color;
      drawShape(context, spark.shape, spark.size, spark.age);
      context.restore();
    }
    if (this.sparks.length > 0) this.frame = requestAnimationFrame(this.draw);
  };
}

function drawShape(context: CanvasRenderingContext2D, shape: number, size: number, age: number) {
  context.beginPath();
  if (shape === -1) {
    // Mảnh giấy lật qua lật lại.
    context.scale(1, Math.cos(age * 9));
    context.rect(-size, -size * 0.6, size * 2, size * 1.2);
  } else if (shape === 1) {
    context.moveTo(-size * 1.6, 0);
    context.quadraticCurveTo(0, 0, 0, -size * 1.6);
    context.quadraticCurveTo(0, 0, size * 1.6, 0);
    context.quadraticCurveTo(0, 0, 0, size * 1.6);
    context.quadraticCurveTo(0, 0, -size * 1.6, 0);
  } else if (shape === 2) {
    context.moveTo(-size * 1.5, 0);
    context.quadraticCurveTo(0, -size * 1.3, size * 1.5, 0);
    context.quadraticCurveTo(0, size * 1.3, -size * 1.5, 0);
  } else {
    context.arc(0, 0, size * (shape === 3 ? 0.75 : 0.65), 0, Math.PI * 2);
  }
  context.fill();
}
