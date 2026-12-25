/**
 * Mô phỏng bàn bida. Server tính kết quả, trình duyệt chạy lại ĐÚNG phép tính này để chiếu cú đánh,
 * nên chỉ dùng + - * / và `Math.sqrt`: `sin`, `cos`, `pow` có thể lệch số cuối giữa các trình duyệt.
 */
export type Point = readonly [x: number, y: number];
/** Bi 0 là bi cái; `null` là đã rơi lỗ. */
export type Balls = readonly (Point | null)[];

export type Shot = {
  /** Hướng đánh, độ dài tuỳ ý khác 0. */
  dx: number;
  dy: number;
  /** 0 tới 1. */
  power: number;
  /** -1 kéo (bi cái lùi lại sau khi chạm), 0 giữa bi, 1 đẩy (bi cái chạy theo). */
  spin: number;
};

export const TABLE_WIDTH = 200;
export const TABLE_HEIGHT = 100;
export const BALL_RADIUS = 2.8;
export const MAX_SPEED = 620;

/** Nửa miệng lỗ tính dọc theo băng: lỗ góc, lỗ giữa. */
const CORNER_GAP = 7.8;
const SIDE_GAP = 6.2;
export const POCKETS: readonly { x: number; y: number; radius: number }[] = [
  { x: 0, y: 0, radius: 5.4 },
  { x: TABLE_WIDTH / 2, y: -1.4, radius: 4.2 },
  { x: TABLE_WIDTH, y: 0, radius: 5.4 },
  { x: 0, y: TABLE_HEIGHT, radius: 5.4 },
  { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT + 1.4, radius: 4.2 },
  { x: TABLE_WIDTH, y: TABLE_HEIGHT, radius: 5.4 },
];
/** Các đoạn băng dài theo trục x (dùng cho cả hai băng trên, dưới). */
export const LONG_RAILS: readonly Point[] = [
  [CORNER_GAP, TABLE_WIDTH / 2 - SIDE_GAP],
  [TABLE_WIDTH / 2 + SIDE_GAP, TABLE_WIDTH - CORNER_GAP],
];
export const SHORT_RAIL: Point = [CORNER_GAP, TABLE_HEIGHT - CORNER_GAP];
/** Mép miệng lỗ: bi chạm vào đây thì nảy như chạm một điểm. */
const JAWS: readonly Point[] = [
  ...LONG_RAILS.flat().flatMap((x): Point[] => [
    [x, 0],
    [x, TABLE_HEIGHT],
  ]),
  ...SHORT_RAIL.flatMap((y): Point[] => [
    [0, y],
    [TABLE_WIDTH, y],
  ]),
];

const STEPS_PER_SECOND = 300;
export const STEP_MS = 1000 / STEPS_PER_SECOND;
const DT = 1 / STEPS_PER_SECOND;
const SLIDE = 165 * DT;
const ROLL = 34 * DT;
const BALL_BOUNCE = 0.95;
const RAIL_BOUNCE = 0.76;
const RAIL_GRIP = 0.94;
const DIAMETER = BALL_RADIUS * 2;
const MAX_STEPS = 20 * STEPS_PER_SECOND;

/** `w` là vận tốc mà vòng quay của bi đang muốn: bằng `v` thì bi lăn đều, lệch thì bi đang trượt. */
type Body = { x: number; y: number; vx: number; vy: number; wx: number; wy: number };

export type Impact = { kind: "ball" | "rail" | "pocket"; speed: number };

export class Simulation {
  readonly bodies: (Body | null)[];
  /** Bi đầu tiên bi cái chạm, `null` nếu không chạm bi nào. */
  firstHit: number | null = null;
  readonly pocketed: number[] = [];
  /** Có bi chạm băng sau khi bi cái đã chạm bi khác. */
  railAfterHit = false;
  steps = 0;
  /** Va chạm trong bước vừa rồi, để phát tiếng. */
  impacts: Impact[] = [];

  constructor(balls: Balls, shot: Shot) {
    this.bodies = balls.map(
      (ball) => ball && { x: ball[0], y: ball[1], vx: 0, vy: 0, wx: 0, wy: 0 },
    );
    const cue = this.bodies[0]!;
    const speed = (MAX_SPEED * shot.power) / Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy);
    cue.vx = shot.dx * speed;
    cue.vy = shot.dy * speed;
    cue.wx = cue.vx * shot.spin;
    cue.wy = cue.vy * shot.spin;
  }

  /** Vị trí các bi, làm tròn để hai bên lưu cùng một con số. */
  get balls(): (Point | null)[] {
    return this.bodies.map(
      (body) => body && [Math.round(body.x * 1000) / 1000, Math.round(body.y * 1000) / 1000],
    );
  }

  /** Chạy tới khi mọi bi đứng yên. */
  finish(): this {
    while (this.step());
    return this;
  }

  /** Tiến một bước; `false` khi mọi bi đã dừng. */
  step(): boolean {
    this.impacts = [];
    let moving = false;
    for (const body of this.bodies) {
      if (!body) continue;
      applyFriction(body);
      if (body.vx === 0 && body.vy === 0 && body.wx === 0 && body.wy === 0) continue;
      moving = true;
      body.x += body.vx * DT;
      body.y += body.vy * DT;
    }
    if (!moving || this.steps >= MAX_STEPS) return false;
    this.steps++;
    this.collideBalls();
    this.bodies.forEach((body, ball) => {
      if (!body || (body.vx === 0 && body.vy === 0)) return;
      if (this.fallsIn(body)) {
        this.impacts.push({ kind: "pocket", speed: speedOf(body) });
        this.pocketed.push(ball);
        this.bodies[ball] = null;
      } else {
        this.bounce(body);
      }
    });
    return true;
  }

  private collideBalls(): void {
    const { bodies } = this;
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx > DIAMETER || dx < -DIAMETER || dy > DIAMETER || dy < -DIAMETER) continue;
        const gap = dx * dx + dy * dy - DIAMETER * DIAMETER;
        if (gap >= 0) continue;
        const rx = b.vx - a.vx;
        const ry = b.vy - a.vy;
        const closing = dx * rx + dy * ry;
        if (closing >= 0) continue;

        // Lùi về đúng lúc hai bi chạm nhau, không thì góc văng lệch thấy rõ.
        const relative = rx * rx + ry * ry;
        const back = Math.min(
          DT,
          (closing + Math.sqrt(closing * closing - relative * gap)) / relative,
        );
        a.x -= a.vx * back;
        a.y -= a.vy * back;
        b.x -= b.vx * back;
        b.y -= b.vy * back;
        const nx = b.x - a.x;
        const ny = b.y - a.y;
        const length = Math.sqrt(nx * nx + ny * ny);
        const push = (((1 + BALL_BOUNCE) / 2) * (rx * nx + ry * ny)) / (length * length);
        a.vx += push * nx;
        a.vy += push * ny;
        b.vx -= push * nx;
        b.vy -= push * ny;
        a.x += a.vx * back;
        a.y += a.vy * back;
        b.x += b.vx * back;
        b.y += b.vy * back;

        this.impacts.push({ kind: "ball", speed: Math.abs(push * length) });
        if (i === 0) this.firstHit ??= j;
      }
    }
  }

  private fallsIn({ x, y }: Body): boolean {
    if (x < 0 || y < 0 || x > TABLE_WIDTH || y > TABLE_HEIGHT) return true;
    return POCKETS.some((pocket) => {
      const dx = x - pocket.x;
      const dy = y - pocket.y;
      return dx * dx + dy * dy < pocket.radius * pocket.radius;
    });
  }

  private bounce(body: Body): void {
    const speed = speedOf(body);
    let touched = false;
    if (LONG_RAILS.some(([from, to]) => body.x >= from && body.x <= to)) {
      const wall = body.vy < 0 ? BALL_RADIUS : TABLE_HEIGHT - BALL_RADIUS;
      if (body.vy < 0 ? body.y < wall : body.y > wall) {
        body.y = 2 * wall - body.y;
        body.vy *= -RAIL_BOUNCE;
        body.vx *= RAIL_GRIP;
        touched = true;
      }
    }
    if (body.y >= SHORT_RAIL[0] && body.y <= SHORT_RAIL[1]) {
      const wall = body.vx < 0 ? BALL_RADIUS : TABLE_WIDTH - BALL_RADIUS;
      if (body.vx < 0 ? body.x < wall : body.x > wall) {
        body.x = 2 * wall - body.x;
        body.vx *= -RAIL_BOUNCE;
        body.vy *= RAIL_GRIP;
        touched = true;
      }
    }
    if (!touched) {
      for (const [x, y] of JAWS) {
        const dx = body.x - x;
        const dy = body.y - y;
        const square = dx * dx + dy * dy;
        const closing = body.vx * dx + body.vy * dy;
        if (square >= BALL_RADIUS * BALL_RADIUS || closing >= 0) continue;
        const push = ((1 + RAIL_BOUNCE) * closing) / square;
        body.vx -= push * dx;
        body.vy -= push * dy;
        touched = true;
      }
    }
    if (!touched) return;
    // Băng giữ bi lại nên sau khi nảy coi như bi lăn đều.
    body.wx = body.vx;
    body.wy = body.vy;
    this.impacts.push({ kind: "rail", speed });
    if (this.firstHit !== null) this.railAfterHit = true;
  }
}

const speedOf = ({ vx, vy }: Body) => Math.sqrt(vx * vx + vy * vy);

function applyFriction(body: Body): void {
  const sx = body.vx - body.wx;
  const sy = body.vy - body.wy;
  const slip = Math.sqrt(sx * sx + sy * sy);
  if (slip > 3.5 * SLIDE) {
    const pull = SLIDE / slip;
    body.vx -= sx * pull;
    body.vy -= sy * pull;
    body.wx += sx * pull * 2.5;
    body.wy += sy * pull * 2.5;
    return;
  }
  const vx = (5 * body.vx + 2 * body.wx) / 7;
  const vy = (5 * body.vy + 2 * body.wy) / 7;
  const speed = Math.sqrt(vx * vx + vy * vy);
  const keep = speed > ROLL ? 1 - ROLL / speed : 0;
  body.vx = body.wx = vx * keep;
  body.vy = body.wy = vy * keep;
}
