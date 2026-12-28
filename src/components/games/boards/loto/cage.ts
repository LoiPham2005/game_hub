/** Màu bóng theo hàng chục, đọc từ xa cũng biết số lớn hay nhỏ. */
export const BALL_COLORS = [
  "#e8443a",
  "#f08a24",
  "#e9b612",
  "#58a83c",
  "#1f9d8c",
  "#2f7fd0",
  "#6a5bd0",
  "#b14fc0",
  "#e0578f",
] as const;
export const ballColor = (number: number) => BALL_COLORS[Math.min(8, Math.floor(number / 10))]!;

type Ball = { number: number; x: number; y: number; vx: number; vy: number; angle: number };

const MAX_BALLS = 30;
/** Bán kính bóng so với lồng bán kính 1. */
const BALL = 0.135;
const WIRES = 7;

/** Lồng số quay tay: bóng va nhau thật trong một vòng tròn, dây đồng vẽ thành quả cầu xoay. */
export class Cage {
  private readonly context: CanvasRenderingContext2D;
  private readonly observer: ResizeObserver;
  private readonly isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private balls: Ball[] = [];
  private turn = 0;
  private speed = 0;
  private target = 0;
  private frame = 0;
  private last = 0;
  private quietFor = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d")!;
    this.observer = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      this.draw();
    });
    this.observer.observe(canvas);
  }

  /** Bóng trong lồng là các số chưa ra. */
  fill(called: readonly number[]): void {
    this.balls = this.balls.filter((ball) => !called.includes(ball.number));
    const inside = new Set(this.balls.map((ball) => ball.number));
    const waiting = Array.from({ length: 90 }, (_, index) => index + 1).filter(
      (number) => !called.includes(number) && !inside.has(number),
    );
    while (this.balls.length < MAX_BALLS && waiting.length > 0) {
      const [number] = waiting.splice(Math.floor(Math.random() * waiting.length), 1);
      this.balls.push({
        number: number!,
        x: (Math.random() - 0.5) * 1.1,
        y: Math.random() * 0.7,
        vx: 0,
        vy: 0,
        angle: Math.random() * 6,
      });
    }
    if (this.isCalm) for (let i = 0; i < 240; i++) this.step(1 / 60);
    this.start();
  }

  spin(isOn: boolean): void {
    this.target = isOn && !this.isCalm ? 5.2 : 0;
    this.start();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
  }

  private start(): void {
    this.quietFor = 0;
    if (this.frame) return;
    this.last = performance.now();
    const loop = (now: number) => {
      const elapsed = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.speed += (this.target - this.speed) * Math.min(1, elapsed * 4);
      this.turn += this.speed * elapsed;
      for (let i = 0; i < 3; i++) this.step(elapsed / 3);
      this.draw();
      // Bóng nằm yên thì thôi vẽ, đỡ tốn pin.
      this.quietFor = this.speed < 0.02 && this.target === 0 ? this.quietFor + elapsed : 0;
      this.frame = this.quietFor > 2 ? 0 : requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private step(seconds: number): void {
    const { balls } = this;
    const limit = 0.94 - BALL;
    for (const ball of balls) {
      ball.vy += 5.5 * seconds;
      ball.x += ball.vx * seconds;
      ball.y += ball.vy * seconds;
      ball.angle += ball.vx * seconds * 5;
      const far = Math.hypot(ball.x, ball.y);
      if (far > limit) {
        const nx = ball.x / far;
        const ny = ball.y / far;
        ball.x = nx * limit;
        ball.y = ny * limit;
        const out = ball.vx * nx + ball.vy * ny;
        if (out > 0) {
          ball.vx -= 1.45 * out * nx;
          ball.vy -= 1.45 * out * ny;
        }
        // Thành lồng quay kéo bóng theo rồi hất lên.
        const drag = Math.min(1, seconds * 14);
        ball.vx += (-ny * this.speed * 0.85 - ball.vx) * drag * Math.min(1, this.speed);
        ball.vy += (nx * this.speed * 0.85 - ball.vy) * drag * Math.min(1, this.speed);
      }
      const calm = 1 - seconds * (this.speed > 0.5 ? 0.3 : 1.8);
      ball.vx *= calm;
      ball.vy *= calm;
    }
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i]!;
        const b = balls[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 0.001;
        if (gap >= BALL * 2) continue;
        const nx = dx / gap;
        const ny = dy / gap;
        const push = (BALL * 2 - gap) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (hit <= 0) continue;
        a.vx -= hit * 0.8 * nx;
        a.vy -= hit * 0.8 * ny;
        b.vx += hit * 0.8 * nx;
        b.vy += hit * 0.8 * ny;
      }
    }
  }

  private draw(): void {
    const { context: c, canvas } = this;
    const { width, height } = canvas;
    c.clearRect(0, 0, width, height);
    const radius = Math.min(width / 2.7, height / 2.45);
    if (radius < 10) return;
    c.save();
    c.translate(width / 2, radius * 1.12);
    c.scale(radius, radius);
    this.drawStand();
    this.drawWires(false);
    for (const ball of this.balls) this.drawBall(ball);
    this.drawWires(true);
    // Vệt sáng trên mặt cầu.
    const shine = c.createRadialGradient(-0.4, -0.5, 0.05, -0.4, -0.5, 0.8);
    shine.addColorStop(0, "rgb(255 255 255 / 0.28)");
    shine.addColorStop(1, "rgb(255 255 255 / 0)");
    c.fillStyle = shine;
    c.beginPath();
    c.arc(0, 0, 1, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawStand(): void {
    const { context: c } = this;
    c.lineCap = "round";
    c.lineJoin = "round";
    for (const [color, size] of [
      ["#5b2d0c", 0.17],
      ["#c98a2c", 0.11],
      ["#f3cc6b", 0.035],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = size;
      c.beginPath();
      c.moveTo(-1.1, 0);
      c.lineTo(-1.1, 0.35);
      c.quadraticCurveTo(-1.05, 1.02, -0.62, 1.22);
      c.lineTo(0.62, 1.22);
      c.quadraticCurveTo(1.05, 1.02, 1.1, 0.35);
      c.lineTo(1.1, 0);
      c.stroke();
    }
    // Tay quay.
    const y = Math.sin(this.turn) * 0.26;
    c.strokeStyle = "#8a5316";
    c.lineWidth = 0.07;
    c.beginPath();
    c.moveTo(1.1, 0);
    c.lineTo(1.2, 0);
    c.lineTo(1.2, y);
    c.stroke();
    c.fillStyle = "#d5342b";
    c.beginPath();
    c.arc(1.23, y, 0.085, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgb(60 10 0 / 0.28)";
    c.beginPath();
    c.arc(0, 0, 1, 0, Math.PI * 2);
    c.fill();
  }

  private drawWires(isFront: boolean): void {
    const { context: c } = this;
    c.lineWidth = isFront ? 0.026 : 0.018;
    c.strokeStyle = isFront ? "#f0c257" : "#9c6a20";
    for (let i = 0; i < WIRES; i++) {
      const angle = ((this.turn * 0.5 + (i * Math.PI) / WIRES) % Math.PI) - Math.PI / 2;
      const across = Math.sin(angle);
      // Mỗi dây là một vòng tròn: nửa trước đi một bên, nửa sau bên kia.
      const side = isFront ? across : -across;
      c.beginPath();
      c.ellipse(
        0,
        0,
        1,
        Math.abs(side),
        0,
        side > 0 ? 0 : Math.PI,
        side > 0 ? Math.PI : 2 * Math.PI,
      );
      c.stroke();
    }
    for (const x of [-0.6, 0, 0.6]) {
      const half = Math.sqrt(1 - x * x);
      c.beginPath();
      c.ellipse(
        x,
        0,
        half * 0.12,
        half,
        0,
        isFront ? -Math.PI / 2 : Math.PI / 2,
        isFront ? Math.PI / 2 : (3 * Math.PI) / 2,
      );
      c.stroke();
    }
    if (!isFront) return;
    c.lineWidth = 0.05;
    c.strokeStyle = "#ffdf8a";
    c.beginPath();
    c.arc(0, 0, 1, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#c98a2c";
    for (const x of [-1.03, 1.03]) {
      c.beginPath();
      c.arc(x, 0, 0.1, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawBall({ x, y, angle, number }: Ball): void {
    const { context: c } = this;
    c.save();
    c.translate(x, y);
    c.fillStyle = ballColor(number);
    c.beginPath();
    c.arc(0, 0, BALL, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.rotate(angle);
    c.fillStyle = "#fffaf0";
    c.beginPath();
    c.arc(0, 0, BALL * 0.64, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#2a1208";
    // Cỡ chữ dưới 1px bị trình duyệt bỏ qua, nên phóng to rồi thu lại.
    c.scale(0.01, 0.01);
    c.font = "800 11.5px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(number), 0, 0.6);
    c.restore();
    c.fillStyle = "rgb(255 255 255 / 0.45)";
    c.beginPath();
    c.ellipse(-BALL * 0.35, -BALL * 0.55, BALL * 0.32, BALL * 0.18, -0.5, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}
