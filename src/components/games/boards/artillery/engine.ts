import type { Crate, Happening } from "@/games/artillery/battle";
import {
  MIN_POWER,
  othersOf,
  type ArtilleryMove,
  type ArtilleryView,
  type Show,
} from "@/games/artillery/logic";
import { MAPS, WIDTH, type Layer, type MapId } from "@/games/artillery/maps";
import { MAX_WALK, glide, launch, muzzle, walk, type Point } from "@/games/artillery/physics";
import { Terrain } from "@/games/artillery/terrain";
import {
  BLASTS,
  FULL_RAGE,
  TRIPLE_SPREAD,
  type LimitedId,
  type WeaponId,
} from "@/games/artillery/weapons";
import { playSound } from "../../sound";
import { Camera } from "./camera";
import { Effects, write } from "./effects";
import { endOf, spotAt } from "./playback";
import { Backdrop } from "./scene/backdrop";
import { drawFighter } from "./scene/fighter";
import { Ground } from "./scene/ground";
import { clamp, disc, line, oval, shape, type Ctx } from "./scene/paint";
import { drawCrate, drawShell } from "./scene/shells";
import { THEMES } from "./scene/themes";
import { drawWater } from "./scene/water";

const WALK_SPEED = 190;
/** Giữ phím cách từ lực nhỏ nhất tới lớn nhất mất chừng này giây. */
const CHARGE_SECONDS = 1.7;
const DROP_MS = 2_100;
const RESEND_MS = 1_800;
const CRATE_REACH = 32;

export type Headline =
  | { kind: "direct" | "far" | "multi" | "self" | "storm" | "tide" }
  | { kind: "out" | "drown" | "turn"; seat: number };

/** Phần chữ của bàn chơi: chỉ đổi khi có chuyện, không đổi theo từng khung hình. */
export type Hud = {
  hp: number[];
  isSettled: boolean;
  /** Tới lượt mình và đang được ngắm. */
  canAct: boolean;
  isPulling: boolean;
  headline: (Headline & { key: number }) | null;
};

/** Phần tử DOM đổi theo từng khung hình: ghi thẳng, không qua React. */
export type Dials = {
  angle: HTMLElement | null;
  power: HTMLElement | null;
  powerBar: HTMLElement | null;
  steps: HTMLElement | null;
  anchors: (HTMLElement | null)[];
};

type Actor = Point & {
  hp: number;
  shownHp: number;
  angle: number;
  power: number;
  rage: number;
  tilt: number;
  recoil: number;
  hurt: number;
  rolled: number;
  isFlying: boolean;
};
type ShownCrate = Crate & { shownY: number; droppedAt: number | null };
type Playing = { show: Show; startedAt: number; next: number; before: Point[] };

type Options = {
  canvas: HTMLCanvasElement;
  map: MapId;
  layers: readonly Layer[];
  you: number | null;
  colors: readonly string[];
  dials: Dials;
  onMove: (move: ArtilleryMove) => void;
  onHud: (hud: Hud) => void;
};

export class ArtilleryEngine {
  readonly camera = new Camera();
  private readonly ctx: Ctx;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly effects = new Effects(this.calm);
  private readonly backdrop: Backdrop;
  private readonly theme;
  private readonly observer: ResizeObserver;
  private readonly drift: { x: number; y: number; phase: number; color: string }[];
  private readonly faces: (HTMLCanvasElement | null)[] = [];
  private names: readonly string[] = [];
  private weaponNames: Readonly<Partial<Record<LimitedId, string>>> = {};
  private ground: Ground | null = null;
  private terrain: Terrain;
  private view: ArtilleryView | null = null;
  private actors: Actor[] = [];
  private crates: ShownCrate[] = [];
  private waterline: number;
  private playing: Playing | null = null;
  private isActive = false;
  private deadline = Infinity;
  private sentAt = -Infinity;
  private headline: Hud["headline"] = null;
  private headlineCount = 0;
  private lastTrail: number[] = [];
  private frameId = 0;
  private lastFrame = 0;
  private seconds = 0;
  private pixelRatio = 1;
  private isManual = false;
  private hasFired = false;

  // Lượt của mình: đi và ngắm ngay trên máy, bắn mới gửi lên server.
  private weapon: WeaponId = "shell";
  private from: Point = { x: 0, y: 0 };
  private wantX = 0;
  private path: number[] = [];
  private pull: { x: number; y: number; dx: number; dy: number } | null = null;
  private isCharging = false;
  readonly held = { walk: 0, tilt: 0 };

  constructor(private readonly options: Options) {
    const { canvas, map, layers } = options;
    this.ctx = canvas.getContext("2d")!;
    this.theme = THEMES[map];
    this.waterline = MAPS[map].waterline;
    this.terrain = new Terrain(layers, []);
    const isSmall = Math.min(screen.width, screen.height) < 600;
    this.backdrop = new Backdrop(map, isSmall ? 0.5 : 0.8);
    this.drift = Array.from({ length: this.calm ? 0 : 26 }, (_, index) => ({
      x: Math.random(),
      y: Math.random(),
      phase: Math.random() * 6,
      color: this.theme.drift[index % this.theme.drift.length]!,
    }));
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.frameId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.frameId);
    this.observer.disconnect();
  }

  setFace(seat: number, face: HTMLCanvasElement): void {
    this.faces[seat] = face;
  }

  setNames(names: readonly string[], weaponNames: Readonly<Record<LimitedId, string>>): void {
    this.names = names;
    this.weaponNames = weaponNames;
  }

  setWeapon(weapon: WeaponId): void {
    this.weapon = weapon;
  }

  setTurn(isActive: boolean, msLeft: number | null): void {
    this.isActive = isActive;
    this.deadline = msLeft === null ? Infinity : performance.now() + msLeft;
    this.report();
  }

  setView(view: ArtilleryView): void {
    const old = this.view;
    if (old?.seq === view.seq) {
      this.view = view;
      this.report();
      return;
    }
    // Đang chiếu dở mà đã có lượt mới thì bỏ qua đoạn còn lại.
    if (this.playing) this.settle();
    this.view = view;
    this.sentAt = -Infinity;
    if (old && view.show && view.seq === old.seq + 1) this.play(view.show);
    else this.snap();
    this.report();
  }

  get canAct(): boolean {
    return (
      this.isActive &&
      !this.playing &&
      this.options.you !== null &&
      this.view !== null &&
      !this.view.finished &&
      this.view.turn === this.options.you &&
      performance.now() - this.sentAt > RESEND_MS
    );
  }

  // --- Điều khiển ------------------------------------------------------------------

  /** Kéo ngược như giương ná: `dx`, `dy` là quãng ngón tay đã đi, tính bằng px. */
  aim(x: number, y: number, dx: number, dy: number): void {
    if (!this.canAct) return;
    const isNew = this.pull === null;
    this.pull = { x, y, dx, dy };
    if (isNew) this.report();
    const length = Math.hypot(dx, dy);
    if (length < 12) return;
    const me = this.actors[this.options.you!]!;
    let angle = (Math.atan2(dy, -dx) * 180) / Math.PI;
    if (angle < -90) angle += 360;
    me.angle = clamp(angle, -55, 235);
    me.power = clamp((length / this.pullLimit) * 100, MIN_POWER, 100);
  }

  private get pullLimit(): number {
    return clamp(Math.min(this.camera.width, this.camera.height) * 0.42, 130, 260);
  }

  release(): void {
    const { pull } = this;
    this.pull = null;
    // Kéo về gần chỗ cũ là đổi ý, không bắn.
    if (pull && Math.hypot(pull.dx, pull.dy) >= 22) this.fire();
    else this.report();
  }

  cancel(): void {
    this.pull = null;
    this.isCharging = false;
  }

  charge(isDown: boolean): void {
    if (isDown && this.canAct && !this.isCharging) {
      this.isCharging = true;
      this.actors[this.options.you!]!.power = MIN_POWER;
    } else if (!isDown && this.isCharging) {
      this.fire();
    }
  }

  pan(dx: number, dy: number): void {
    this.isManual = true;
    this.camera.pan(dx, dy);
  }

  zoomAt(factor: number, x: number, y: number): void {
    this.isManual = true;
    this.camera.zoomAt(factor, x, y);
  }

  private fire(): void {
    this.cancel();
    if (!this.canAct) return;
    const { x, angle, power } = this.actors[this.options.you!]!;
    this.sentAt = performance.now();
    this.options.onMove({ x, angle, power, weapon: this.weapon });
    this.report();
  }

  // --- Chiếu lại một lượt ------------------------------------------------------------

  private play(show: Show): void {
    // Mình vừa tự đi và ngắm rồi thì vào thẳng lúc đạn rời nòng.
    const isMine = show.seat === this.options.you && this.isActive;
    const actor = this.actors[show.seat]!;
    const goal = show.bodies.find(({ how, seat }) => how === "walk" && seat === show.seat);
    const arrived = !goal || Math.abs(goal.points.at(-2)! - actor.x) < 4;
    const skip = isMine && arrived && actor.angle === show.angle ? show.fireAt - 60 : 0;
    this.playing = {
      show,
      startedAt: performance.now() - skip,
      next: 0,
      before: this.actors.map(({ x, y }) => ({ x, y })),
    };
    this.pull = null;
    this.isCharging = false;
    this.isManual = false;
    this.hasFired = false;
  }

  private advance(now: number, dt: number): void {
    const { playing } = this;
    if (!playing) return;
    const { show } = playing;
    const clock = now - playing.startedAt;
    const shooter = this.actors[show.seat]!;

    for (const track of show.bodies) {
      if (clock < track.at || clock > endOf(track) + 60) continue;
      const actor = this.actors[track.seat]!;
      const { x, y } = spotAt(track, clock);
      actor.isFlying = track.how === "fly";
      if (track.how === "walk") {
        actor.rolled += x - actor.x;
        if (Math.sign(x - actor.x) * Math.cos((actor.angle * Math.PI) / 180) < 0) {
          actor.angle = 180 - actor.angle;
        }
        if (Math.random() < dt * 14) this.effects.smoke(x, y - 3, this.theme.dust, 1, 7);
      }
      [actor.x, actor.y] = [x, y];
      if (clock >= endOf(track)) actor.isFlying = false;
    }
    if (!this.hasFired) {
      const part = 1 - Math.exp(-dt * 11);
      if (clock > show.fireAt - 520) shooter.angle += (show.angle - shooter.angle) * part;
      if (clock >= show.fireAt) this.shoot(show, shooter);
    }
    while (playing.next < show.events.length && show.events[playing.next]!.at <= clock) {
      this.happen(show.events[playing.next++]!, show, playing.before);
    }
    for (const shell of show.shells) {
      if (clock < shell.at || clock > endOf(shell)) continue;
      const { x, y } = spotAt(shell, clock);
      const color = shell.kind === "meteor" ? "#ff9a3c" : "#d8d2dc";
      if (Math.random() < dt * 40) this.effects.smoke(x, y, color, 1, 6);
      if (shell.kind === "drill" && this.terrain.solid(x, y) && Math.random() < dt * 60) {
        this.effects.chips(x, y, this.theme.chips, 2, 260);
      }
    }
    if (clock >= show.ms) {
      this.settle();
      this.report();
    }
  }

  private shoot(show: Show, shooter: Actor): void {
    this.hasFired = true;
    shooter.angle = show.angle;
    shooter.recoil = 1;
    const { x, y } = muzzle(shooter, show.angle, 42);
    this.effects.smoke(x, y, "#f3ece6", 8, 14);
    this.effects.sparks(x, y, "#ffd75a", 12, 320);
    this.effects.shake(0.22);
    playSound("cannon");
    if (show.seat === this.options.you) {
      const main = show.shells[show.weapon === "triple" ? 1 : 0];
      this.lastTrail = main ? main.points.slice() : [];
    }
  }

  private happen(event: Happening, show: Show, before: readonly Point[]): void {
    const { effects, theme } = this;
    switch (event.type) {
      case "blast": {
        const { x, y, kind, hits } = event;
        const { crater } = BLASTS[kind];
        const hole: [number, number, number] = [x, y, crater];
        this.terrain.carve(hole);
        for (const lost of this.ground?.carve(hole, this.terrain) ?? []) {
          effects.puff(lost.x, lost.y - 24, theme.chips);
        }
        effects.boom(x, y, crater, theme.chips);
        playSound("explode", crater > 50 ? 1 : 0.7);
        for (const { seat, damage, hp, direct } of hits) {
          const actor = this.actors[seat]!;
          actor.hp = hp;
          actor.hurt = 1;
          const color = direct ? "#ffd23c" : "#ffffff";
          effects.label(actor.x, actor.y - 104, `-${damage}`, color, direct ? 30 : 23);
        }
        const others = hits.filter(({ seat }) => seat !== show.seat);
        const target = others.find(({ direct }) => direct);
        const home = before[show.seat]!;
        if (others.length > 1) this.announce({ kind: "multi" });
        else if (target && Math.abs(before[target.seat]!.x - home.x) > 950) {
          this.announce({ kind: "far" });
        } else if (target && kind !== "meteor") this.announce({ kind: "direct" });
        else if (hits.length > 0 && others.length === 0) this.announce({ kind: "self" });
        if (hits.length > 0) playSound("thud");
        this.report();
        break;
      }
      case "bounce":
        effects.ring(event.x, event.y, 34, "#ffb7d5", 0.3);
        effects.smoke(event.x, event.y, theme.dust, 3, 9);
        playSound("boing");
        break;
      case "splash":
        effects.splash(event.x, event.y, theme.foam);
        playSound("splash");
        break;
      case "dig":
        effects.chips(event.x, event.y, theme.chips, 14, 380);
        effects.shake(0.2);
        playSound("drill");
        break;
      case "flare":
        effects.puff(event.x, event.y, ["#ffe27a", "#ff9a3c"]);
        this.announce({ kind: "storm" });
        playSound("charge");
        setTimeout(() => playSound("whistle"), 450);
        break;
      case "teleport": {
        const actor = this.actors[event.seat]!;
        effects.puff(actor.x, actor.y - 22, ["#ffd23c", "#e8323f"]);
        [actor.x, actor.y] = [event.x, event.y];
        effects.puff(actor.x, actor.y - 22, ["#ffd23c", "#ffffff"]);
        playSound("whoosh");
        break;
      }
      case "crate": {
        const crate = this.crates.find(({ id }) => id === event.id);
        this.crates = this.crates.filter(({ id }) => id !== event.id);
        const actor = this.actors[event.seat]!;
        actor.hp = event.hp;
        if (crate) effects.puff(crate.x, crate.shownY - 16, ["#7dff9a", "#ffe27a"]);
        if (event.gain === "heal") {
          effects.label(actor.x, actor.y - 84, "+25", "#7dff9a", 27);
        } else {
          effects.label(
            actor.x,
            actor.y - 84,
            `+1 ${this.weaponNames[event.gain] ?? ""}`,
            "#ffe27a",
            25,
          );
        }
        playSound("pickup");
        this.report();
        break;
      }
      case "crush": {
        const crate = this.crates.find(({ id }) => id === event.id);
        this.crates = this.crates.filter(({ id }) => id !== event.id);
        if (crate) effects.chips(crate.x, crate.shownY - 14, ["#c88443", "#8a5426"], 12);
        break;
      }
      case "out": {
        const actor = this.actors[event.seat]!;
        actor.hp = 0;
        if (event.how === "blast") effects.puff(actor.x, actor.y - 22, ["#ffffff", "#c9b7ff"]);
        effects.ghost(
          actor.x,
          Math.min(actor.y - 30, this.waterline - 10),
          this.faces[event.seat] ?? null,
        );
        this.announce({ kind: event.how === "water" ? "drown" : "out", seat: event.seat });
        playSound("lose");
        this.report();
        break;
      }
      case "tide":
        this.announce({ kind: "tide" });
        playSound("growl", 0.6);
        break;
      case "drop":
        this.crates.push({ ...event.crate, shownY: event.crate.y, droppedAt: performance.now() });
        break;
    }
  }

  private settle(): void {
    this.playing = null;
    this.snap();
    if (this.view?.finished) playSound("win");
  }

  /** Đưa mọi thứ về đúng trạng thái server, không diễn lại. */
  private snap(): void {
    const { view, options } = this;
    if (!view) return;
    const isFirst = this.ground === null;
    this.terrain = new Terrain(options.layers, view.craters);
    if (!this.ground) {
      const isSmall = Math.min(screen.width, screen.height) < 600;
      const whole = new Terrain(options.layers, []);
      this.ground = new Ground(options.map, options.layers, whole, isSmall ? 1.1 : 1.6);
      for (const crater of view.craters) this.ground.carve(crater, this.terrain);
      this.waterline = view.waterline;
    }
    this.actors = view.players.map((player, seat) => {
      const old = this.actors[seat];
      const { x, y, hp, angle, power, rage } = player;
      return {
        x,
        y,
        hp,
        angle,
        power,
        rage,
        shownHp: old?.shownHp ?? hp,
        tilt: old?.tilt ?? 0,
        recoil: old?.recoil ?? 0,
        hurt: old?.hurt ?? 0,
        rolled: old?.rolled ?? 0,
        isFlying: false,
      };
    });
    this.crates = view.crates.map((crate) => {
      const old = this.crates.find(({ id }) => id === crate.id);
      return { ...crate, shownY: old?.shownY ?? crate.y, droppedAt: old?.droppedAt ?? null };
    });
    const turn = view.players[view.turn]!;
    this.from = { x: turn.x, y: turn.y };
    this.wantX = turn.x;
    this.path = [turn.x, turn.y];
    this.cancel();
    this.isManual = false;
    if (!view.finished) this.announce({ kind: "turn", seat: view.turn });
    if (isFirst) {
      this.direct();
      this.camera.jump();
    }
  }

  private announce(headline: Headline): void {
    this.headline = { ...headline, key: ++this.headlineCount };
    this.report();
  }

  private report(): void {
    this.options.onHud({
      hp: this.actors.map(({ hp }) => hp),
      isSettled: this.playing === null,
      canAct: this.canAct,
      isPulling: this.pull !== null,
      headline: this.headline,
    });
  }

  // --- Mỗi khung hình ---------------------------------------------------------------

  private resize(): void {
    const { canvas } = this.options;
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.pixelRatio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(clientWidth * this.pixelRatio);
    canvas.height = Math.round(clientHeight * this.pixelRatio);
    this.camera.resize(clientWidth, clientHeight);
    this.isManual = false;
    if (this.view) {
      this.direct();
      this.camera.jump();
      this.draw();
    }
  }

  private readonly frame = (now: number): void => {
    this.frameId = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.view) return;
    this.seconds += dt;
    this.advance(performance.now(), dt);
    this.steer(dt);
    this.animate(dt);
    if (!this.isManual) this.direct();
    this.camera.update(dt, this.playing ? 5.5 : 3.6);
    this.draw();
  };

  /** Đi, ngẩng nòng, nạp lực trong lượt của mình. */
  private steer(dt: number): void {
    if (!this.canAct) return;
    const { you, dials } = this.options;
    const me = this.actors[you!]!;
    const { walk: step, tilt } = this.held;
    if (step !== 0) {
      this.wantX = clamp(
        this.wantX + step * WALK_SPEED * dt,
        this.from.x - MAX_WALK,
        this.from.x + MAX_WALK,
      );
      this.path = walk(this.terrain, this.from, this.wantX, othersOf(this.view!.players, you!));
      const [x, y] = this.path.slice(-2) as [number, number];
      if (Math.abs(this.wantX - x) > 4) this.wantX = x;
      if (Math.abs(x - me.x) > 0.5 && Math.random() < dt * 16) {
        this.effects.smoke(x - step * 16, y - 3, this.theme.dust, 1, 7);
      }
      me.rolled += x - me.x;
      [me.x, me.y] = [x, y];
      if (Math.cos((me.angle * Math.PI) / 180) * step < 0) me.angle = 180 - me.angle;
    }
    if (tilt !== 0) {
      const side = Math.cos((me.angle * Math.PI) / 180) >= 0 ? 1 : -1;
      me.angle = clamp(me.angle + tilt * side * 48 * dt, -55, 235);
    }
    if (this.isCharging) {
      me.power += ((100 - MIN_POWER) / CHARGE_SECONDS) * dt;
      if (me.power >= 100) {
        me.power = 100;
        this.fire();
      }
    }
    // Hết giờ khi còn đang giương ná: bắn luôn thay vì để máy đánh hộ.
    if (this.pull && performance.now() > this.deadline - 250) this.release();

    const shown = me.angle > 90 ? 180 - me.angle : me.angle;
    if (dials.angle) dials.angle.textContent = `${Math.round(shown)}°`;
    if (dials.power) dials.power.textContent = String(Math.round(me.power));
    dials.powerBar?.style.setProperty("--power", String(me.power / 100));
    dials.steps?.style.setProperty("--steps", String(1 - Math.abs(me.x - this.from.x) / MAX_WALK));
  }

  private animate(dt: number): void {
    const { view, theme } = this;
    for (const actor of this.actors) {
      const slope = this.slopeAt(actor);
      const part = 1 - Math.exp(-dt * 12);
      actor.tilt += ((actor.isFlying ? 0 : slope) - actor.tilt) * part;
      actor.recoil = Math.max(0, actor.recoil - dt * 3.4);
      actor.hurt = Math.max(0, actor.hurt - dt * 1.8);
      actor.shownHp += (actor.hp - actor.shownHp) * (1 - Math.exp(-dt * 6));
    }
    for (const crate of this.crates) {
      const y = this.terrain.groundBelow(crate.x, crate.shownY - 6) ?? crate.shownY;
      if (crate.shownY < y) crate.shownY = Math.min(y, crate.shownY + 340 * dt);
    }
    if (view) this.waterline += (this.tideLevel - this.waterline) * (1 - Math.exp(-dt * 2.4));
    this.camera.waterline = this.waterline;
    this.effects.update(dt, view?.wind ?? 0);
    if (view?.finished && !this.playing && Math.random() < dt * 14) {
      const [left, top] = this.camera.toWorld(0, -20);
      const [right] = this.camera.toWorld(this.camera.width, 0);
      this.effects.confetti(left, right, top, [...this.options.colors, ...theme.drift]);
    }
  }

  private get tideLevel(): number {
    const { playing, view } = this;
    if (!playing) return view!.waterline;
    const tide = playing.show.events.findIndex(({ type }) => type === "tide");
    // Chưa chiếu tới lúc nước dâng thì giữ mực cũ.
    return tide >= 0 && tide >= playing.next ? this.waterline : view!.waterline;
  }

  private slopeAt({ x, y }: Point): number {
    const left = this.terrain.groundBelow(x - 13, y - 22);
    const right = this.terrain.groundBelow(x + 13, y - 22);
    if (left === null || right === null) return 0;
    return clamp(Math.atan2(right - left, 26), -0.6, 0.6);
  }

  /** Máy quay tự tìm chuyện đáng xem. */
  private direct(): void {
    const { camera, playing, view, options } = this;
    if (!view || this.actors.length === 0) return;
    if (playing) {
      const { show } = playing;
      const clock = performance.now() - playing.startedAt;
      const flying = show.shells.filter((shell) => clock >= shell.at && clock <= endOf(shell));
      const falling = show.bodies.filter(
        (body) => body.how === "fly" && clock >= body.at && clock <= endOf(body) + 300,
      );
      const zoom = Math.max(camera.minZoom, camera.closeZoom * 0.86);
      const flare = show.events.find(({ type, at }) => type === "flare" && clock >= at);
      if (flare?.type === "flare" && (falling.length === 0 || flying.length > 0)) {
        // Sao băng rơi từ rất cao: nhìn vào chỗ chúng sắp rơi xuống, đừng đuổi theo trên trời.
        camera.lookAt(flare.x, flare.y - 130, zoom);
      } else if (flying.length > 0) {
        const spots = flying.map((shell) => spotAt(shell, clock));
        const x = spots.reduce((sum, spot) => sum + spot.x, 0) / spots.length;
        const y = spots.reduce((sum, spot) => sum + spot.y, 0) / spots.length;
        // Bay càng cao thì lùi máy càng xa để còn thấy mặt đất.
        const high = clamp((420 - y) / 900, 0, 0.45);
        camera.lookAt(clamp(x, -60, WIDTH + 60), y + 60, zoom * (1 - high));
      } else if (falling.length > 0) {
        const { x, y } = this.actors[falling.at(-1)!.seat]!;
        camera.lookAt(x, y - 40, zoom);
      } else if (clock < show.fireAt) {
        const { x, y } = this.actors[show.seat]!;
        camera.lookAt(x, y - 70, zoom);
      } else if (show.events.some(({ type, at }) => type === "tide" && clock >= at)) {
        camera.lookAt(WIDTH / 2, 700, camera.minZoom);
      }
      return;
    }
    const alive = this.actors.filter(({ hp }) => hp > 0);
    if (view.finished) {
      const winner = alive[0];
      if (winner) camera.lookAt(winner.x, winner.y - 60, camera.closeZoom);
      return;
    }
    const turn = this.actors[view.turn]!;
    if (view.turn !== options.you) {
      camera.lookAt(turn.x, turn.y - 90, Math.max(camera.minZoom, camera.closeZoom * 0.86));
      return;
    }
    const enemies = alive
      .filter((actor) => actor !== turn)
      .sort((a, b) => Math.abs(a.x - turn.x) - Math.abs(b.x - turn.x));
    // Không gom đủ mọi người thì ít nhất thấy người gần nhất.
    camera.frame(camera.width < camera.height ? [turn, enemies[0] ?? turn] : [turn, ...enemies]);
  }

  // --- Vẽ -----------------------------------------------------------------------------

  private draw(): void {
    const { ctx, camera, view, theme, effects } = this;
    if (!view || !this.ground) return;
    const { width, height, zoom } = camera;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    this.backdrop.draw(ctx, camera, this.seconds, view.wind);

    const [shakeX, shakeY] = effects.offset;
    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);
    drawWater(ctx, camera, theme, this.waterline, this.seconds, false);
    this.ground.drawProps(ctx);
    this.ground.draw(ctx);
    this.drawCrates(ctx);
    if (this.canAct) this.drawSight(ctx);
    this.drawFighters(ctx);
    this.drawShells(ctx);
    effects.draw(ctx, zoom);
    drawWater(ctx, camera, theme, this.waterline, this.seconds, true);
    this.drawTags(ctx);
    ctx.restore();

    this.drawDrift(ctx, view.wind);
    if (effects.flashAlpha > 0) {
      ctx.fillStyle = `rgb(255 244 214 / ${effects.flashAlpha})`;
      ctx.fillRect(0, 0, width, height);
    }
    this.drawPointers(ctx);
    if (this.pull) this.drawPull(ctx, this.pull);
    this.placeAnchors();
  }

  private drawCrates(ctx: Ctx): void {
    const isMine = this.canAct;
    for (const crate of this.crates) {
      let [y, air] = [crate.shownY, 0];
      if (crate.droppedAt !== null) {
        const left = 1 - (performance.now() - crate.droppedAt) / DROP_MS;
        if (left > 0) {
          y -= left * 520;
          air = left;
        }
      }
      // Đi ngang qua là có phần, nhưng bắn xong server mới trao đồ.
      const isClaimed =
        isMine &&
        this.path.some(
          (x, index) =>
            index % 2 === 0 &&
            Math.abs(x - crate.x) < CRATE_REACH &&
            Math.abs(this.path[index + 1]! - crate.y) < 44,
        );
      drawCrate(ctx, crate, crate.x, y, air, this.seconds, isClaimed);
    }
  }

  /** Nhìn từ xa thì vẽ nhân vật to hơn thật một chút cho dễ thấy. */
  private get fighterScale(): number {
    return clamp(0.52 / this.camera.zoom, 1, 1.75);
  }

  private drawFighters(ctx: Ctx): void {
    this.actors.forEach((actor, seat) => {
      if (actor.hp <= 0) return;
      drawFighter(
        ctx,
        {
          ...actor,
          color: this.options.colors[seat]!,
          face: this.faces[seat] ?? null,
          hasRage: actor.rage >= FULL_RAGE,
          scale: this.fighterScale,
        },
        this.seconds,
      );
    });
  }

  private drawTags(ctx: Ctx): void {
    const { view, playing, camera } = this;
    const unit = 1 / Math.max(0.28, camera.zoom);
    this.actors.forEach((actor, seat) => {
      if (actor.hp <= 0) return;
      const top = actor.y - 70 * this.fighterScale;
      const [w, h] = [58 * unit, 8 * unit];
      const left = actor.x - w / 2;
      const y = top - h;
      ctx.fillStyle = "rgb(24 14 36 / 0.85)";
      ctx.beginPath();
      ctx.roundRect(left - 2 * unit, y - 2 * unit, w + 4 * unit, h + 4 * unit, 6 * unit);
      ctx.fill();
      const [shown, real] = [clamp(actor.shownHp / 100, 0, 1), clamp(actor.hp / 100, 0, 1)];
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(left, y, w * Math.max(shown, real), h);
      ctx.fillStyle = real > 0.5 ? "#5fe07a" : real > 0.25 ? "#ffc23c" : "#ff5a4e";
      ctx.fillRect(left, y, w * real, h);
      const isYou = seat === this.options.you;
      write(
        ctx,
        this.names[seat] ?? "",
        actor.x,
        y - 11 * unit,
        13 * unit,
        isYou ? "#ffe27a" : "#ffffff",
      );
      if (!playing && view!.turn === seat && !view!.finished) {
        const bounce = Math.sin(this.seconds * 5) * 4 * unit;
        const tip = y - 24 * unit + bounce;
        const size = 9 * unit;
        shape(
          ctx,
          [
            actor.x - size * 1.3,
            tip - size * 1.5,
            actor.x + size * 1.3,
            tip - size * 1.5,
            actor.x,
            tip + size * 0.3,
          ],
          "rgb(24 14 36 / 0.85)",
        );
        shape(
          ctx,
          [
            actor.x - size * 0.9,
            tip - size * 1.25,
            actor.x + size * 0.9,
            tip - size * 1.25,
            actor.x,
            tip - size * 0.1,
          ],
          this.options.colors[seat]!,
        );
      }
    });
  }

  private drawShells(ctx: Ctx): void {
    if (!this.playing) return;
    const { show, startedAt } = this.playing;
    const clock = performance.now() - startedAt;
    const size = this.fighterScale;
    for (const shell of show.shells) {
      if (clock < shell.at || clock > endOf(shell)) continue;
      const { x, y, heading } = spotAt(shell, clock);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size * 1.15, size * 1.15);
      drawShell(ctx, shell.kind, 0, 0, heading, this.seconds);
      ctx.restore();
    }
  }

  /** Đường ngắm: chỉ đoạn đầu của đường bay, phần còn lại phải tự ước lượng. */
  private drawSight(ctx: Ctx): void {
    const { map, you } = this.options;
    const me = this.actors[you!]!;
    const unit = 1 / Math.max(0.4, this.camera.zoom);
    if (this.lastTrail.length > 0) {
      ctx.globalAlpha = 0.34;
      for (let i = 0; i < this.lastTrail.length; i += 4) {
        disc(ctx, this.lastTrail[i]!, this.lastTrail[i + 1]!, 1.9 * unit, "#ffffff");
      }
    }
    const spread = this.weapon === "triple" ? [-TRIPLE_SPREAD, 0, TRIPLE_SPREAD] : [0];
    for (const side of spread) {
      const shell = launch(map, me, me.angle + side, me.power);
      for (let dot = 0; dot < 15; dot++) {
        for (let step = 0; step < 5; step++) glide(shell, map, this.view!.wind);
        if (this.terrain.solid(shell.x, shell.y)) break;
        ctx.globalAlpha = 0.95 - dot * 0.055;
        disc(ctx, shell.x, shell.y, (5 - dot * 0.2) * unit, "rgb(24 14 36 / 0.7)");
        disc(ctx, shell.x, shell.y, (3.7 - dot * 0.17) * unit, "#fff3b0");
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Dây ná nối từ chỗ chạm đầu tiên tới ngón tay. */
  private drawPull(
    ctx: Ctx,
    { x, y, dx, dy }: { x: number; y: number; dx: number; dy: number },
  ): void {
    const length = Math.hypot(dx, dy);
    const reach = Math.min(1, this.pullLimit / Math.max(1, length));
    const [ex, ey] = [x + dx * reach, y + dy * reach];
    const power = this.actors[this.options.you!]!.power / 100;
    const color = `hsl(${Math.round(130 - power * 125)} 90% 58%)`;
    ctx.strokeStyle = "rgb(255 255 255 / 0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, this.pullLimit, 0, Math.PI * 2);
    ctx.stroke();
    line(ctx, [x, y, ex, ey], 9, "rgb(24 14 36 / 0.6)");
    line(ctx, [x, y, ex, ey], 5, color);
    disc(ctx, x, y, 9, "rgb(24 14 36 / 0.7)");
    disc(ctx, x, y, 6, "#ffffff");
    disc(ctx, ex, ey, 17, "rgb(24 14 36 / 0.6)");
    disc(ctx, ex, ey, 13, color);
  }

  /** Mũi tên ở mép màn hình chỉ về người đang nằm ngoài khung. */
  private drawPointers(ctx: Ctx): void {
    const { camera } = this;
    const { width, height } = camera;
    this.actors.forEach((actor, seat) => {
      if (actor.hp <= 0) return;
      const [sx, sy] = camera.toScreen(actor.x, actor.y - 24);
      if (sx > -8 && sx < width + 8 && sy > -8 && sy < height + 8) return;
      const x = clamp(sx, 34, width - 34);
      const y = clamp(sy, 90, height - 110);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(sy - y, sx - x));
      shape(ctx, [16, -11, 29, 0, 16, 11], this.options.colors[seat]!);
      ctx.restore();
      disc(ctx, x, y, 18, this.options.colors[seat]!);
      const face = this.faces[seat];
      if (face) ctx.drawImage(face, x - 15, y - 15, 30, 30);
    });
  }

  private drawDrift(ctx: Ctx, wind: number): void {
    const { width, height } = this.camera;
    const isMoon = this.options.map === "moon";
    for (const leaf of this.drift) {
      const wave = Math.sin(this.seconds * 1.7 + leaf.phase);
      const x =
        ((((leaf.x + this.seconds * (wind * 0.022 + 0.006)) % 1) + 1) % 1) * (width + 40) - 20;
      const fall = isMoon ? -0.012 : 0.035;
      const y = ((((leaf.y + this.seconds * fall) % 1) + 1) % 1) * (height + 40) - 20;
      ctx.globalAlpha = isMoon ? 0.35 + wave * 0.3 : 0.75;
      if (isMoon) {
        disc(ctx, x, y + wave * 6, 1.8, leaf.color);
        continue;
      }
      ctx.save();
      ctx.translate(x, y + wave * 9);
      ctx.rotate(this.seconds * 1.4 + leaf.phase + wave);
      oval(ctx, 0, 0, 5, 2.2, leaf.color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Biểu cảm và đồ ném của phòng chơi bám theo nhân vật. */
  private placeAnchors(): void {
    this.actors.forEach(({ x, y }, seat) => {
      const anchor = this.options.dials.anchors[seat];
      if (!anchor) return;
      const [sx, sy] = this.camera.toScreen(x, y - 30);
      const { width, height } = this.camera;
      anchor.style.left = `${clamp(sx, 24, width - 24)}px`;
      anchor.style.top = `${clamp(sy, 24, height - 24)}px`;
    });
  }
}
