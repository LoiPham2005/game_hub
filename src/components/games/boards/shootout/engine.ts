import { PerspectiveCamera, Vector3, type WebGLRenderer } from "three";
import { rayBody, traceShot } from "@/games/shootout/combat";
import {
  EYE_AT,
  HEAD_AT,
  ROLL_COOLDOWN,
  ammoOf,
  cameraBack,
  reserveOf,
  shoulderOf,
  spreadOf,
  type Fighter,
  type ShootoutMove,
} from "@/games/shootout/fighter";
import { GUNS, type GunId } from "@/games/shootout/guns";
import { HEALTH, INTRO_TICKS } from "@/games/shootout/logic";
import { ARENAS } from "@/games/shootout/maps";
import { areRivals, teamOf, type MatchEvent, type ShotEnd } from "@/games/shootout/match";
import { readShootout, type ShootoutFrame, type ShootoutView } from "@/games/shootout/wire";
import {
  TICK_MS,
  aimAt,
  canSee,
  clamp,
  directionOf,
  distance,
  raycast,
  wrapAngle,
  type Block,
  type Point,
} from "@/games/shootout/world";
import { playSound, prepareCrowd } from "../../sound";
import { ServerClock } from "../server-clock";
import { Effects } from "../three/effects";
import { createRenderer, disposeTree } from "../three/kit";
import type { LiveFeed } from "../types";
import type { ShootoutInput } from "./controls";
import { Overlay, type Blip, type Tag } from "./overlay";
import { Battlefield } from "./scene/battlefield";
import { Props, createShellModel } from "./scene/props";
import { Shots, triple } from "./scene/shots";
import { Soldier } from "./scene/soldier";
import { DELAY, Tracker } from "./tracker";

type EngineOptions = {
  stage: HTMLElement;
  overlay: HTMLCanvasElement;
  radar: HTMLCanvasElement;
  live: LiveFeed;
  input: ShootoutInput;
  you: number | null;
  names: () => string[];
  colors: string[];
  onFrame: (view: ShootoutView) => void;
  onMove: (move: ShootoutMove) => void;
};

const SLOW_FRAME_MS = 26;
const FAR_VIEW = 3.3;
const AIM_VIEW = 1.7;
/** Đứng xa chừng này thì không nghe thấy súng nữa. */
const HEARING = 48;
const LOUD_MS = 1_400;
const SHOT_SOUNDS = {
  rifle: ["rifleShot", 0.55],
  smg: ["smgShot", 0.5],
  shotgun: ["shotgunShot", 0.7],
  sniper: ["sniperShot", 0.75],
  rocket: ["rocketShot", 0.7],
} as const satisfies Record<GunId, readonly [Parameters<typeof playSound>[0], number]>;

/** Vẽ và điều khiển cả trận: nhận khung hình từ server, chạy trước phần của mình, dựng cảnh. */
export class ShootoutEngine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(60, 1, 0.08, 420);
  private readonly field: Battlefield;
  private readonly props: Props;
  private readonly soldiers: Soldier[];
  private readonly effects = new Effects();
  private readonly shots: Shots;
  private readonly shells = new Map<number, ReturnType<typeof createShellModel>>();
  private readonly tracker: Tracker;
  private readonly overlay: Overlay;
  private readonly clock = new ServerClock(TICK_MS);
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly eye = new Vector3(0, 14, 24);
  private readonly aim = new Vector3();
  private view: ShootoutView;
  private readonly waiting: MatchEvent[] = [];
  private lastEventId = 0;
  private wasAlive = false;
  private shot = "";
  private shake = 0;
  private kick = 0;
  private back = FAR_VIEW;
  private zoom = 1;
  private budget = 0;
  private request = 0;
  private lastFrame = performance.now();
  private slowFrames = 0;
  private pixelRatio: number;
  private beatAt = 0;
  private wasReloading = false;
  private readonly strides: number[];
  private readonly loudUntil: number[];
  /** Vừa bắn trúng ai thì hiện thanh máu của người đó một lúc. */
  private readonly markedUntil: number[];
  private stopped = false;

  constructor(private readonly options: EngineOptions) {
    const { stage, live, you, input, colors } = options;
    const isPhone = matchMedia("(pointer: coarse)").matches;
    const first = readShootout(live.latest() as ShootoutFrame);
    const { map } = first;
    this.view = first;
    this.renderer = createRenderer();
    this.pixelRatio = Math.min(devicePixelRatio, isPhone ? 1.6 : 2);
    stage.prepend(this.renderer.domElement);
    this.field = new Battlefield(map, !isPhone);
    this.props = new Props(map);
    this.shots = new Shots(this.effects, ARENAS[map].blocks, !isPhone);
    this.soldiers = first.soldiers.map((_, seat) => new Soldier(seat, colors[seat]!));
    this.strides = first.soldiers.map(() => 0);
    this.loudUntil = first.soldiers.map(() => 0);
    this.markedUntil = first.soldiers.map(() => 0);
    this.tracker = new Tracker(you);
    this.overlay = new Overlay(options.overlay, options.radar, map);
    this.field.scene.add(
      this.props.group,
      this.shots.group,
      this.effects.group,
      ...this.soldiers.map(({ group }) => group),
    );
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    // Vào giữa trận thì bỏ qua những chuyện đã xảy ra trước đó.
    this.lastEventId = first.events.at(-1)?.id ?? 0;
    input.touch();
    prepareCrowd();
    this.receive(first);
    this.unsubscribe = live.subscribe(() =>
      this.receive(readShootout(live.latest() as ShootoutFrame)),
    );
    this.renderer.compile(this.field.scene, this.camera);
    this.request = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.watcher.disconnect();
    this.soldiers.forEach((soldier) => soldier.dispose());
    disposeTree(this.field.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Đang được điều khiển: ngoài lúc này phím bấm trả về cho trang. */
  get isPlaying(): boolean {
    return this.options.you !== null && this.view.stage !== "over";
  }

  private get isTall(): boolean {
    return this.camera.aspect < 0.85;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.stage;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.overlay.resize(width, height);
    this.setLens();
  }

  /** Góc nhìn theo hình dáng khung và độ phóng to lúc ngắm. */
  private setLens(): void {
    const base = this.isTall ? 74 : clamp(58 + (1.7 - this.camera.aspect) * 8, 50, 66);
    const half = Math.tan((base * Math.PI) / 360) / this.zoom;
    this.camera.fov = (Math.atan(half) * 360) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.effects.resize(this.options.stage.clientHeight * this.pixelRatio, this.camera.fov);
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: ShootoutView): void {
    if (this.stopped || view.soldiers.length !== this.soldiers.length) return;
    const now = performance.now();
    if (view.tick < this.view.tick) {
      // Ván mới trên cùng một bàn.
      this.clock.reset();
      this.tracker.clear();
      this.effects.clear();
      this.shots.clear();
      this.overlay.clear();
      this.waiting.length = 0;
      this.lastEventId = view.events.at(-1)?.id ?? 0;
    }
    this.view = view;
    this.clock.sync(view.tick, now);
    this.tracker.receive(view);
    const { you, input } = this.options;
    const me = you === null ? null : view.soldiers[you]!;
    const isAlive = me !== null && me.backAt === null;
    if (isAlive && (!this.wasAlive || view.stage === "intro"))
      input.look(me.body.yaw, me.body.pitch);
    this.wasAlive = isAlive;
    for (const event of view.events) {
      if (event.id <= this.lastEventId) continue;
      this.lastEventId = event.id;
      // Việc của mình thì báo ngay; của người khác thì đợi tới lúc hình của họ kịp tới đó.
      const isMine = ("by" in event && event.by === you) || ("seat" in event && event.seat === you);
      if (isMine || event.type === "blast") this.react(event);
      else this.waiting.push(event);
    }
    this.options.onFrame(view);
  }

  private hear(sound: Parameters<typeof playSound>[0], volume: number, at: Point): void {
    const far = Math.hypot(at.x - this.eye.x, at.y - this.eye.y, at.z - this.eye.z);
    const loud = volume * Math.max(0, 1 - far / HEARING) ** 1.6;
    if (loud < 0.015) return;
    const bearing = Math.atan2(at.x - this.eye.x, at.z - this.eye.z);
    const facing = Math.atan2(this.aim.x - this.eye.x, this.aim.z - this.eye.z);
    const pan = far < 1.5 ? 0 : -Math.sin(bearing - facing) * 0.75;
    playSound(sound, loud, Math.round(pan * 20) / 20);
  }

  private react(event: MatchEvent): void {
    const { you } = this.options;
    const place = (seat: number) => this.view.soldiers[seat]!.body;
    switch (event.type) {
      case "shot": {
        // Phát của mình đã vẽ lúc bấm rồi.
        if (event.seat === you) return;
        this.showShot(event.seat, event.gun as GunId, event.ends);
        this.loudUntil[event.seat] = performance.now() + LOUD_MS;
        return;
      }
      case "hurt": {
        const [x, y, z] = event.at;
        this.soldiers[event.seat]!.hit();
        if (event.by === you && event.seat !== you) {
          this.overlay.damage({ x, y, z }, event.damage, event.isHead, event.isArmor);
          this.overlay.hitMark(false, event.isHead);
          this.markedUntil[event.seat] = performance.now() + 2_500;
          playSound(event.isHead ? "headshot" : "hitMark", event.isHead ? 0.8 : 1);
        }
        if (event.seat === you) {
          this.overlay.harm(event.by === you ? { x, y, z } : place(event.by));
          this.shake = Math.max(this.shake, Math.min(1, event.damage / 45));
          playSound("thud", 0.5);
        }
        return;
      }
      case "kill": {
        this.soldiers[event.seat]!.fall();
        const at = place(event.seat);
        this.effects.puff(
          [at.x, at.y + 0.9, at.z],
          { color: "#ffffff", spread: 1.6, size: 0.5, growth: 1.6, life: 0.6, alpha: 0.4 },
          7,
        );
        if (event.by === you && event.seat !== you) {
          this.overlay.hitMark(true, event.isHead);
          playSound("takedown", 0.9);
          if (event.chain >= 2) playSound("bell", 0.6);
        } else if (event.seat === you) playSound("lose", 1);
        else this.hear("thud", 0.6, at);
        return;
      }
      case "blast": {
        const [x, y, z] = event.at;
        this.shots.blast([x, y, z], { rocket: 4.2, grenade: 4.8, barrel: 4.4 }[event.kind]);
        this.hear("explode", 1, { x, y, z });
        const far = this.eye.distanceTo(new Vector3(x, y, z));
        this.shake = Math.max(this.shake, clamp(1.3 - far / 14, 0, 1));
        return;
      }
      case "pickup": {
        const spot = ARENAS[this.view.map].pickups[event.index]!;
        const at = place(event.seat);
        if (event.seat === you) {
          playSound(spot.kind === "power" ? "boost" : "pickup", 0.9);
          if (spot.kind !== "medkit" && spot.kind !== "armor") playSound("reload", 0.5);
        }
        this.effects.spark(
          [spot.x, at.y + 0.8, spot.z],
          { color: "#fff3b0", spread: 2.4, size: 0.2, life: 0.4, gravity: 0 },
          10,
        );
        return;
      }
      case "spawn": {
        const { x, y, z } = place(event.seat);
        this.soldiers[event.seat]!.rise();
        this.effects.spark(
          [x, y + 0.4, z],
          { color: "#8feaff", spread: 2, vy: 3, size: 0.26, life: 0.6, gravity: 0 },
          16,
        );
        if (event.seat === you) playSound("shield", 0.7);
        return;
      }
      case "bounce":
        return this.hear("ping", 0.9, { x: event.at[0], y: event.at[1], z: event.at[2] });
      case "throw":
        return this.hear("whoosh", 0.5, place(event.seat));
      case "roll":
        return this.hear("whoosh", 0.35, place(event.seat));
      case "jump":
        return this.hear("step", 0.35, place(event.seat));
      case "land": {
        const { x, y, z } = place(event.seat);
        this.effects.puff(
          [x, y, z],
          { color: "#d8cfc0", spread: 1.2, size: 0.3, life: 0.4, alpha: 0.35 },
          4,
        );
        return this.hear("footstep", 0.7, { x, y, z });
      }
      case "double":
        return playSound("alarm", 0.9);
      case "over": {
        const isWinner = you !== null && this.view.places?.[you] === 1;
        playSound("fullTime", 0.8);
        setTimeout(() => {
          if (!this.stopped) playSound(isWinner || you === null ? "cheer" : "applause", 0.9);
        }, 500);
      }
    }
  }

  private showShot(seat: number, gun: GunId, ends: readonly ShotEnd[]): void {
    const soldier = this.soldiers[seat]!;
    soldier.kick(gun);
    const { yaw } = this.view.soldiers[seat]!.body;
    const muzzle = soldier.muzzle.clone();
    this.shots.fire(gun, muzzle, ends, new Vector3(-Math.cos(yaw), 0, Math.sin(yaw)));
    const [sound, volume] = SHOT_SOUNDS[gun];
    if (seat === this.options.you) playSound(sound, volume);
    else this.hear(sound, volume * 1.1, muzzle);
  }

  // --- Vòng chạy ---------------------------------------------------------------------------

  private readonly loop = (now: number): void => {
    if (this.stopped) return;
    this.request = requestAnimationFrame(this.loop);
    const gap = now - this.lastFrame;
    this.lastFrame = now;
    this.watchSpeed(gap);
    const elapsed = Math.min(0.25, gap / 1000);
    const tick = this.clock.at(now) - DELAY;
    this.assist(tick, elapsed);
    this.budget += elapsed * 1000;
    while (this.budget >= TICK_MS) {
      this.budget -= TICK_MS;
      this.step(tick);
    }
    this.draw(now, tick, Math.min(0.1, elapsed));
  };

  private step(tick: number): void {
    const { input, onMove, you } = this.options;
    const { view } = this;
    if (you === null) return;
    if (view.stage !== "play" || view.soldiers[you]!.backAt !== null) {
      input.rest(TICK_MS);
      input.take();
      return;
    }
    const buttons = input.take();
    if (!input.isPresent) return;
    const done = this.tracker.step(buttons, tick + 1);
    if (!done) return;
    onMove(done.move);
    if (!done.shot) return;
    const me = this.tracker.me!;
    this.kick = Math.min(
      1,
      this.kick + { rifle: 0.24, smg: 0.16, shotgun: 0.8, sniper: 1, rocket: 0.9 }[done.from.gun],
    );
    // Vẽ ngay đường đạn theo những gì đang thấy; trúng hay không thì server mới quyết.
    const spots = view.soldiers.map(({ backAt }, seat) => {
      if (backAt !== null || !areRivals(view.mode, you, seat)) return null;
      const { x, y, z, roll } = this.tracker.body(seat, tick);
      return [x, y, z, roll > 0] as const;
    });
    const { impacts } = traceShot(me, spots, view.map, view.barrels, Math.random);
    const ends = impacts.map(({ at, on }): ShotEnd => [...triple(at), on]);
    this.showShot(you, done.from.gun, done.from.gun === "rocket" ? [] : ends);
  }

  /** Chơi bằng ngón tay thì tâm ngắm hơi bám theo đối thủ đang ở sát giữa màn hình. */
  private assist(tick: number, elapsed: number): void {
    const { input, you } = this.options;
    const { me } = this.tracker;
    if (!input.isTouch || !me || you === null || this.view.stage !== "play") return;
    const from = shoulderOf({ ...me, yaw: input.yaw, pitch: input.pitch }, this.tracker.walls);
    let pull: { yaw: number; pitch: number } | null = null;
    let low = 0.13;
    this.view.soldiers.forEach(({ backAt }, seat) => {
      if (backAt !== null || !areRivals(this.view.mode, you, seat)) return;
      const body = this.tracker.body(seat, tick);
      const chest = { x: body.x, y: body.y + 1.15, z: body.z };
      const goal = aimAt(from, chest);
      const [yaw, pitch] = [wrapAngle(goal.yaw - input.yaw), goal.pitch - input.pitch];
      const off = Math.hypot(yaw, pitch);
      if (off >= low || distance(from, chest) > GUNS[me.gun].reach) return;
      if (!canSee(this.tracker.walls, from, chest)) return;
      low = off;
      pull = { yaw, pitch };
    });
    if (!pull) return;
    const { yaw, pitch }: { yaw: number; pitch: number } = pull;
    const part = 1 - Math.exp(-elapsed * (me.wasFiring || me.isAiming ? 5.5 : 2.2));
    input.look(input.yaw + yaw * part, input.pitch + pitch * part * 0.8);
  }

  private draw(now: number, tick: number, elapsed: number): void {
    const { view, tracker } = this;
    const { you, input } = this.options;
    const seconds = now / 1000;
    tracker.setPart(Math.min(1, this.budget / TICK_MS), elapsed);
    while (this.waiting[0] && this.waiting[0].tick <= tick + 1) this.react(this.waiting.shift()!);

    const shown = tracker.viewAt(tick);
    const bodies = this.soldiers.map((_, seat) => tracker.body(seat, tick));
    const me = you === null ? null : tracker.me && bodies[you]!;
    // Bỏ máy đó thì máy chơi hộ: quay theo hướng nó đang nhìn, để cầm lại là chơi tiếp được ngay.
    if (me && !input.isPresent) {
      const part = 1 - Math.exp(-elapsed * 9);
      const { yaw, pitch } = view.soldiers[you!]!.body;
      input.look(
        input.yaw + wrapAngle(yaw - input.yaw) * part,
        input.pitch + (pitch - input.pitch) * part,
      );
    }
    if (me) Object.assign(me, { yaw: input.yaw, pitch: input.pitch });
    this.moveCamera(tick, bodies, me, seconds, elapsed);
    this.soldiers.forEach((soldier, seat) =>
      this.poseSoldier(soldier, seat, seat === you ? view : shown, bodies[seat]!, seconds, elapsed),
    );
    this.moveShells(tick, seconds);
    this.props.update(view, seconds, elapsed);
    this.field.animate(seconds);
    this.shots.update(elapsed, this.camera.quaternion);
    this.effects.update(elapsed);
    this.renderer.render(this.field.scene, this.camera);
    this.drawOverlay(shown, bodies, me, seconds, elapsed);
    this.warn(me, seconds);
  }

  private poseSoldier(
    soldier: Soldier,
    seat: number,
    shown: ShootoutView,
    body: Fighter,
    seconds: number,
    elapsed: number,
  ): void {
    const { you } = this.options;
    const { stage, places } = this.view;
    if (stage === "over" && places) {
      const facing = seat === places.indexOf(1) ? this.heroYaw(seconds) : body.yaw;
      soldier.celebrate(seconds, places[seat] === 1, body.x, body.y, body.z, facing);
      soldier.setShown(true, false);
      return;
    }
    const state = shown.soldiers[seat]!;
    const isDead = state.backAt !== null;
    // Nằm một lúc rồi tan đi, để chỗ đó khỏi còn người.
    const isGone = isDead && state.backAt! - shown.tick < 24;
    if (isDead) soldier.fall();
    else soldier.rise();
    const isActive = !isDead && shown.stage === "play";
    const isMe = seat === you;
    const isClose = isMe && !isDead && (this.back < 1.1 || this.isScoped(body));
    soldier.setShown(!isGone && !isClose, isMe && !isDead);
    soldier.update(
      {
        ...body,
        isReloading: body.reload > 0,
        isThrowing: body.throwing > 6,
        isShielded: isActive && shown.tick < state.shieldUntil && !isClose,
        hasPower: isActive && shown.tick < state.powerUntil,
      },
      elapsed,
      seconds,
    );
    if (!isActive) return;
    const speed = Math.hypot(body.vx, body.vz);
    if (body.isGrounded && speed > 2.5 && body.roll <= 0) {
      this.strides[seat]! += speed * elapsed;
      if (this.strides[seat]! > 2.3) {
        this.strides[seat] = 0;
        this.hear("footstep", isMe ? 0.2 : 0.65, body);
      }
    }
    if (shown.tick < state.powerUntil && Math.random() < elapsed * 40)
      this.effects.spark(
        [body.x, body.y + 0.3 + Math.random() * 1.4, body.z],
        { color: "#b45cff", spread: 0.8, vy: 1, size: 0.2, life: 0.5, gravity: -1 },
        1,
      );
  }

  /** Người thắng luôn quay mặt về máy quay đang lượn quanh. */
  private heroYaw(seconds: number): number {
    return seconds * 0.35;
  }

  private isScoped({ gun, isAiming }: Pick<Fighter, "gun" | "isAiming">): boolean {
    return gun === "sniper" && isAiming;
  }

  private moveShells(tick: number, seconds: number): void {
    const shells = this.view.stage === "play" ? this.tracker.shells(tick) : [];
    for (const [id, model] of this.shells) {
      if (shells.some((shell) => shell.id === id)) continue;
      model.removeFromParent();
      disposeTree(model);
      this.shells.delete(id);
    }
    for (const { id, kind, x, y, z, vx, vy, vz } of shells) {
      let model = this.shells.get(id);
      if (!model) {
        model = createShellModel(kind);
        this.shells.set(id, model);
        this.field.scene.add(model);
      }
      model.position.set(x, y, z);
      if (kind === "rocket") {
        model.lookAt(x + vx, y + vy, z + vz);
        this.effects.spark(
          [x, y, z],
          { color: "#ffb04a", spread: 0.7, size: 0.4, life: 0.22, gravity: 0 },
          2,
        );
        this.effects.puff(
          [x, y, z],
          { color: "#cfc8c4", spread: 0.2, size: 0.26, growth: 1.1, life: 0.7, alpha: 0.4 },
          1,
        );
      } else {
        model.rotation.set(seconds * 9, 0, seconds * 6);
        if (Math.random() < 0.3)
          this.effects.spark(
            [x, y + 0.1, z],
            { color: "#ff5a3a", spread: 0.2, size: 0.22, life: 0.2, gravity: 0 },
            1,
          );
      }
    }
  }

  // --- Máy quay ------------------------------------------------------------------------------

  private moveCamera(
    tick: number,
    bodies: readonly Fighter[],
    me: Fighter | null,
    seconds: number,
    elapsed: number,
  ): void {
    const { camera, eye, aim, view } = this;
    const { you, input } = this.options;
    const { walls } = this.tracker;
    this.kick *= Math.exp(-elapsed * 11);
    this.shake *= Math.exp(-elapsed * 6);
    const zoom = me?.isAiming ? GUNS[me.gun].zoom : me?.isSprinting ? 0.94 : 1;
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-elapsed * 16));
    input.zoom = Math.max(1, this.zoom);
    this.setLens();

    if (me && view.stage === "play") {
      const shoulder = shoulderOf(me, walls);
      const isScoped = this.isScoped(me);
      const wish = isScoped ? 0 : me.isAiming ? AIM_VIEW : this.isTall ? FAR_VIEW + 0.7 : FAR_VIEW;
      const room = this.roomBehind(shoulder, input.yaw, input.pitch, walls, wish);
      // Gặp tường thì áp vào ngay, hết tường thì lùi ra từ từ.
      this.back = isScoped
        ? 0
        : room < this.back
          ? room
          : this.back + (room - this.back) * (1 - Math.exp(-elapsed * 9));
      const ahead = directionOf(input.yaw, input.pitch);
      eye.set(
        shoulder.x - ahead.x * this.back,
        shoulder.y - ahead.y * this.back,
        shoulder.z - ahead.z * this.back,
      );
      aim.set(eye.x + ahead.x * 10, eye.y + ahead.y * 10, eye.z + ahead.z * 10);
      this.shot = "play";
    } else this.watchFrom(tick, bodies, you, seconds, elapsed);

    const tremble = this.calm ? 0 : this.shake * 0.05;
    camera.position.set(
      eye.x + Math.sin(seconds * 71) * tremble,
      eye.y + Math.sin(seconds * 93) * tremble,
      eye.z + Math.cos(seconds * 67) * tremble,
    );
    camera.lookAt(aim);
    if (!this.calm) camera.rotateX(this.kick * 0.022);
    camera.updateMatrixWorld();
  }

  /** Lùi được bao xa mà không chui vào tường, cũng không vượt qua lan can thấp ra ngoài sân. */
  private roomBehind(
    from: Point,
    yaw: number,
    pitch: number,
    walls: readonly Block[],
    wish: number,
  ): number {
    const { halfX, halfZ } = ARENAS[this.view.map];
    const { x, z } = directionOf(yaw, pitch);
    const until = (at: number, along: number, edge: number) =>
      Math.abs(along) < 1e-6 ? wish : (edge - 0.25 + Math.sign(along) * at) / Math.abs(along);
    const room = Math.min(wish, until(from.x, x, halfX), until(from.z, z, halfZ));
    return cameraBack(from, yaw, pitch, walls, Math.max(0.1, room));
  }

  /** Mọi góc máy khi không tự cầm súng: mở màn, nằm chờ, xem ké, ăn mừng. */
  private watchFrom(
    tick: number,
    bodies: readonly Fighter[],
    you: number | null,
    seconds: number,
    elapsed: number,
  ): void {
    const { view, eye, aim } = this;
    const { walls } = this.tracker;
    const { halfX, halfZ } = ARENAS[view.map];
    const to = new Vector3();
    const look = new Vector3();
    let shot: string = view.stage;
    let rate = 4;
    if (view.stage === "intro") {
      const part = clamp(1 + (tick + DELAY) / INTRO_TICKS, 0, 1);
      if (you !== null && part > 0.5) {
        // Lao từ trên cao xuống sau vai mình.
        const body = bodies[you]!;
        const shoulder = shoulderOf(body, walls);
        const ahead = directionOf(body.yaw, 0);
        const back = this.roomBehind(shoulder, body.yaw, 0, walls, FAR_VIEW);
        to.set(shoulder.x - ahead.x * back, shoulder.y, shoulder.z - ahead.z * back);
        look.set(shoulder.x + ahead.x * 10, shoulder.y, shoulder.z + ahead.z * 10);
        shot = this.shot === "intro" ? "intro" : "intro-play";
      } else {
        const angle = 0.6 + part * 1.7;
        to.set(Math.sin(angle) * halfX * 1.05, 13 - part * 5, Math.cos(angle) * halfZ * 1.2);
        look.set(0, 0.5, 0);
        shot = "intro";
      }
      rate = 5;
    } else if (view.stage === "over" && view.places) {
      const { x, y, z } = bodies[view.places.indexOf(1)]!;
      const yaw = this.heroYaw(seconds);
      const chest = { x, y: y + 1.3, z };
      const ahead = directionOf(yaw, 0.08);
      const room = Math.max(1.6, raycast(walls, chest, ahead, this.isTall ? 5.4 : 4.4) - 0.3);
      to.set(x + ahead.x * room, y + 1.35 + room * 0.12, z + ahead.z * room);
      look.set(x, y + 1.25, z);
    } else {
      // Đang nằm chờ thì nhìn về kẻ vừa hạ mình; khán giả thì đi theo người dẫn đầu.
      const fallen = you === null ? null : view.soldiers[you]!;
      const target = fallen ? you! : this.star();
      const body = bodies[target]!;
      const foe = fallen?.nemesis;
      const facing =
        fallen && foe != null && foe !== you ? aimAt(body, bodies[foe]!).yaw : body.yaw;
      const from = { x: body.x, y: body.y + (fallen ? 1.5 : EYE_AT + 0.35), z: body.z };
      const pitch = fallen ? -0.34 : clamp(body.pitch, -0.3, 0.2) - 0.14;
      const ahead = directionOf(facing, pitch);
      const back = this.roomBehind(from, facing, pitch, walls, this.isTall ? 5.2 : 4.3);
      to.set(from.x - ahead.x * back, from.y - ahead.y * back, from.z - ahead.z * back);
      look.set(from.x + ahead.x * 6, from.y + ahead.y * 6, from.z + ahead.z * 6);
      shot = fallen ? "fallen" : `star${target}`;
      rate = 6;
    }
    const isCut =
      this.shot === "" ||
      (this.calm && this.shot !== shot) ||
      (shot === "over" && this.shot !== shot);
    this.shot = shot;
    this.back = FAR_VIEW;
    const ease = isCut ? 1 : 1 - Math.exp(-rate * elapsed);
    eye.lerp(to, ease);
    aim.lerp(look, ease);
  }

  /** Người đáng xem nhất lúc này. */
  private star(): number {
    const { soldiers } = this.view;
    const alive = soldiers.flatMap(({ backAt }, seat) => (backAt === null ? [seat] : []));
    const pool = alive.length > 0 ? alive : [0];
    return pool.reduce((best, seat) =>
      soldiers[seat]!.score > soldiers[best]!.score ? seat : best,
    );
  }

  // --- Lớp chữ và số --------------------------------------------------------------------------

  private drawOverlay(
    shown: ShootoutView,
    bodies: readonly Fighter[],
    me: Fighter | null,
    seconds: number,
    elapsed: number,
  ): void {
    const { view, overlay, eye, camera } = this;
    const { you, names, colors, stage } = this.options;
    const isFighting = view.stage === "play";
    const label = names();
    const now = performance.now();
    const tags: Tag[] = [];
    const blips: Blip[] = [];
    let isOnFoe = false;
    const ahead = me && directionOf(me.yaw, me.pitch);
    const wallAt = ahead ? raycast(this.tracker.walls, eye, ahead, 120) : 0;
    const myTeam = you === null ? null : teamOf(you);
    if (isFighting)
      bodies.forEach((body, seat) => {
        const soldier = shown.soldiers[seat]!;
        if (seat === you || soldier.backAt !== null) return;
        const isFriend = view.mode === "team" && myTeam === teamOf(seat);
        const isRival = you === null || areRivals(view.mode, you, seat);
        const isLoud = this.loudUntil[seat]! > now;
        if (isFriend || isLoud || you === null)
          blips.push({ x: body.x, z: body.z, color: isRival ? "#ff4b3a" : colors[seat]!, isLoud });
        const head = { x: body.x, y: body.y + HEAD_AT, z: body.z };
        const hit =
          ahead && isRival ? rayBody(eye, ahead, [body.x, body.y, body.z, body.roll > 0]) : null;
        if (hit && hit.far < wallAt) isOnFoe = true;
        const isMarked = this.markedUntil[seat]! > now;
        const isWanted = view.wanted === seat;
        if (!isFriend && !isMarked && !isWanted && distance(eye, head) > 32) return;
        if (!isFriend && !canSee(this.tracker.walls, eye, head)) return;
        tags.push({
          at: { ...head, y: body.y + 2.2 },
          name: label[seat]!,
          color: colors[seat]!,
          health: isFriend || isMarked ? soldier.health / HEALTH : null,
          isWanted,
          isFriend,
        });
      });
    const pixels = stage.clientHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
    overlay.draw(
      camera,
      elapsed,
      tags,
      me && isFighting
        ? {
            gun: me.gun,
            spread: spreadOf(me) * pixels,
            isScoped: this.isScoped(me),
            isOnFoe,
            reload: me.reload > 0 ? 1 - me.reload / GUNS[me.gun].reloadTicks : null,
          }
        : null,
      me,
    );
    const centre = me ?? bodies[you ?? this.star()]!;
    overlay.drawRadar(centre, blips, view.pickups, seconds);
  }

  /** Tiếng nạp đạn, tim đập lúc sắp gục, và các con số máu đạn cập nhật thẳng vào khung. */
  private warn(me: Fighter | null, seconds: number): void {
    const { you, stage } = this.options;
    if (you === null) return;
    const { health, armor } = this.view.soldiers[you]!;
    const isReloading = me !== null && me.reload > 0;
    if (isReloading && !this.wasReloading) playSound("reload", 0.6);
    this.wasReloading = isReloading;
    const isDying = me !== null && health < 32;
    if (isDying && seconds - this.beatAt > 0.85) {
      this.beatAt = seconds;
      playSound("heartbeat", 0.8);
    }
    const { dataset, style } = stage;
    dataset.dying = String(isDying);
    style.setProperty("--health", String(health / HEALTH));
    style.setProperty("--armor", String(armor / 60));
    const write = (part: string, text: string) => {
      const element = stage.querySelector(`[data-part="${part}"]`);
      if (element && element.textContent !== text) element.textContent = text;
    };
    write("health", String(Math.ceil(health)));
    const gunner = me ?? this.view.soldiers[you]!.body;
    const ammo = ammoOf(gunner);
    write("ammo", String(ammo));
    write("reserve", reserveOf(gunner) === null ? "∞" : String(reserveOf(gunner)));
    write("grenades", String(gunner.grenades));
    dataset.gun = gunner.gun;
    dataset.extra = gunner.gun === "rifle" ? (gunner.extra?.gun ?? "") : "rifle";
    dataset.low = String(ammo <= GUNS[gunner.gun].magazine * 0.25);
    style.setProperty("--roll", String(1 - gunner.rollRest / ROLL_COOLDOWN));
  }

  /** Máy yếu thì giảm độ nét, rồi tắt bóng đổ. */
  private watchSpeed(gap: number): void {
    this.slowFrames =
      gap > SLOW_FRAME_MS && gap < 200 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames < 50) return;
    this.slowFrames = 0;
    if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.4);
      this.resize();
    } else this.field.dropShadows();
  }
}
