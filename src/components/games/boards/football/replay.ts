import type { FootballView } from "@/games/football/game";
import type { Runner } from "@/games/football/match";
import { TICK_MS, wrapAngle } from "@/games/football/pitch";
import type { Shown } from "./scene/player";
import type { Spot } from "./tracker";

type Take = { tick: number; runners: Runner[]; ball: Spot & { isFire: boolean; isHeld: boolean } };

const KEPT = 90;
/** Chiếu lại từ mấy nhịp trước lúc bóng vào lưới. */
const BEFORE = 46;
export const REPLAY_AFTER = 14;

/** Ghi lại mấy giây gần nhất để chiếu chậm bàn thắng. */
export class Recorder {
  private readonly takes: Take[] = [];

  record({ tick, runners, ball }: FootballView): void {
    if (this.takes.at(-1)?.tick === tick) return;
    const { x, y, z, isFire, owner } = ball;
    this.takes.push({ tick, runners, ball: { x, y, z, isFire, isHeld: owner !== null } });
    if (this.takes.length > KEPT) this.takes.shift();
  }

  clear(): void {
    this.takes.length = 0;
  }

  /** Có đủ hình trước bàn thắng ở nhịp `goalAt` để chiếu lại. */
  has(goalAt: number): boolean {
    const first = this.takes[0];
    return first !== undefined && first.tick <= goalAt - 12;
  }

  /** Cảnh ở `part` (0 tới 1) của đoạn chiếu lại; gần lúc bóng vào lưới thì quay chậm hẳn. */
  at(goalAt: number, part: number): { runners: (Shown & Runner)[]; ball: Take["ball"] } | null {
    const slow = part < 0.55 ? part / 0.55 : 1;
    const late = part < 0.55 ? 0 : (part - 0.55) / 0.45;
    const from = Math.max(this.takes[0]?.tick ?? 0, goalAt - BEFORE);
    const climax = goalAt - 9;
    const tick = from + (climax - from) * slow + (REPLAY_AFTER + 9) * late;
    const next = this.takes.findIndex((take) => take.tick > tick);
    const b = this.takes[next] ?? this.takes.at(-1);
    const a = this.takes[next - 1] ?? b;
    if (!a || !b) return null;
    const share = a === b ? 0 : (tick - a.tick) / (b.tick - a.tick);
    const mix = (one: number, two: number) => one + (two - one) * share;
    return {
      runners: a.runners.map((runner, index) => {
        const after = b.runners[index]!;
        return {
          ...runner,
          x: mix(runner.x, after.x),
          z: mix(runner.z, after.z),
          heading: runner.heading + wrapAngle(after.heading - runner.heading) * share,
        };
      }),
      ball: {
        ...b.ball,
        x: mix(a.ball.x, b.ball.x),
        y: mix(a.ball.y, b.ball.y),
        z: mix(a.ball.z, b.ball.z),
      },
    };
  }
}

export const REPLAY_SPEED = ((BEFORE + REPLAY_AFTER) * TICK_MS) / 4_200;
