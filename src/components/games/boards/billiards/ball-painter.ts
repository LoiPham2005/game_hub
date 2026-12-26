import { EIGHT } from "@/games/billiards/logic";
import {
  BALL_RADIUS,
  POCKETS,
  TABLE_HEIGHT,
  type Balls,
  type Point,
} from "@/games/billiards/physics";

export const BALL_COLORS = [
  "#fffdf6",
  "#f4bd1a",
  "#2458c5",
  "#d8342c",
  "#7443ad",
  "#f07f22",
  "#2a9348",
  "#8a2a38",
];
export const colorOf = (ball: number) => (ball === EIGHT ? "#1b1b20" : BALL_COLORS[ball % 8]!);

type Vector = readonly [x: number, y: number, z: number];
/** Hướng của bi: trục qua số, trục vuông góc với dải sọc, trục còn lại. */
type Pose = readonly [spot: Vector, band: Vector, side: Vector];
type Look = {
  pose: Pose;
  at: Point | null;
  /** Ảnh bi ở hướng hiện tại; vẽ lại khi bi xoay. */
  sprite: HTMLCanvasElement;
  isStale: boolean;
};
type Fall = { ball: number; from: Point; to: Point; started: number };

const FALL_MS = 260;
/** Nhảy xa hơn ngần này trong một khung là đặt lại bi, không phải lăn. */
const JUMP = 40;
const LIGHT: Vector = [-0.42, -0.52, 0.744];
const IVORY = [255, 253, 244] as const;
const INK = [27, 27, 32] as const;
const GLYPH_SIZE = 40;

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const channels = (color: string) =>
  [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16)) as unknown as Vector;

/** Lăn theo hướng (dx, dy): đỉnh bi chạy về phía trước. */
function roll([x, y, z]: Vector, dx: number, dy: number, cos: number, sin: number): Vector {
  const along = x * dx + y * dy;
  const forward = along * cos + z * sin;
  return [x + (forward - along) * dx, y + (forward - along) * dy, z * cos - along * sin];
}

/** Số trên bi, dạng độ đậm từng điểm. */
function drawGlyph(ball: number): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GLYPH_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.font = `800 ${ball > 9 ? 25 : 32}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(ball), GLYPH_SIZE / 2, GLYPH_SIZE / 2 + 2);
  return context.getImageData(0, 0, GLYPH_SIZE, GLYPH_SIZE).data;
}

/**
 * Vẽ bi như quả cầu thật: xoay theo quãng đường lăn, có số, sọc, bóng sáng. Chỉ là hình ảnh, không
 * ảnh hưởng tới kết quả cú đánh.
 */
export class BallPainter {
  private readonly context: CanvasRenderingContext2D;
  private readonly glyphs = Array.from({ length: 16 }, (_, ball) =>
    ball ? drawGlyph(ball) : null,
  );
  private readonly looks: Look[];
  private falls: Fall[] = [];
  private frame = 0;
  private radius = 0;
  private wasUpright = false;
  private balls: Balls = [];
  private view: { scale: number; margin: number } = { scale: 1, margin: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d")!;
    this.looks = Array.from({ length: 16 }, () => {
      const pose: Pose = [
        [0, 0, 1],
        [0, 1, 0],
        [1, 0, 0],
      ];
      // Mỗi bi nghiêng một chút như vừa xếp bằng tay.
      const angle = Math.random() * Math.PI * 2;
      const tilt = Math.random() * 0.7;
      const turn = (axis: Vector) =>
        roll(axis, Math.cos(angle), Math.sin(angle), Math.cos(tilt), Math.sin(tilt));
      return {
        pose: [turn(pose[0]), turn(pose[1]), turn(pose[2])],
        at: null,
        sprite: document.createElement("canvas"),
        isStale: true,
      };
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
  }

  /** `margin`: viền gỗ quanh mặt bàn, cùng đơn vị với toạ độ bi. */
  update(balls: Balls, isUpright: boolean, tableWidth: number, margin: number): void {
    const { canvas, looks } = this;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.view = { scale: width / (tableWidth + margin * 2), margin };
    const radius = BALL_RADIUS * this.view.scale;
    if (radius !== this.radius) {
      this.radius = radius;
      looks.forEach((look) => (look.isStale = true));
    }
    const place = ([x, y]: Point): Point => (isUpright ? [TABLE_HEIGHT - y, x] : [x, y]);
    const isTurned = this.wasUpright !== isUpright;
    this.wasUpright = isUpright;

    looks.forEach((look, ball) => {
      const spot = balls[ball];
      const at = spot ? place(spot) : null;
      const before = isTurned ? null : look.at;
      if (at && before) this.spin(look, at[0] - before[0], at[1] - before[1]);
      if (!at && before) this.drop(ball, before, place);
      look.at = at;
    });
    this.balls = balls;
    this.paint();
  }

  private spin(look: Look, x: number, y: number): void {
    const distance = Math.hypot(x, y);
    if (distance < 1e-4 || distance > JUMP) return;
    const angle = distance / BALL_RADIUS;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const turn = (axis: Vector) => roll(axis, x / distance, y / distance, cos, sin);
    look.pose = [turn(look.pose[0]), turn(look.pose[1]), turn(look.pose[2])];
    look.isStale = true;
  }

  private drop(ball: number, from: Point, place: (point: Point) => Point): void {
    const [to] = POCKETS.map(({ x, y }) => place([x, y])).sort(
      (a, b) =>
        Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]),
    );
    this.falls.push({ ball, from, to: to!, started: performance.now() });
  }

  private paint = (): void => {
    const { context, canvas, looks, balls } = this;
    cancelAnimationFrame(this.frame);
    context.clearRect(0, 0, canvas.width, canvas.height);
    const now = performance.now();
    this.falls = this.falls.filter(({ started }) => now - started < FALL_MS);
    for (const { ball, from, to, started } of this.falls) {
      const progress = Math.min(1, Math.max(0, now - started) / FALL_MS);
      const at: Point = [
        from[0] + (to[0] - from[0]) * progress,
        from[1] + (to[1] - from[1]) * progress,
      ];
      this.stamp(ball, at, 1 - progress * 0.45, 1 - progress ** 3);
    }
    looks.forEach(({ at }, ball) => {
      if (at && balls[ball]) this.stamp(ball, at, 1, 1);
    });
    if (this.falls.length > 0) this.frame = requestAnimationFrame(this.paint);
  };

  private stamp(ball: number, [x, y]: Point, size: number, opacity: number): void {
    const { context, view } = this;
    const look = this.looks[ball]!;
    if (look.isStale) this.render(ball, look);
    const side = look.sprite.width * size;
    context.globalAlpha = opacity;
    context.drawImage(
      look.sprite,
      (x + view.margin) * view.scale - side / 2,
      (y + view.margin) * view.scale - side / 2,
      side,
      side,
    );
    context.globalAlpha = 1;
  }

  /** Tính màu từng điểm ảnh của quả cầu. */
  private render(ball: number, look: Look): void {
    const { radius } = this;
    const side = Math.max(4, Math.ceil(radius * 2) + 2);
    const { sprite, pose } = look;
    const [spot, band, across] = pose;
    sprite.width = sprite.height = side;
    const context = sprite.getContext("2d")!;
    const image = context.createImageData(side, side);
    const color = channels(colorOf(ball));
    const glyph = this.glyphs[ball];
    for (let row = 0; row < side; row++) {
      for (let column = 0; column < side; column++) {
        const x = (column + 0.5 - side / 2) / radius;
        const y = (row + 0.5 - side / 2) / radius;
        const square = x * x + y * y;
        const coverage = Math.min(1, (1 - Math.sqrt(square)) * radius + 0.5);
        if (coverage <= 0) continue;
        const point: Vector = [x, y, Math.sqrt(Math.max(0, 1 - square))];
        const facing = dot(point, spot);
        const [u, v] = [dot(point, across) * Math.sign(facing || 1), dot(point, band)];

        let paint: readonly number[] = ball > EIGHT && Math.abs(v) > 0.58 ? IVORY : color;
        if (ball === 0) {
          // Chấm đỏ trên bi cái để thấy nó đang xoáy.
          const isDotted = pose.some((axis) => Math.abs(dot(point, axis)) > 0.975);
          paint = isDotted ? channels("#d8342c") : IVORY;
        } else if (Math.abs(facing) > 0.855) {
          const [gx, gy] = [u, v].map((value) => Math.floor((value / 1.04 + 0.5) * GLYPH_SIZE));
          const ink = glyph![(gy! * GLYPH_SIZE + gx!) * 4 + 3]! / 255;
          paint = IVORY.map((value, index) => value + (INK[index]! - value) * ink);
        }
        const light = Math.max(0, dot(point, LIGHT));
        const shade = 0.42 + light * 0.68;
        const shine = light ** 34 * 190;
        const index = (row * side + column) * 4;
        for (let channel = 0; channel < 3; channel++) {
          image.data[index + channel] = paint[channel]! * shade + shine;
        }
        image.data[index + 3] = coverage * 255;
      }
    }
    context.putImageData(image, 0, 0);
    look.isStale = false;
  }
}
