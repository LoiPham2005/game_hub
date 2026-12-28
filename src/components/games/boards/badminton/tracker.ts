import { stepBody } from "@/games/badminton/athlete";
import { TICK_MS } from "@/games/badminton/court";
import type { BadmintonView } from "@/games/badminton/game";
import {
  chaserOf,
  guided,
  meet,
  teamOf,
  type BadmintonMove,
  type Buttons,
  type Meeting,
  type Player,
} from "@/games/badminton/rally";
import { pathOf, stepShuttle, type Flight } from "@/games/badminton/shuttle";
import type { Shown } from "./scene/player";

const PENDING_MAX = 40;
/** Lệch quá ngần này mét thì nhảy thẳng về chỗ đúng: vừa xếp lại chỗ giao cầu. */
const SNAP = 3;
const LEAD_MAX = 0.2;

type Offset = { x: number; y: number; z: number };
const NONE: Offset = { x: 0, y: 0, z: 0 };

/**
 * Nơi vẽ từng người và quả cầu. Người của mình chạy ngay khi bấm; người khác và quả cầu được vẽ ở
 * chỗ đang tới. Khung hình mới về thì phần lệch được giữ lại rồi tan dần nên không ai bị giật.
 */
export class Tracker {
  private view: BadmintonView | null = null;
  private receivedAt = 0;
  private seq = 0;
  private pending: BadmintonMove[] = [];
  private mine: { before: Player; now: Player } | null = null;
  private part = 0;
  private errors: Offset[] = [];
  private shuttleError: Offset = NONE;
  private aim: Meeting | null = null;

  constructor(private readonly seat: number | null) {}

  /** Chỗ mình nên đứng đón cầu; `time` là số giây nữa cầu tới. */
  meeting(now: number): Meeting | null {
    return this.aim && { ...this.aim, time: this.aim.time - this.lead(now) };
  }

  receive(view: BadmintonView, now: number): void {
    const old = this.view && {
      players: this.view.players.map((_, index) => this.player(index, now)),
      shuttle: this.shuttle(now),
      stage: this.view.stage,
    };
    this.view = view;
    this.receivedAt = now;
    if (this.seat !== null) {
      const { ack } = view.seats[this.seat]!;
      this.seq = Math.max(this.seq, ack);
      this.pending =
        view.stage === "rally"
          ? this.pending.filter(({ seq }) => seq > ack).slice(-PENDING_MAX)
          : [];
      let body = view.players[this.seat]!;
      for (const move of this.pending) body = this.run(body, move);
      const last = this.mine;
      this.mine = {
        now: body,
        // Giữ nguyên quãng đang trượt giữa hai nhịp.
        before: last
          ? {
              ...last.before,
              x: last.before.x + body.x - last.now.x,
              z: last.before.z + body.z - last.now.z,
            }
          : body,
      };
      const path =
        view.stage === "rally" && view.turn === teamOf(this.seat) && pathOf(view.shuttle);
      this.aim =
        path && chaserOf(view, path) === this.seat ? meet(body, path, teamOf(this.seat)) : null;
    }
    this.errors = view.players.map((_, index) => {
      const spot = this.place(index, now);
      const before = old?.players[index];
      const [x, z] = before ? [before.x - spot.x, before.z - spot.z] : [0, 0];
      return Math.hypot(x, z) > SNAP ? NONE : { x, y: 0, z };
    });
    const spot = this.flight(now);
    this.shuttleError =
      old && !(view.stage === "serve" && old.stage !== "serve")
        ? { x: old.shuttle.x - spot.x, y: old.shuttle.y - spot.y, z: old.shuttle.z - spot.z }
        : NONE;
  }

  /** Ghi một lệnh mới và chạy luôn ở máy mình. */
  step(buttons: Buttons): BadmintonMove {
    const move = { ...buttons, seq: ++this.seq };
    if (this.mine && this.view?.stage === "rally") {
      this.pending.push(move);
      this.mine = { before: this.mine.now, now: this.run(this.mine.now, move) };
    }
    return move;
  }

  /** `part` là phần đã qua của nhịp hiện tại ở máy mình. */
  advance(part: number, elapsed: number): void {
    this.part = part;
    const fade = ({ x, y, z }: Offset, rate: number): Offset => {
      const keep = Math.exp(-elapsed * rate);
      return { x: x * keep, y: y * keep, z: z * keep };
    };
    this.errors = this.errors.map((error) => fade(error, 10));
    this.shuttleError = fade(this.shuttleError, 20);
  }

  player(index: number, now: number): Shown {
    const spot = this.place(index, now);
    const { x, z } = this.errors[index] ?? NONE;
    return { ...spot, x: spot.x + x, z: spot.z + z };
  }

  shuttle(now: number): Flight {
    const spot = this.flight(now);
    const { x, y, z } = this.shuttleError;
    return { ...spot, x: spot.x + x, y: Math.max(0, spot.y + y), z: spot.z + z };
  }

  private run(body: Player, move: BadmintonMove): Player {
    const view = this.view!;
    const seat = this.seat!;
    const players = view.players.with(seat, body);
    return stepBody(body, guided({ ...view, players }, seat, move), teamOf(seat));
  }

  private lead(now: number): number {
    return Math.min(LEAD_MAX, (now - this.receivedAt) / 1000);
  }

  private place(index: number, now: number): Shown {
    if (index === this.seat && this.mine && this.view!.stage === "rally") {
      const { before, now: after } = this.mine;
      return {
        x: before.x + (after.x - before.x) * this.part,
        z: before.z + (after.z - before.z) * this.part,
        vx: after.vx,
        vz: after.vz,
      };
    }
    const { x, z, vx, vz } = this.view!.players[index]!;
    const lead = Math.min(0.1, this.lead(now));
    return { x: x + vx * lead, z: z + vz * lead, vx, vz };
  }

  private flight(now: number): Flight {
    const { shuttle, stage } = this.view!;
    if (stage === "serve" || stage === "intro" || shuttle.y <= 0) return shuttle;
    const ticks = Math.min(3, (this.lead(now) * 1000) / TICK_MS);
    let from = shuttle;
    let to = shuttle;
    for (let i = 0; i < Math.ceil(ticks); i++) {
      from = to;
      to = stepShuttle(to).flight;
    }
    const part = ticks === 0 ? 0 : ticks - Math.ceil(ticks) + 1;
    const mix = (key: "x" | "y" | "z") => from[key] + (to[key] - from[key]) * part;
    return { ...to, x: mix("x"), y: mix("y"), z: mix("z") };
  }
}
