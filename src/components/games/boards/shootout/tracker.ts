import { solidsOf } from "@/games/shootout/combat";
import {
  stepFighter,
  type Buttons,
  type Fighter,
  type ShootoutMove,
} from "@/games/shootout/fighter";
import type { Shell } from "@/games/shootout/match";
import type { ShootoutView } from "@/games/shootout/wire";
import { wrapAngle, type Block, type Point } from "@/games/shootout/world";

const PENDING_MAX = 40;
const FRAMES_MAX = 16;
/** Người khác được vẽ trễ chừng này nhịp, để lúc nào cũng có hai khung hình mà nội suy ở giữa. */
export const DELAY = 2;
/** Lệch quá ngần này mét thì nhảy thẳng tới: vừa sống lại ở chỗ khác. */
const SNAP = 3;

const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const mixAngle = (from: number, to: number, part: number) => from + wrapAngle(to - from) * part;

/**
 * Nơi vẽ từng người. Mình thì chạy ngay khi bấm; người khác lấy từ những khung hình đã về. Khung mới
 * nói khác thì phần lệch tan dần chứ không giật.
 */
export class Tracker {
  private readonly frames: ShootoutView[] = [];
  private seq = 0;
  private pending: ShootoutMove[] = [];
  private mine: { before: Fighter; now: Fighter } | null = null;
  private solids: Block[] = [];
  private part = 0;
  private error: Point = { x: 0, y: 0, z: 0 };

  constructor(private readonly seat: number | null) {}

  /** Thân mình theo máy này, đã tính cả những lệnh server chưa kịp chạy. */
  get me(): Fighter | null {
    return this.mine?.now ?? null;
  }
  get walls(): readonly Block[] {
    return this.solids;
  }

  clear(): void {
    this.frames.length = 0;
    this.mine = null;
    this.pending = [];
  }

  receive(view: ShootoutView): void {
    this.frames.push(view);
    if (this.frames.length > FRAMES_MAX) this.frames.shift();
    this.solids = solidsOf(view.map, view.barrels);
    if (this.seat === null) return;
    const soldier = view.soldiers[this.seat]!;
    const ack = view.acks[this.seat]!;
    this.seq = Math.max(this.seq, ack);
    if (view.stage !== "play" || soldier.backAt !== null) {
      this.pending = [];
      this.mine = null;
      return;
    }
    this.pending = this.pending.filter(({ seq }) => seq > ack).slice(-PENDING_MAX);
    let body = soldier.body;
    for (const move of this.pending) body = stepFighter(body, move, this.solids).fighter;
    const last = this.mine;
    this.mine = { before: body, now: body };
    if (!last) return;
    const off = { x: last.now.x - body.x, y: last.now.y - body.y, z: last.now.z - body.z };
    if (Math.hypot(off.x, off.y, off.z) > SNAP) {
      this.error = { x: 0, y: 0, z: 0 };
      return;
    }
    // Giữ nguyên chỗ đang vẽ, dồn chênh lệch vào `error` để nó tan dần.
    this.mine.before = {
      ...body,
      x: last.before.x - off.x,
      y: last.before.y - off.y,
      z: last.before.z - off.z,
    };
    this.error = {
      x: this.error.x + off.x,
      y: this.error.y + off.y,
      z: this.error.z + off.z,
    };
  }

  /** Chạy một lệnh mới ngay ở máy mình. `at` là nhịp mà màn hình đang vẽ đối thủ. */
  step(buttons: Buttons, at: number): { move: ShootoutMove; shot: boolean; from: Fighter } | null {
    if (!this.mine) return null;
    const move = { ...buttons, seq: ++this.seq, at: Math.max(0, Math.round(at * 100) / 100) };
    const { fighter, shot } = stepFighter(this.mine.now, move, this.solids);
    this.pending.push(move);
    const from = this.mine.now;
    this.mine = { before: from, now: fighter };
    return { move, shot, from };
  }

  setPart(part: number, elapsed: number): void {
    this.part = part;
    const keep = Math.exp(-elapsed * 12);
    this.error = { x: this.error.x * keep, y: this.error.y * keep, z: this.error.z * keep };
  }

  /** Thân của một người để vẽ lúc này. */
  body(seat: number, tick: number): Fighter {
    if (seat === this.seat && this.mine) {
      const { before, now } = this.mine;
      const { error, part } = this;
      return {
        ...now,
        x: mix(before.x, now.x, part) + error.x,
        y: mix(before.y, now.y, part) + error.y,
        z: mix(before.z, now.z, part) + error.z,
      };
    }
    const [from, to, part] = this.around(tick);
    const [a, b] = [from.soldiers[seat]!.body, to.soldiers[seat]!.body];
    if (Math.hypot(a.x - b.x, a.z - b.z) > SNAP) return part < 0.5 ? a : b;
    return {
      ...b,
      x: mix(a.x, b.x, part),
      y: mix(a.y, b.y, part),
      z: mix(a.z, b.z, part),
      yaw: mixAngle(a.yaw, b.yaw, part),
      pitch: mix(a.pitch, b.pitch, part),
      roll: mix(a.roll, b.roll, part),
    };
  }

  shells(tick: number): Shell[] {
    const [from, to, part] = this.around(tick);
    return to.shells.map((shell) => {
      const old = from.shells.find(({ id }) => id === shell.id) ?? shell;
      return {
        ...shell,
        x: mix(old.x, shell.x, part),
        y: mix(old.y, shell.y, part),
        z: mix(old.z, shell.z, part),
      };
    });
  }

  /** Khung hình đúng vào lúc đang vẽ, để ai chết hay sống lại cũng khớp với chỗ đứng. */
  viewAt(tick: number): ShootoutView {
    return this.around(tick)[1];
  }

  private around(tick: number): [ShootoutView, ShootoutView, number] {
    const { frames } = this;
    const next = frames.findIndex((frame) => frame.tick >= tick);
    if (next < 0) return [frames.at(-1)!, frames.at(-1)!, 1];
    const to = frames[next]!;
    const from = frames[Math.max(0, next - 1)]!;
    const span = to.tick - from.tick;
    return [from, to, span <= 0 ? 1 : (tick - from.tick) / span];
  }
}
