import type { Shell } from "@/games/tanks/battle";
import { BASES, type Spot } from "@/games/tanks/field";
import { flyShell, launch } from "@/games/tanks/shells";
import { othersOf } from "@/games/tanks/sight";
import {
  SPECS,
  TICKS_PER_SECOND,
  stepTank,
  type Buttons,
  type DriveMove,
  type Tank,
} from "@/games/tanks/tank";
import type { TanksView } from "@/games/tanks/wire";
import { wrapAngle } from "@/games/shootout/world";

const PENDING_MAX = 40;
const FRAMES_MAX = 16;
/** Xe khác được vẽ trễ chừng này nhịp, để lúc nào cũng có hai khung hình mà nội suy ở giữa. */
export const DELAY = 2;
/** Lệch quá ngần này mét thì nhảy thẳng tới: vừa ra sân ở chỗ khác. */
const SNAP = 3;
const GHOST_TICKS = 2 * TICKS_PER_SECOND;

type SeenShell = TanksView["shells"][number];
/** Đạn mình bắn, chạy trước ở máy này; `id` là viên tương ứng của server khi nó về tới. */
type Ghost = Pick<Shell, "kind" | "x" | "z" | "vx" | "vz" | "bounces"> & {
  id: number | null;
  last: Spot;
  age: number;
};

const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const mixAngle = (from: number, to: number, part: number) => from + wrapAngle(to - from) * part;
const between = (a: Tank, b: Tank, part: number): Tank =>
  Math.hypot(a.x - b.x, a.z - b.z) > SNAP
    ? part < 0.5
      ? a
      : b
    : {
        ...b,
        x: mix(a.x, b.x, part),
        z: mix(a.z, b.z, part),
        hull: mixAngle(a.hull, b.hull, part),
        aim: mixAngle(a.aim, b.aim, part),
      };

/**
 * Nơi vẽ từng xe và từng viên đạn. Mình thì chạy ngay khi bấm; xe khác lấy từ những khung hình đã về.
 * Khung mới nói khác thì phần lệch tan dần chứ không giật.
 */
export class Tracker {
  private readonly frames: TanksView[] = [];
  private seq = 0;
  private pending: DriveMove[] = [];
  private mine: { before: Tank; now: Tank } | null = null;
  private part = 0;
  private error: Spot = { x: 0, z: 0 };
  private ghosts: Ghost[] = [];
  private seenShell = 0;

  constructor(private readonly seat: number | null) {}

  /** Xe mình theo máy này, đã tính cả những lệnh server chưa kịp chạy. */
  get me(): Tank | null {
    return this.mine?.now ?? null;
  }

  clear(): void {
    this.frames.length = 0;
    this.mine = null;
    this.pending = [];
    this.ghosts = [];
    this.seenShell = 0;
  }

  private walk(view: TanksView, tank: Tank, buttons: Buttons) {
    return stepTank(tank, buttons, {
      ground: view,
      bases: view.bases.map(({ side }) => BASES[side]),
      others: othersOf(view, this.seat!),
    });
  }

  receive(view: TanksView): void {
    this.frames.push(view);
    if (this.frames.length > FRAMES_MAX) this.frames.shift();
    if (this.seat === null) return;
    this.pairGhosts(view);
    const player = view.players[this.seat]!;
    const ack = view.acks[this.seat]!;
    this.seq = Math.max(this.seq, ack);
    if (view.stage !== "play" || player.backAt !== null) {
      this.pending = [];
      this.mine = null;
      return;
    }
    this.pending = this.pending.filter(({ seq }) => seq > ack).slice(-PENDING_MAX);
    let { tank } = player;
    for (const move of this.pending) tank = this.walk(view, tank, move).tank;
    const last = this.mine;
    this.mine = { before: tank, now: tank };
    if (!last) return;
    const off = { x: last.now.x - tank.x, z: last.now.z - tank.z };
    if (Math.hypot(off.x, off.z) > SNAP) {
      this.error = { x: 0, z: 0 };
      return;
    }
    // Giữ nguyên chỗ đang vẽ, dồn chênh lệch vào `error` để nó tan dần.
    this.mine.before = {
      ...tank,
      x: last.before.x - off.x,
      z: last.before.z - off.z,
      hull: last.before.hull,
    };
    this.error = { x: this.error.x + off.x, z: this.error.z + off.z };
  }

  /** Viên đạn thật của server về tới thì ghép với viên đã vẽ trước; server cho nổ thì bỏ cả đôi. */
  private pairGhosts({ shells }: TanksView): void {
    const mine = shells.filter(({ by }) => by === this.seat);
    for (const { id, kind } of mine) {
      if (id <= this.seenShell) continue;
      this.seenShell = id;
      const ghost = this.ghosts.find((each) => each.id === null && each.kind === kind);
      if (ghost) ghost.id = id;
    }
    this.ghosts = this.ghosts.filter(
      ({ id }) => id === null || mine.some((shell) => shell.id === id),
    );
  }

  /** Chạy một lệnh mới ngay ở máy mình. */
  step(buttons: Buttons): { move: DriveMove; shot: boolean; skill: boolean; tank: Tank } | null {
    const view = this.frames.at(-1);
    if (!this.mine || !view) return null;
    const move = { ...buttons, seq: ++this.seq };
    const from = this.mine.now;
    const { tank, shot, skill } = this.walk(view, from, move);
    this.pending.push(move);
    this.mine = { before: from, now: tank };
    const kinds = [
      ...(skill && tank.kind === "heavy" ? (["heavy"] as const) : []),
      ...(shot ? (["shell"] as const) : []),
    ];
    for (const kind of kinds)
      for (const shell of launch(tank, kind))
        this.ghosts.push({ ...shell, id: null, last: { x: shell.x, z: shell.z }, age: 0 });
    return { move, shot, skill, tank };
  }

  /** Đẩy đạn của mình đi một nhịp; chạm gì thì dừng vẽ, còn trúng hay không là việc của server. */
  stepGhosts(tick: number): void {
    const view = this.frames.at(-1);
    if (!view) return;
    const rivals = [
      ...view.players.flatMap(({ backAt }, seat) =>
        seat === this.seat || backAt !== null || view.mode === "defend"
          ? []
          : view.mode === "team" && (seat - this.seat!) % 2 === 0
            ? []
            : [this.player(seat, tick)],
      ),
      ...view.foes.map(({ id }) => this.foe(id, tick)!),
    ];
    this.ghosts = this.ghosts.flatMap((ghost) => {
      const { shell, path, hit } = flyShell(view, ghost);
      const isStruck = path.some((at) =>
        rivals.some(({ x, z, kind }) => Math.hypot(x - at.x, z - at.z) < SPECS[kind].radius),
      );
      const isLost = hit !== null || isStruck || ghost.age > GHOST_TICKS;
      return isLost ? [] : [{ ...shell, last: { x: ghost.x, z: ghost.z }, age: ghost.age + 1 }];
    });
  }

  setPart(part: number, elapsed: number): void {
    this.part = part;
    const keep = Math.exp(-elapsed * 12);
    this.error = { x: this.error.x * keep, z: this.error.z * keep };
  }

  player(seat: number, tick: number): Tank {
    if (seat === this.seat && this.mine) {
      const { before, now } = this.mine;
      const { error, part } = this;
      return {
        ...now,
        x: mix(before.x, now.x, part) + error.x,
        z: mix(before.z, now.z, part) + error.z,
        hull: mixAngle(before.hull, now.hull, part),
      };
    }
    const [from, to, part] = this.around(tick);
    return between(from.players[seat]!.tank, to.players[seat]!.tank, part);
  }

  foe(id: number, tick: number): Tank | null {
    const [from, to, part] = this.around(tick);
    const now =
      to.foes.find((foe) => foe.id === id) ?? this.frames.at(-1)!.foes.find((foe) => foe.id === id);
    if (!now) return null;
    const old = from.foes.find((foe) => foe.id === id) ?? now;
    return between(old.tank, now.tank, part);
  }

  shells(
    tick: number,
  ): (Pick<SeenShell, "kind" | "x" | "z" | "vx" | "vz" | "by"> & { gone: number })[] {
    const [from, to, part] = this.around(tick);
    const paired = new Set(this.ghosts.map(({ id }) => id));
    // Viên của mình đã vẽ trước rồi thì khung hình tới sau không vẽ lại nữa.
    const isDrawn = ({ id, by }: SeenShell) =>
      by === this.seat && (paired.has(id) || this.mine !== null);
    return [
      ...to.shells
        .filter((shell) => !isDrawn(shell))
        .map((shell) => {
          const old = from.shells.find(({ id }) => id === shell.id) ?? shell;
          return {
            ...shell,
            x: mix(old.x, shell.x, part),
            z: mix(old.z, shell.z, part),
            gone: 9,
          };
        }),
      ...this.ghosts.map(({ last, ...ghost }) => ({
        ...ghost,
        by: this.seat!,
        x: mix(last.x, ghost.x, this.part),
        z: mix(last.z, ghost.z, this.part),
        gone: ghost.age + this.part,
      })),
    ];
  }

  /** Khung hình đúng vào lúc đang vẽ, để xe nổ hay ra sân cũng khớp với chỗ đứng. */
  viewAt(tick: number): TanksView {
    return this.around(tick)[1];
  }

  private around(tick: number): [TanksView, TanksView, number] {
    const { frames } = this;
    const next = frames.findIndex((frame) => frame.tick >= tick);
    if (next < 0) return [frames.at(-1)!, frames.at(-1)!, 1];
    const to = frames[next]!;
    const from = frames[Math.max(0, next - 1)]!;
    const span = to.tick - from.tick;
    return [from, to, span <= 0 ? 1 : (tick - from.tick) / span];
  }
}
