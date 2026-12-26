import { NEUTRAL, advance, type Control, type Fighter } from "@/games/brawl/fighter";
import type { BrawlMove, BrawlView } from "@/games/brawl/logic";

type Command = Extract<BrawlMove, { type: "control" }>;
const PENDING_MAX = 24;

/** Võ sĩ của mình: cử động ngay khi bấm, rồi tính lại từ bản của server mỗi khi khung mới về. */
export class Predictor {
  private pending: Command[] = [];
  private seq = 0;
  private now: Fighter | null = null;
  private before: Fighter | null = null;

  /** Có lệnh đang bay lên server, tức là đang tự đoán trước. */
  get isDriven(): boolean {
    return this.pending.length > 0;
  }

  get current(): Fighter | null {
    return this.now;
  }

  reset(): void {
    this.pending = [];
    this.seq = 0;
    this.now = this.before = null;
  }

  receive(view: BrawlView, seat: number): void {
    const ack = view.acks[seat]!;
    this.seq = Math.max(this.seq, ack);
    this.pending = this.pending.filter(({ seq }) => seq > ack);
    this.now = this.before = view.fighters[seat]!;
    for (const command of this.pending) this.step(command, view, seat);
  }

  drive(control: Control, view: BrawlView, seat: number): Command {
    const command: Command = { type: "control", seq: ++this.seq, ...control };
    this.pending = [...this.pending, command].slice(-PENDING_MAX);
    this.step(command, view, seat);
    return command;
  }

  letGo(): void {
    this.pending = [];
  }

  /** Giữa hai nhịp, `alpha` từ 0 tới 1. */
  shape(alpha: number): Fighter {
    return between(this.before!, this.now!, alpha);
  }

  private step(command: Command, view: BrawlView, seat: number): void {
    this.before = this.now;
    const foe = view.fighters[1 - seat]!;
    this.now = advance(this.now!, view.phase === "fight" ? command : NEUTRAL, foe.x);
  }
}

/** Võ sĩ ở giữa hai nhịp liền nhau: vị trí nội suy, động tác theo nhịp sau. */
export function between(a: Fighter, b: Fighter, alpha: number): Fighter {
  return {
    ...b,
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    at: Math.max(0, b.at - 1 + alpha),
  };
}
