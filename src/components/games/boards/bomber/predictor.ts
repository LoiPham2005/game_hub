import type { BomberMove, BomberView } from "@/games/bomber/game";
import { COLS } from "@/games/bomber/arenas";
import { UNIT, cellOf, solidFor, stepOf, walk, type Dir, type Fighter } from "@/games/bomber/logic";

type Point = { x: number; y: number };
/** Lệch quá ngần này thì nhảy thẳng về chỗ đúng, trượt từ từ trông như bị kéo. */
const SNAP = 160;

/**
 * Nhân vật của mình đi ngay khi bấm, không đợi server. Mỗi lệnh có số thứ tự; khi khung hình về,
 * lấy vị trí server đã tính rồi đi lại các lệnh server chưa chạy tới. Hai bên dùng chung `walk` nên
 * bình thường ra đúng một chỗ; chỉ lệch khi bị người khác chặn, lúc đó sửa dần cho khỏi giật.
 */
export class Predictor {
  private seq = 0;
  private pending: BomberMove[] = [];
  private planted: { seq: number; cell: number }[] = [];
  private before: Point = { x: 0, y: 0 };
  private now: Point = { x: 0, y: 0 };
  private error: Point = { x: 0, y: 0 };
  private started = false;

  constructor(private readonly seat: number) {}

  /** Bom vừa đặt mà server chưa kịp báo về. */
  get newBombs(): readonly number[] {
    return this.planted.map(({ cell }) => cell);
  }

  reset(): void {
    this.started = false;
    this.pending = [];
    this.planted = [];
    this.error = { x: 0, y: 0 };
  }

  receive(view: BomberView): void {
    const me = view.players[this.seat]!;
    this.seq = Math.max(this.seq, me.ack);
    this.pending = this.pending.filter(({ seq }) => seq > me.ack);
    this.planted = this.planted.filter(({ seq }) => seq > me.ack);
    let next: Point = { x: me.x, y: me.y };
    for (const { dir } of this.pending) if (dir !== null) next = this.advance(next, dir, me, view);
    const gap = { x: this.now.x - next.x, y: this.now.y - next.y };
    if (!this.started || Math.hypot(gap.x, gap.y) > SNAP) {
      this.started = true;
      this.before = next;
      this.error = { x: 0, y: 0 };
    } else {
      this.error = { x: this.error.x + gap.x, y: this.error.y + gap.y };
      this.before = { x: this.before.x - gap.x, y: this.before.y - gap.y };
    }
    this.now = next;
  }

  /** Một nhịp bấm phím; trả lệnh cần gửi, hoặc `null` khi đứng yên. */
  step(dir: Dir | null, bomb: boolean, view: BomberView): BomberMove | null {
    this.before = this.now;
    if (dir === null && !bomb) return null;
    const me = view.players[this.seat]!;
    const move: BomberMove = { seq: ++this.seq, dir, bomb, ticks: 1 };
    this.pending.push(move);
    if (bomb && this.canPlant(me, view))
      this.planted.push({ seq: move.seq, cell: cellOf(this.now) });
    if (dir !== null) this.now = this.advance(this.now, dir, me, view);
    return move;
  }

  /** Vị trí để vẽ; `alpha` là phần đã qua của nhịp hiện tại. */
  position(alpha: number, elapsedMs: number): Point {
    const fade = Math.exp(-elapsedMs / 70);
    this.error = { x: this.error.x * fade, y: this.error.y * fade };
    return {
      x: this.before.x + (this.now.x - this.before.x) * alpha + this.error.x,
      y: this.before.y + (this.now.y - this.before.y) * alpha + this.error.y,
    };
  }

  private canPlant(me: Fighter, view: BomberView): boolean {
    const cell = cellOf(this.now);
    const mine = view.bombs.filter(({ owner }) => owner === this.seat).length;
    return (
      mine + this.planted.length < me.bombs &&
      !view.bombs.some((bomb) => cellOf(bomb) === cell) &&
      !this.planted.some((bomb) => bomb.cell === cell)
    );
  }

  private advance(from: Point, dir: Dir, me: Fighter, view: BomberView): Point {
    const bombs = [
      ...view.bombs,
      ...this.planted.map(({ cell }) => ({
        x: (cell % COLS) * UNIT,
        y: Math.floor(cell / COLS) * UNIT,
      })),
    ];
    return walk(from, dir, stepOf(me), solidFor({ grid: view.grid, bombs }));
  }
}
