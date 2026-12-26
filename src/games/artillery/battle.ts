import type { Rng } from "../types";
import { MAPS, WIDTH, type MapId } from "./maps";
import {
  BODY_CENTER,
  BODY_RADIUS,
  STEP_SECONDS,
  glide,
  launch,
  toRadians,
  touchesBody,
  type Point,
  type Shell,
} from "./physics";
import type { Crater, Terrain } from "./terrain";
import {
  BLASTS,
  DRILL_DEPTH,
  DRILL_SPEED,
  FULL_RAGE,
  LIMITED,
  MAX_BOUNCES,
  METEORS,
  TRIPLE_SPREAD,
  type BlastId,
  type LimitedId,
  type WeaponId,
} from "./weapons";

export const MAX_HP = 100;
export const HEAL = 25;

export type Fighter = Point & {
  hp: number;
  /** Góc và lực của phát bắn gần nhất, để giữ nòng súng và gợi ý cho lần sau. */
  angle: number;
  power: number;
  rage: number;
  ammo: Record<LimitedId, number>;
  dealt: number;
  /** Bị loại ở lượt thứ mấy. */
  outAt: number | null;
};
export type Crate = Point & { id: number; kind: "heal" | "ammo" };

export type ShellKind = WeaponId | "meteor";
/** Đường đi đã tính xong: x, y xen kẽ, cách nhau `TRACK_MS`. */
export type Track = { at: number; points: number[] };
export type ShellTrack = Track & { kind: ShellKind };
export type BodyTrack = Track & { seat: number; how: "walk" | "fly" };
export type Hit = { seat: number; damage: number; direct: boolean; hp: number };

export type Happening = { at: number } & (
  | { type: "blast"; x: number; y: number; kind: BlastId; hits: Hit[] }
  | { type: "bounce" | "splash" | "dig" | "flare"; x: number; y: number }
  | { type: "teleport"; seat: number; x: number; y: number }
  | { type: "crate"; id: number; seat: number; gain: "heal" | LimitedId; hp: number }
  | { type: "crush"; id: number }
  | { type: "out"; seat: number; how: "blast" | "water" }
  | { type: "tide"; level: number }
  | { type: "drop"; crate: Crate }
);

export const TRACK_STEPS = 4;
export const TRACK_MS = TRACK_STEPS * STEP_SECONDS * 1000;
const MAX_MS = 16_000;
const OUTSIDE = 500;
const CRATE_REACH = 32;
/** Bắn ra khỏi nòng ngần này rồi đạn mới chạm được vào chính mình. */
const SAFE_MS = 260;

type LiveShell = Shell & {
  kind: ShellKind;
  track: ShellTrack;
  bornAt: number;
  bounces: number;
  dug: number;
};
type LiveBody = { seat: number; vx: number; vy: number; track: BodyTrack };

export type Arena = {
  map: MapId;
  wind: number;
  waterline: number;
  terrain: Terrain;
  craters: Crater[];
  players: Fighter[];
  crates: Crate[];
  turnCount: number;
};

const round = (value: number) => Math.round(value * 10) / 10;

/** Chạy trọn một phát bắn: đạn, đất sập, người văng cùng tính trên một dòng thời gian. */
export class Battle {
  readonly shells: ShellTrack[] = [];
  readonly bodies: BodyTrack[] = [];
  readonly events: Happening[] = [];
  now: number;
  private flying: LiveShell[] = [];
  private moving: LiveBody[] = [];
  private queue: { at: number; shell: Shell }[] = [];
  private steps = 0;

  constructor(
    private readonly arena: Arena,
    private readonly shooter: number,
    startAt: number,
    private readonly rng: Rng,
  ) {
    this.now = startAt;
  }

  fire(weapon: WeaponId, angle: number, power: number): void {
    const { map, players, terrain } = this.arena;
    const from = players[this.shooter]!;
    const angles =
      weapon === "triple" ? [angle - TRIPLE_SPREAD, angle, angle + TRIPLE_SPREAD] : [angle];
    for (const each of angles) {
      const shell = launch(map, from, each, power);
      // Dí nòng vào vách đất thì nổ ngay tại vách.
      const radians = toRadians(each);
      for (let back = 34; back > 0; back -= 4) {
        const x = shell.x - Math.cos(radians) * back;
        const y = shell.y + Math.sin(radians) * back;
        if (!terrain.solid(x, y)) continue;
        [shell.x, shell.y] = [x, y];
        break;
      }
      this.spawn(weapon, shell);
    }
    this.run();
  }

  /** Người đứng ở chỗ vừa mất đất thì rơi, kể cả khi không ai bắn. */
  run(): void {
    const startedAt = this.now;
    while (this.flying.length > 0 || this.moving.length > 0 || this.queue.length > 0) {
      if (this.now - startedAt > MAX_MS) {
        for (const shell of this.flying.splice(0)) this.end(shell);
        this.queue = [];
        for (const body of this.moving.splice(0)) this.rest(body);
        break;
      }
      this.step();
    }
  }

  private spawn(kind: ShellKind, shell: Shell): void {
    const track: ShellTrack = {
      kind,
      at: Math.round(this.now),
      points: [round(shell.x), round(shell.y)],
    };
    this.shells.push(track);
    this.flying.push({ ...shell, kind, track, bornAt: this.now, bounces: 0, dug: 0 });
  }

  private step(): void {
    this.now += STEP_SECONDS * 1000;
    this.steps++;
    while (this.queue[0] && this.queue[0].at <= this.now) {
      this.spawn("meteor", this.queue.shift()!.shell);
    }
    this.flying = this.flying.filter((shell) => {
      const isAlive = this.moveShell(shell);
      if (!isAlive || this.isSample(shell.track)) {
        shell.track.points.push(round(shell.x), round(shell.y));
      }
      return isAlive;
    });
    this.moving = this.moving.filter((body) => {
      const isMoving = this.moveBody(body);
      const { x, y } = this.arena.players[body.seat]!;
      if (!isMoving || this.isSample(body.track)) body.track.points.push(round(x), round(y));
      return isMoving;
    });
  }

  private isSample({ at, points }: Track): boolean {
    return this.now - at >= (points.length / 2) * TRACK_MS - 0.5;
  }

  // --- Đạn -------------------------------------------------------------------------

  /** Trả `false` khi viên đạn đã xong. */
  private moveShell(shell: LiveShell): boolean {
    const { map, wind, terrain, players, waterline } = this.arena;
    const isMeteor = shell.kind === "meteor";
    const [oldX, oldY] = [shell.x, shell.y];
    if (shell.dug > 0) {
      const length = Math.hypot(shell.vx, shell.vy) || 1;
      const move = DRILL_SPEED * STEP_SECONDS;
      shell.x += (shell.vx / length) * move;
      shell.y += (shell.vy / length) * move;
      shell.dug += move;
    } else if (isMeteor) {
      shell.x += shell.vx * STEP_SECONDS;
      shell.y += shell.vy * STEP_SECONDS;
    } else {
      glide(shell, map, wind);
    }

    if (shell.y > waterline) {
      this.events.push({ at: this.now, type: "splash", x: shell.x, y: waterline });
      return false;
    }
    if (shell.x < -OUTSIDE || shell.x > WIDTH + OUTSIDE) return false;
    if (!isMeteor) this.grab(shell);

    const isFresh = this.now - shell.bornAt < SAFE_MS;
    const body = players.findIndex(
      (player, seat) =>
        player.hp > 0 && !(isFresh && seat === this.shooter) && touchesBody(shell, player),
    );
    if (body >= 0) {
      this.end(shell, body);
      return false;
    }

    const isSolid = terrain.solid(shell.x, shell.y);
    if (shell.kind === "drill") {
      if (isSolid && shell.dug === 0) {
        shell.dug = 0.1;
        this.events.push({ at: this.now, type: "dig", x: shell.x, y: shell.y });
      }
      if (shell.dug > DRILL_DEPTH || (shell.dug > 12 && !isSolid)) {
        this.end(shell);
        return false;
      }
      return true;
    }
    if (!isSolid) return true;
    if (shell.kind === "bouncer" && shell.bounces < MAX_BOUNCES) {
      const [nx, ny] = terrain.normalAt(shell.x, shell.y);
      const into = shell.vx * nx + shell.vy * ny;
      [shell.x, shell.y] = [oldX, oldY];
      if (into < 0) {
        shell.vx = (shell.vx - 1.72 * into * nx) * 0.86;
        shell.vy = (shell.vy - 1.72 * into * ny) * 0.86;
      }
      // Kẹt trong khe hẹp thì nổ luôn, khỏi nảy tại chỗ.
      if (terrain.solid(oldX, oldY) || Math.hypot(shell.vx, shell.vy) < 60) {
        this.end(shell);
        return false;
      }
      shell.bounces++;
      this.events.push({ at: this.now, type: "bounce", x: shell.x, y: shell.y });
      return true;
    }
    // Lùi lại điểm còn trống để hố nằm trên mặt đất.
    [shell.x, shell.y] = [(oldX + shell.x) / 2, (oldY + shell.y) / 2];
    this.end(shell);
    return false;
  }

  private end(shell: LiveShell, body: number | null = null): void {
    const { x, y, kind } = shell;
    if (kind === "kite") {
      const [px, py] = shell.track.points.slice(-2) as [number, number];
      this.teleport(px, py);
    } else if (kind === "storm") {
      this.events.push({ at: this.now, type: "flare", x, y });
      for (let index = 0; index < METEORS; index++) {
        const side = this.rng() < 0.5 ? -1 : 1;
        const target = x + (index / (METEORS - 1) - 0.5) * 300 + (this.rng() - 0.5) * 50;
        const [vx, vy] = [side * (120 + this.rng() * 130), 880];
        const height = y + 420;
        this.queue.push({
          at: this.now + 750 + index * 210,
          shell: { x: target - (vx / vy) * height, y: y - height, vx, vy },
        });
      }
    } else {
      this.blast(kind === "meteor" ? "meteor" : kind, x, y, body);
    }
  }

  private teleport(x: number, y: number): void {
    const player = this.arena.players[this.shooter]!;
    if (player.hp <= 0) return;
    const surface = this.arena.terrain.groundBelow(x, y - 24);
    [player.x, player.y] = [Math.max(12, Math.min(WIDTH - 12, x)), y];
    if (surface !== null && surface - y < 30) player.y = surface;
    this.moving = this.moving.filter(({ seat }) => seat !== this.shooter);
    this.events.push({
      at: this.now,
      type: "teleport",
      seat: this.shooter,
      x: round(player.x),
      y: round(player.y),
    });
    this.wake();
  }

  private blast(kind: BlastId, x: number, y: number, direct: number | null): void {
    const { map, players, terrain, craters } = this.arena;
    const { damage, reach, crater, push } = BLASTS[kind];
    const hole: Crater = [Math.round(x), Math.round(y), crater];
    craters.push(hole);
    terrain.carve(hole);

    const hits: Hit[] = [];
    const attacker = players[this.shooter]!;
    players.forEach((player, seat) => {
      if (player.hp <= 0) return;
      const [dx, dy] = [player.x - x, player.y - BODY_CENTER - y];
      const gap = Math.max(0, Math.hypot(dx, dy) - BODY_RADIUS);
      if (gap >= reach) return;
      const isDirect = seat === direct;
      let hurt = isDirect ? damage * 1.2 : damage * (1 - (0.72 * gap) / reach);
      // Lỡ tay bắn trúng mình thì đau vừa thôi.
      if (seat === this.shooter) hurt *= 0.6;
      hurt = Math.min(player.hp, Math.max(1, Math.round(hurt)));
      player.hp -= hurt;
      player.rage = Math.min(FULL_RAGE, player.rage + hurt * 0.9);
      if (seat !== this.shooter) {
        attacker.dealt += hurt;
        attacker.rage = Math.min(FULL_RAGE, attacker.rage + hurt * 0.55);
      }
      hits.push({ seat, damage: hurt, direct: isDirect, hp: player.hp });

      const force = push * MAPS[map].push * (1 - (0.6 * gap) / reach);
      const length = Math.hypot(dx, dy - 16) || 1;
      this.wake(seat, (dx / length) * force, ((dy - 16) / length) * force);
    });
    this.events.push({ at: this.now, type: "blast", x: hole[0], y: hole[1], kind, hits });
    for (const { seat, hp } of hits) if (hp <= 0) this.out(seat, "blast");

    this.arena.crates = this.arena.crates.filter((crate) => {
      if (Math.hypot(crate.x - x, crate.y - 16 - y) > crater + 8) return true;
      this.events.push({ at: this.now, type: "crush", id: crate.id });
      return false;
    });
    this.wake();
  }

  // --- Người -----------------------------------------------------------------------

  /** Không chỉ rõ ghế: đánh thức mọi người vừa mất chỗ đứng. */
  private wake(only: number | null = null, vx = 0, vy = 0): void {
    this.arena.players.forEach((player, seat) => {
      if (player.hp <= 0 || (only !== null && only !== seat)) return;
      const live = this.moving.find((body) => body.seat === seat);
      if (live) {
        live.vx += vx;
        live.vy += vy;
        return;
      }
      if (only === null && this.stands(player)) return;
      const track: BodyTrack = {
        seat,
        how: "fly",
        at: Math.round(this.now),
        points: [round(player.x), round(player.y)],
      };
      this.bodies.push(track);
      this.moving.push({ seat, vx, vy, track });
    });
  }

  private stands({ x, y }: Point): boolean {
    return this.arena.terrain.solid(x, y + 1);
  }

  /** Trả `false` khi đã nằm yên hoặc bị loại. */
  private moveBody(body: LiveBody): boolean {
    const { map, terrain, players, waterline } = this.arena;
    const player = players[body.seat]!;
    if (player.hp <= 0) return false;
    body.vy += MAPS[map].gravity * STEP_SECONDS;
    let x = player.x + body.vx * STEP_SECONDS;
    let y = player.y + body.vy * STEP_SECONDS;
    if (body.vx !== 0 && terrain.solid(x + Math.sign(body.vx) * 12, y - 18)) {
      body.vx *= -0.35;
      x = player.x;
    }
    if (body.vy < 0 && terrain.solid(x, y - 38)) {
      body.vy = 0;
      y = player.y;
    }
    const surface = terrain.groundBelow(x, Math.min(player.y, y) - 14);
    if (surface !== null && y >= surface && !terrain.solid(x, surface - 16)) {
      y = surface;
      if (body.vy > 210) {
        body.vy *= -0.28;
        body.vx *= 0.6;
      } else if (body.vy >= 0) {
        body.vy = 0;
        body.vx -= Math.sign(body.vx) * Math.min(Math.abs(body.vx), 800 * STEP_SECONDS);
      }
    } else if (terrain.solid(x, y)) {
      // Lún vào vách dựng đứng: trượt dọc theo vách thay vì xuyên qua.
      x = player.x;
      body.vx = 0;
      if (terrain.solid(x, y)) {
        y = player.y;
        body.vy = 0;
      }
    }
    [player.x, player.y] = [x, y];
    if (y > waterline + 12) {
      this.events.push({ at: this.now, type: "splash", x, y: waterline });
      player.hp = 0;
      this.out(body.seat, "water");
      return false;
    }
    if (body.vy === 0 && Math.abs(body.vx) < 8) {
      this.rest(body);
      return false;
    }
    return true;
  }

  private rest({ seat }: LiveBody): void {
    const player = this.arena.players[seat]!;
    [player.x, player.y] = [Math.round(player.x), Math.round(player.y)];
    this.collect(seat, [player]);
  }

  out(seat: number, how: "blast" | "water"): void {
    const player = this.arena.players[seat]!;
    player.outAt = this.arena.turnCount;
    this.events.push({ at: this.now, type: "out", seat, how });
  }

  // --- Hộp đồ ------------------------------------------------------------------------

  /** Đi hoặc rơi ngang qua hộp nào thì nhặt hộp đó. */
  collect(seat: number, places: readonly Point[]): void {
    if (this.arena.players[seat]!.hp <= 0) return;
    this.arena.crates = this.arena.crates.filter((crate) => {
      const isNear = places.some(
        ({ x, y }) => Math.abs(x - crate.x) < CRATE_REACH && Math.abs(y - crate.y) < 44,
      );
      if (isNear) this.open(crate, seat);
      return !isNear;
    });
  }

  /** Bắn xuyên qua hộp cũng lấy được đồ. */
  private grab(shell: Point): void {
    this.arena.crates = this.arena.crates.filter((crate) => {
      const isHit = (crate.x - shell.x) ** 2 + (crate.y - 16 - shell.y) ** 2 < 28 ** 2;
      if (isHit) this.open(crate, this.shooter);
      return !isHit;
    });
  }

  private open(crate: Crate, seat: number): void {
    const player = this.arena.players[seat]!;
    if (player.hp <= 0) return;
    let gain: "heal" | LimitedId = "heal";
    if (crate.kind === "heal") {
      player.hp = Math.min(MAX_HP, player.hp + HEAL);
    } else {
      gain = LIMITED[Math.floor(this.rng() * LIMITED.length)]!;
      player.ammo[gain]++;
    }
    this.events.push({ at: this.now, type: "crate", id: crate.id, seat, gain, hp: player.hp });
  }
}
