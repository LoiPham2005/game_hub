type Bit = {
  kind: "petal" | "paper" | "spark";
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  angle: number;
  spin: number;
  size: number;
  age: number;
  life: number;
  color: string;
};

const PETALS = ["#ffd23c", "#ffb81f", "#ff9dbb", "#ffc4d5"];
const PAPERS = ["#e8332c", "#ffd23c", "#ff7a45", "#fff3d6", "#e0578f"];
const FLAMES = ["#fff6c9", "#ffd257", "#ff8a2a"];
const AMBIENT = 11;
const pick = (items: readonly string[]) => items[Math.floor(Math.random() * items.length)]!;

/** Cánh mai, cánh đào bay lững lờ suốt ván; có người kinh thì thêm xác pháo và giấy màu. */
export class Festive {
  private readonly context: CanvasRenderingContext2D;
  private readonly observer: ResizeObserver;
  private readonly isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private bits: Bit[] = [];
  private frame = 0;
  private last = performance.now();
  private width = 1;
  private height = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d")!;
    this.observer = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      this.width = canvas.clientWidth;
      this.height = canvas.clientHeight;
      canvas.width = this.width * ratio;
      canvas.height = this.height * ratio;
      this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    });
    this.observer.observe(canvas);
    if (this.isCalm) return;
    for (let i = 0; i < AMBIENT; i++) this.addPetal(Math.random());
    const loop = (now: number) => {
      this.draw(Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
  }

  /** Một viên pháo nổ, toạ độ 0..1 của khung. */
  crack(x: number, y: number, amount = 26): void {
    if (this.isCalm) return;
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 260;
      const isFlame = i % 3 === 0;
      this.bits.push({
        kind: isFlame ? "spark" : "paper",
        x: x * this.width,
        y: y * this.height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 70,
        gravity: isFlame ? 120 : 330,
        angle,
        spin: (Math.random() - 0.5) * 16,
        size: isFlame ? 2 + Math.random() * 3 : 4 + Math.random() * 5,
        age: 0,
        life: isFlame ? 0.35 + Math.random() * 0.3 : 1.2 + Math.random() * 1.1,
        color: pick(isFlame ? FLAMES : PAPERS),
      });
    }
  }

  confetti(): void {
    if (this.isCalm) return;
    for (let i = 0; i < 130; i++) {
      this.bits.push({
        kind: i % 4 === 0 ? "petal" : "paper",
        x: Math.random() * this.width,
        y: -20 - Math.random() * this.height * 0.7,
        vx: (Math.random() - 0.5) * 60,
        vy: 90 + Math.random() * 130,
        gravity: 26,
        angle: Math.random() * 6,
        spin: (Math.random() - 0.5) * 11,
        size: 5 + Math.random() * 6,
        age: 0,
        life: 6,
        color: pick(i % 4 === 0 ? PETALS : PAPERS),
      });
    }
  }

  private addPetal(progress: number): void {
    this.bits.push({
      kind: "petal",
      x: Math.random() * this.width * 1.1,
      y: progress * this.height - 14,
      vx: -8 - Math.random() * 16,
      vy: 16 + Math.random() * 18,
      gravity: 0,
      angle: Math.random() * 6,
      spin: (Math.random() - 0.5) * 1.6,
      size: 4 + Math.random() * 4,
      age: Math.random() * 9,
      life: Infinity,
      color: pick(PETALS),
    });
  }

  private draw(seconds: number): void {
    const { context: c, width, height } = this;
    c.clearRect(0, 0, width, height);
    for (const bit of this.bits) {
      bit.age += seconds;
      bit.vy += bit.gravity * seconds;
      if (bit.kind === "paper") bit.vx *= 1 - seconds * 1.4;
      const sway = bit.kind === "petal" ? Math.sin(bit.age * 1.6 + bit.size) * 16 : 0;
      bit.x += (bit.vx + sway) * seconds;
      bit.y += bit.vy * seconds;
      bit.angle += bit.spin * seconds;
      c.save();
      c.translate(bit.x, bit.y);
      c.rotate(bit.angle);
      c.fillStyle = bit.color;
      c.globalAlpha = bit.life === Infinity ? 0.85 : Math.min(1, (bit.life - bit.age) * 3);
      if (bit.kind === "petal") {
        c.beginPath();
        c.moveTo(0, -bit.size);
        c.bezierCurveTo(bit.size, -bit.size, bit.size, bit.size * 0.7, 0, bit.size);
        c.bezierCurveTo(-bit.size, bit.size * 0.7, -bit.size, -bit.size, 0, -bit.size);
        c.fill();
      } else if (bit.kind === "paper") {
        c.scale(1, Math.cos(bit.age * 9 + bit.size));
        c.fillRect(-bit.size / 2, -bit.size / 3, bit.size, bit.size * 0.66);
      } else {
        c.beginPath();
        c.arc(0, 0, bit.size, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    const before = this.bits.length;
    this.bits = this.bits.filter((bit) => bit.age < bit.life && bit.y < height + 20 && bit.x > -30);
    if (this.bits.length === before) return;
    const petals = this.bits.filter((bit) => bit.life === Infinity).length;
    for (let i = petals; i < AMBIENT; i++) this.addPetal(0);
  }
}
