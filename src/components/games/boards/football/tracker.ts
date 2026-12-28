import { stepBall } from "@/games/football/ball";
import { stepBody, type Body } from "@/games/football/body";
import type { FootballView } from "@/games/football/game";
import { DRIBBLE_REACH, guided } from "@/games/football/logic";
import { isKeeper, type Buttons, type FootballMove, type Runner } from "@/games/football/match";
import { STEP, SURFACES, TICK_MS, wrapAngle } from "@/games/football/pitch";
import type { Shown } from "./scene/player";

const PENDING_MAX = 40;
/** Lệch quá ngần này mét thì nhảy thẳng về chỗ đúng: vừa xếp lại đội hình. */
const SNAP = 5;
const LEAD_MAX = 0.25;
const BALL_LEAD_MAX = 3;

type Offset = { x: number; y: number; z: number; heading: number };
const NONE: Offset = { x: 0, y: 0, z: 0, heading: 0 };
export type Spot = { x: number; y: number; z: number };

/**
 * Nơi vẽ từng cầu thủ và quả bóng. Người của mình chạy ngay khi bấm; người khác và bóng được vẽ ở
 * chỗ đang tới. Mỗi khung hình mới về, phần lệch được giữ lại rồi tan dần nên không ai bị giật.
 */
export class Tracker {
  private view: FootballView | null = null;
  private receivedAt = 0;
  private seq = 0;
  private pending: FootballMove[] = [];
  private mine: { index: number; before: Body; now: Runner } | null = null;
  private budgetPart = 0;
  private readonly errors: Offset[] = Array.from({ length: 11 }, () => ({ ...NONE }));

  constructor(private readonly seat: number | null) {}

  get lag(): number {
    return this.pending.length;
  }

  /** Cầu thủ mình đang điều khiển, đã tính cả những lệnh server chưa kịp chạy. */
  get me(): { index: number; runner: Runner } | null {
    return this.mine && { index: this.mine.index, runner: this.mine.now };
  }

  receive(view: FootballView, now: number): void {
    const before = this.view ? this.all(now) : null;
    this.view = view;
    this.receivedAt = now;
    if (this.seat !== null) {
      const { runner: index, ack } = view.seats[this.seat]!;
      this.seq = Math.max(this.seq, ack);
      this.pending = this.pending.filter(({ seq }) => seq > ack).slice(-PENDING_MAX);
      let body = view.runners[index]!;
      if (view.stage === "play")
        for (const move of this.pending) body = this.run(body, index, move);
      else this.pending = [];
      const last = this.mine?.index === index ? this.mine : null;
      this.mine = { index, before: last?.before ?? body, now: body };
      if (last) {
        const [dx, dz] = [last.now.x - body.x, last.now.z - body.z];
        this.mine.before = {
          ...last.before,
          x: last.before.x - dx,
          z: last.before.z - dz,
          heading: last.before.heading - wrapAngle(last.now.heading - body.heading),
        };
      }
    }
    if (!before) return;
    const after = this.targets(now);
    after.forEach((spot, i) => {
      const old = before[i]!;
      const [x, y, z] = [old.x - spot.x, old.y - spot.y, old.z - spot.z];
      const isJump = Math.hypot(x, z) > SNAP;
      this.errors[i] = isJump
        ? { ...NONE }
        : { x, y, z, heading: wrapAngle(old.heading - spot.heading) };
    });
  }

  /** Ghi một lệnh mới và chạy luôn ở máy mình. */
  step(buttons: Buttons): FootballMove {
    const move = { ...buttons, seq: ++this.seq };
    if (this.mine) {
      const { index, now } = this.mine;
      this.pending.push(move);
      this.mine = { index, before: now, now: this.run(now, index, move) };
    }
    return move;
  }

  /** `part` là phần đã qua của nhịp hiện tại ở máy mình. */
  setPart(part: number): void {
    this.budgetPart = part;
  }

  decay(elapsed: number): void {
    const keep = Math.exp(-elapsed * 9);
    const ballKeep = Math.exp(-elapsed * 14);
    this.errors.forEach((error, i) => {
      const factor = i === 10 ? ballKeep : keep;
      error.x *= factor;
      error.y *= factor;
      error.z *= factor;
      error.heading *= factor;
    });
  }

  runner(index: number, now: number): Shown {
    const spot = this.target(index, now);
    const { x, z, heading } = this.errors[index]!;
    return { ...spot, x: spot.x + x, z: spot.z + z, heading: spot.heading + heading };
  }

  ball(now: number): Spot {
    const spot = this.ballTarget(now);
    const { x, y, z } = this.errors[10]!;
    return { x: spot.x + x, y: Math.max(0, spot.y + y), z: spot.z + z };
  }

  private all(now: number) {
    return this.targets(now).map((spot, i) => {
      const error = this.errors[i]!;
      return {
        x: spot.x + error.x,
        y: spot.y + error.y,
        z: spot.z + error.z,
        heading: spot.heading + error.heading,
      };
    });
  }

  private targets(now: number): Offset[] {
    return [
      ...this.view!.runners.map((_, index) => ({ ...this.target(index, now), y: 0 })),
      { ...this.ballTarget(now), heading: 0 },
    ];
  }

  private run(body: Runner, index: number, move: FootballMove): Runner {
    const { ball, pitch } = this.view!;
    return stepBody(body, guided(body, index, ball, move), ball.owner === index, SURFACES[pitch]);
  }

  private lead(now: number): number {
    return Math.min(LEAD_MAX, (now - this.receivedAt) / 1000 + this.pending.length * STEP);
  }

  private target(index: number, now: number): Shown {
    if (this.mine?.index === index && this.view!.stage === "play") {
      const { before, now: after } = this.mine;
      const part = this.budgetPart;
      return {
        x: before.x + (after.x - before.x) * part,
        z: before.z + (after.z - before.z) * part,
        heading: before.heading + wrapAngle(after.heading - before.heading) * part,
        vx: after.vx,
        vz: after.vz,
      };
    }
    const { x, z, heading, vx, vz } = this.view!.runners[index]!;
    const lead = this.lead(now);
    return { x: x + vx * lead, z: z + vz * lead, heading, vx, vz };
  }

  private ballTarget(now: number): Spot {
    const { ball, pitch } = this.view!;
    if (ball.owner !== null) {
      const owner = this.target(ball.owner, now);
      const inHands = isKeeper(ball.owner);
      const speed = Math.hypot(owner.vx, owner.vz);
      // Mỗi bước chân đẩy bóng tới trước một chút.
      const tap = inHands ? 0 : Math.abs(Math.sin(now * 0.011)) * Math.min(0.35, speed * 0.045);
      const reach = (inHands ? 0.42 : DRIBBLE_REACH) + tap;
      return {
        x: owner.x + Math.cos(owner.heading) * reach,
        y: inHands ? 1.15 : 0,
        z: owner.z + Math.sin(owner.heading) * reach,
      };
    }
    const ticks = Math.min(BALL_LEAD_MAX, (this.lead(now) * 1000) / TICK_MS);
    let [from, to] = [ball, ball];
    for (let i = 0; i < Math.ceil(ticks); i++) {
      from = to;
      to = { ...to, ...stepBall(to, SURFACES[pitch]).ball };
    }
    const part = ticks - Math.floor(ticks) || (ticks > 0 ? 1 : 0);
    return {
      x: from.x + (to.x - from.x) * part,
      y: from.y + (to.y - from.y) * part,
      z: from.z + (to.z - from.z) * part,
    };
  }
}
