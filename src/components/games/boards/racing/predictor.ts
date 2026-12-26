import type { RacingMove, RacingView } from "@/games/racing/logic";
import { TICK_MS, stepCar, wrapAngle, type Car, type RaceInput } from "@/games/racing/physics";
import { trackOf } from "@/games/racing/tracks";

export type Place = { x: number; z: number; heading: number };
/** Lệch quá ngần này mét thì nhảy thẳng về chỗ đúng. */
const SNAP = 12;
const PENDING_MAX = 40;

const minus = (a: Place, b: Place): Place => ({
  x: a.x - b.x,
  z: a.z - b.z,
  heading: wrapAngle(a.heading - b.heading),
});
const plus = (a: Place, b: Place): Place => ({
  x: a.x + b.x,
  z: a.z + b.z,
  heading: a.heading + b.heading,
});
const scaled = ({ x, z, heading }: Place, factor: number): Place => ({
  x: x * factor,
  z: z * factor,
  heading: heading * factor,
});
const NOWHERE: Place = { x: 0, z: 0, heading: 0 };

/**
 * Xe của mình chạy ngay khi bấm, không đợi server. Khung hình về thì lấy trạng thái server đã tính
 * rồi chạy lại những lệnh server chưa kịp chạy. Bị húc hay trúng đòn thì hai bên lệch nhau: phần
 * lệch được giữ lại rồi tan dần, nên trên màn hình xe trượt về chỗ đúng chứ không giật.
 */
export class Predictor {
  car: Car | null = null;
  private seq = 0;
  private pending: RacingMove[] = [];
  private before: Place = NOWHERE;
  private error: Place = NOWHERE;

  constructor(private readonly seat: number) {}

  /** Số lệnh đã gửi mà server chưa chạy tới, tức độ trễ của đường truyền tính bằng nhịp. */
  get lag(): number {
    return this.pending.length;
  }

  reset(): void {
    this.car = null;
    this.pending = [];
    this.error = NOWHERE;
  }

  receive(view: RacingView): void {
    const mine = view.cars[this.seat]!;
    const track = trackOf(view.track);
    this.seq = Math.max(this.seq, mine.ack);
    this.pending = this.pending.filter(({ seq }) => seq > mine.ack).slice(-PENDING_MAX);
    let next: Car = mine;
    for (const move of this.pending) next = stepCar(next, move, track);
    const gap = this.car ? minus(this.car, next) : NOWHERE;
    if (!this.car || Math.hypot(gap.x, gap.z) > SNAP) {
      this.before = next;
      this.error = NOWHERE;
    } else {
      this.error = plus(this.error, gap);
      this.before = minus(this.before, gap);
    }
    this.car = next;
  }

  step(input: RaceInput, view: RacingView): RacingMove {
    const move: RacingMove = { ...input, seq: ++this.seq };
    const car = this.car ?? view.cars[this.seat]!;
    this.before = car;
    this.pending.push(move);
    this.car = stepCar(car, move, trackOf(view.track));
    return move;
  }

  /** Chỗ để vẽ; `alpha` là phần đã qua của nhịp hiện tại. */
  place(alpha: number, elapsedMs: number): Place {
    this.error = scaled(this.error, Math.exp(-elapsedMs / 110));
    const car = this.car!;
    return plus(plus(this.before, scaled(minus(car, this.before), alpha)), this.error);
  }
}

/** Đoán tối đa chừng này giây về phía trước; xa hơn thì đoán sai nhiều hơn đúng. */
const LEAD_MAX = 0.3;

/**
 * Xe của người khác: khung hình nào về cũng đã cũ, nên vẽ ở chỗ xe đó ĐANG tới, tính từ vận tốc và
 * độ quay. Nhờ vậy hai xe chạy sát nhau thì trên màn hình cũng sát nhau, húc là thấy húc.
 */
export class Ghost {
  car: Car | null = null;
  private tick = 0;
  private turn = 0;
  private error: Place = NOWHERE;

  reset(): void {
    this.car = null;
    this.error = NOWHERE;
  }

  receive(car: Car, tick: number, now: number): void {
    const shown = this.car ? plus(this.ahead(now), this.error) : null;
    if (this.car && tick > this.tick) {
      const turn =
        wrapAngle(car.heading - this.car.heading) / (((tick - this.tick) * TICK_MS) / 1000);
      this.turn = Math.max(-2.2, Math.min(2.2, turn));
    }
    this.car = car;
    this.tick = tick;
    if (!shown) return;
    const gap = minus(shown, this.ahead(now));
    this.error = Math.hypot(gap.x, gap.z) > SNAP ? NOWHERE : gap;
  }

  /** `now` là nhịp hiện tại của server, có phần lẻ, đã cộng thêm độ trễ của mình. */
  place(now: number, elapsedMs: number): Place {
    this.error = scaled(this.error, Math.exp(-elapsedMs / 130));
    return plus(this.ahead(now), this.error);
  }

  private ahead(now: number): Place {
    const { x, z, heading, vx, vz } = this.car!;
    const time = Math.max(0, Math.min(LEAD_MAX, ((now - this.tick) * TICK_MS) / 1000));
    // Đi theo cung tròn: lấy hướng ở giữa quãng.
    const half = (this.turn * time) / 2;
    const [sin, cos] = [Math.sin(half), Math.cos(half)];
    return {
      x: x + (vx * cos + vz * sin) * time,
      z: z + (vz * cos - vx * sin) * time,
      heading: heading + this.turn * time,
    };
  }
}
