import { lengthOf, stepHead, wrapAngle, type Head, type Steer } from "@/games/snake/body";
import type { SnakeMove } from "@/games/snake/logic";
import { readTrail, type PackedSnake } from "@/games/snake/wire";

/** Lệch quá ngần này thì nhảy thẳng về chỗ đúng (vừa sống lại). */
const SNAP = 160;
const PENDING_MAX = 30;
/** Đoán đường đi của rắn khác tối đa chừng này nhịp. */
const LEAD_MAX = 7;
/** Phần lệch tan dần từ đầu xuống ngần này đốt. */
const BEND = 9;

export const headOf = ({ at: [x, y, heading] }: PackedSnake): Head => ({
  x: x / 10,
  y: y / 10,
  heading: heading / 1000,
});

const blend = (a: Head, b: Head, share: number): Head => ({
  x: a.x + (b.x - a.x) * share,
  y: a.y + (b.y - a.y) * share,
  heading: a.heading + wrapAngle(b.heading - a.heading) * share,
});

export type Shape = Head & {
  /** Đường thân từ đầu tới đuôi: x0, y0, x1, y1… */
  path: number[];
  mass: number;
};

/**
 * Một con rắn trên màn hình. Khung hình nào từ server về cũng đã cũ, nên phần đầu được cho trườn
 * trước bằng đúng công thức của server: rắn của mình theo lệnh đã gửi mà server chưa chạy tới, rắn
 * người khác theo hướng nó đang nhắm. Đoán sai thì phần lệch tan dần chứ không giật.
 */
export class Crawler {
  private snake: PackedSnake | null = null;
  private trail: number[] = [];
  private tick = 0;
  /** Từ đầu rắn server gửi, trườn trước từng nhịp một. */
  private heads: Head[] = [];
  private error = { x: 0, y: 0, heading: 0 };
  private mass = 0;
  private seq = 0;
  private pending: SnakeMove[] = [];
  private before: Head | null = null;

  /** Mình đang cầm lái con này. */
  isDriven = false;

  get lag(): number {
    return this.pending.length;
  }

  reset(): void {
    this.snake = null;
    this.pending = [];
    this.before = null;
    this.isDriven = false;
  }

  receive(snake: PackedSnake, tick: number, now: number, alpha: number): void {
    const old = this.snake && this.shown(now, alpha);
    const wasDead = this.snake === null || this.snake.respawnAt !== null;
    this.snake = snake;
    this.trail = readTrail(snake);
    this.tick = tick;
    this.seq = Math.max(this.seq, snake.ack);
    this.pending = this.pending.filter(({ seq }) => seq > snake.ack).slice(-PENDING_MAX);
    const last = this.heads.at(-1);
    this.heads = [headOf(snake)];
    if (this.isDriven) {
      for (const move of this.pending) this.push(move);
      const current = this.heads.at(-1)!;
      // Giữ nguyên quãng đang trườn dở giữa hai nhịp, chỉ dời cả quãng về chỗ đúng.
      if (this.before && last) {
        this.before = {
          x: this.before.x + current.x - last.x,
          y: this.before.y + current.y - last.y,
          heading: this.before.heading + wrapAngle(current.heading - last.heading),
        };
      }
    } else {
      this.lead();
    }
    this.error = { x: 0, y: 0, heading: 0 };
    if (wasDead || !old) {
      this.mass = snake.mass;
      return;
    }
    const next = this.shown(now, alpha);
    const [x, y] = [old.x - next.x, old.y - next.y];
    if (Math.hypot(x, y) > SNAP) return;
    this.error = { x, y, heading: wrapAngle(old.heading - next.heading) };
  }

  /** Người chơi bỏ máy: con rắn này lại đi theo server như mọi con khác. */
  letGo(now: number, alpha: number): void {
    const old = this.shown(now, alpha);
    this.isDriven = false;
    this.pending = [];
    this.before = null;
    this.heads = [headOf(this.snake!)];
    this.lead();
    this.error = { x: 0, y: 0, heading: 0 };
    const next = this.shown(now, alpha);
    this.error = {
      x: old.x - next.x,
      y: old.y - next.y,
      heading: wrapAngle(old.heading - next.heading),
    };
  }

  /** Đoán trước vài nhịp theo hướng con rắn đang nhắm. */
  private lead(): void {
    const { at, boost } = this.snake!;
    for (let i = 0; i <= LEAD_MAX; i++) this.push({ aim: at[3] / 1000, boost });
  }

  private push(steer: Steer): void {
    this.heads.push(stepHead(this.heads.at(-1)!, steer, this.snake!.mass));
  }

  /** Chạy ngay một nhịp theo lệnh của mình; trả lệnh để gửi đi. */
  drive(steer: Steer, now: number): SnakeMove {
    if (!this.isDriven) {
      const from = this.shown(now, 0);
      this.isDriven = true;
      this.pending = [];
      this.heads = [this.heads[0]!];
      this.before = this.heads[0]!;
      const to = this.before;
      this.error = { x: from.x - to.x, y: from.y - to.y, heading: 0 };
    }
    const move = { ...steer, seq: ++this.seq };
    this.pending.push(move);
    this.before = this.heads.at(-1)!;
    this.push(move);
    return move;
  }

  /** `now` là nhịp hiện tại của server có phần lẻ; `alpha` là phần đã qua của nhịp bên mình. */
  private shown(now: number, alpha: number): Head {
    let head: Head;
    if (this.isDriven) head = blend(this.before ?? this.heads[0]!, this.heads.at(-1)!, alpha);
    else {
      const ahead = Math.max(0, Math.min(LEAD_MAX, now - this.tick));
      const index = Math.floor(ahead);
      head = blend(this.heads[index]!, this.heads[index + 1]!, ahead - index);
    }
    const { x, y, heading } = this.error;
    return { x: head.x + x, y: head.y + y, heading: head.heading + heading };
  }

  shape(now: number, alpha: number, elapsedMs: number): Shape {
    const fade = Math.exp(-elapsedMs / 110);
    const { error } = this;
    this.error = { x: error.x * fade, y: error.y * fade, heading: error.heading * fade };
    this.mass += (this.snake!.mass - this.mass) * (1 - Math.exp(-elapsedMs / 160));
    const head = this.shown(now, alpha);
    const behind = this.isDriven
      ? this.heads.length - 1
      : Math.floor(Math.max(0, Math.min(LEAD_MAX, now - this.tick))) + 1;
    const points: number[] = [];
    for (let i = behind - 1; i >= 0; i--) points.push(this.heads[i]!.x, this.heads[i]!.y);
    return { ...head, mass: this.mass, path: this.pathFrom(head, points) };
  }

  private pathFrom(head: Head, ahead: number[]): number[] {
    const [cos, sin] = [Math.cos(head.heading), Math.sin(head.heading)];
    const path = [head.x, head.y];
    let left = lengthOf(this.mass);
    let [px, py] = path as [number, number];
    let hasLeft = false;
    let bend = 0;
    const total = ahead.length + this.trail.length;
    for (let i = 0; i < total && left > 0; i += 2) {
      const from = i < ahead.length ? ahead : this.trail;
      const at = i < ahead.length ? i : i - ahead.length;
      const weight = Math.max(0, 1 - ++bend / BEND);
      let x = from[at]! + this.error.x * weight;
      let y = from[at + 1]! + this.error.y * weight;
      // Đốt sát ngay đầu hoặc còn nằm phía trước đầu thì bỏ, không thì cổ bị gập.
      if (!hasLeft && (x - head.x) * cos + (y - head.y) * sin > -6) continue;
      hasLeft = true;
      const far = Math.hypot(x - px, y - py);
      if (far < 1) continue;
      if (far > left) [x, y] = [px + ((x - px) * left) / far, py + ((y - py) * left) / far];
      left -= far;
      path.push(x, y);
      [px, py] = [x, y];
    }
    if (path.length === 2) path.push(head.x - cos * 12, head.y - sin * 12);
    return path;
  }
}
