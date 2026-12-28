import {
  CanvasTexture,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderer,
} from "three";
import { orderOf, type Hit, type RacingMove, type RacingView } from "@/games/racing/logic";
import {
  COASTING,
  TICK_MS,
  driftLevel,
  speedOf,
  wrapAngle,
  type Car,
  type RaceInput,
} from "@/games/racing/physics";
import { HALF_ROAD, WALL, heightAt, type trackOf, type TrackId } from "@/games/racing/tracks";
import { createEngineSound, playSound, type EngineSound } from "../../sound";
import type { LiveFeed } from "../types";
import type { RacingInput } from "./controls";
import { Ghost, Predictor, type Place } from "./predictor";
import { Kart, LEVEL_COLORS, type Pose } from "./scene/kart";
import { createRenderer } from "../three/kit";
import { World } from "./scene/world";
import { ServerClock } from "../server-clock";
import { eventsBetween, type RacingEvent } from "./timeline";

type News = { type: "hit"; seat: number; hit: Hit } | { type: "finish"; seat: number };
/** Một dòng tin ngắn hiện ở góc màn chơi. */
export type Report = News & { id: number };

/** Chỗ ghi các số thay đổi từng khung hình; sửa thẳng vào trang, không qua React. */
export type Dials = {
  speed: HTMLElement | null;
  clock: HTMLElement | null;
  charge: HTMLElement | null;
  rush: HTMLElement | null;
  wrongWay: HTMLElement | null;
  dots: (SVGElement | null)[];
  /** Thẻ trong suốt đi theo từng xe, để đồ bị ném trúng đúng người. */
  anchors: (HTMLElement | null)[];
};

export type EngineOptions = {
  stage: HTMLElement;
  track: TrackId;
  live: LiveFeed;
  input: RacingInput;
  you: number | null;
  names: string[];
  colors: string[];
  dials: Dials;
  onMove: (move: RacingMove) => void;
  onFrame: (view: RacingView) => void;
  onReport: (report: Report) => void;
};

/** Số km/h hiện trên đồng hồ cho mỗi mét/giây; lớn hơn thật để thấy nhanh. */
const DIAL_SCALE = 5.2;
const INTRO_TICKS = 62;
const COUNTDOWN = 100;
const SLOW_FRAME_MS = 24;

/** Nối khung hình từ server, phím bấm, cảnh 3D, hiệu ứng và tiếng thành một vòng vẽ. */
export class RacingEngine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(64, 1, 0.3, 1_400);
  private readonly world: World;
  private readonly karts: Kart[];
  private readonly ghosts: Ghost[];
  private readonly predictor: Predictor | null;
  private readonly clock = new ServerClock(TICK_MS);
  private readonly unsubscribe: () => void;
  private readonly watcher: ResizeObserver;
  private readonly sound: EngineSound;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private latest: RacingView | null = null;
  private stopped = false;
  private request = 0;
  private lastFrame = performance.now();
  private budget = 0;
  private hasWheel = false;
  private reports = 0;
  private overSince: number | null = null;

  private yaw: number | null = null;
  private fov = 64;
  private readonly eye = new Vector3();
  private shake = 0;
  private wrongSince: number | null = null;
  private puffBudget = 0;
  private levelShown = 0;
  private wasBoosted = false;

  private pixelRatio: number;
  private slowFrames = 0;
  private frames = 0;

  constructor(private readonly options: EngineOptions) {
    const { stage, track, live, names, colors, you } = options;
    const isPhone = matchMedia("(pointer: coarse)").matches;
    this.renderer = createRenderer();
    this.pixelRatio = Math.min(devicePixelRatio, isPhone ? 1.75 : 2);
    stage.prepend(this.renderer.domElement);
    this.world = new World(track, !isPhone);
    this.karts = colors.map(
      (color, seat) =>
        new Kart(color, seat === you ? null : names[seat]!, this.world.theme.isNight),
    );
    for (const { group } of this.karts) this.world.scene.add(group);
    this.ghosts = colors.map(() => new Ghost());
    this.predictor = you === null ? null : new Predictor(you);
    this.sound = createEngineSound();

    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as RacingView));
    const current = live.latest() as RacingView | null;
    if (current) this.receive(current);
    // Dịch shader trước, không thì khung đầu tiên có vật mới sẽ khựng.
    this.renderer.compile(this.world.scene, this.camera);
    this.request = requestAnimationFrame(this.loop);
  }

  setFace(seat: number, face: HTMLCanvasElement): void {
    if (this.stopped) return;
    const texture = new CanvasTexture(face);
    texture.colorSpace = SRGBColorSpace;
    this.karts[seat]?.setFace(texture);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.watcher.disconnect();
    this.sound.stop();
    this.world.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Đang lái được: ngoài lúc này phím bấm trả về cho trang. */
  get isPlaying(): boolean {
    const { you } = this.options;
    const view = this.latest;
    return view !== null && you !== null && !view.overAt && view.cars[you]!.finishedAt === null;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.stage;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.world.effects.resize(height * this.pixelRatio, this.fov);
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: RacingView): void {
    if (this.stopped || view.cars.length !== this.karts.length) return;
    const now = performance.now();
    const before = this.latest;
    if (!before || view.tick < before.tick) {
      this.clock.reset();
      this.predictor?.reset();
      this.ghosts.forEach((ghost) => ghost.reset());
      this.world.effects.clear();
      this.yaw = null;
      this.hasWheel = false;
      this.overSince = null;
      this.options.input.touch();
    }
    this.latest = view;
    this.clock.sync(view.tick, now);
    const time = this.serverTick(now);
    view.cars.forEach((car, seat) => this.ghosts[seat]!.receive(car, view.tick, time));
    this.predictor?.receive(view);
    if (before && view.tick >= before.tick) {
      this.announce(before.tick, view.tick);
      for (const event of eventsBetween(before, view)) this.react(event, view);
      this.feelBump(view);
    }
    if (view.tick < 0) this.options.input.touch();
    if (view.overAt !== null) this.overSince ??= now;
    this.options.onFrame(view);
  }

  /** Nhịp của server lúc này, cộng độ trễ của mình: mọi xe được vẽ ở cùng một thời điểm. */
  private serverTick(now: number): number {
    return this.clock.at(now) + (this.hasWheel ? (this.predictor?.lag ?? 0) : 0);
  }

  private announce(before: number, tick: number): void {
    const passed = (mark: number) => before < mark && tick >= mark;
    if (passed(-60) || passed(-40) || passed(-20)) playSound("beep");
    if (passed(0)) playSound("go");
  }

  private react(event: RacingEvent, view: RacingView): void {
    const { effects } = this.world;
    const { you } = this.options;
    const spot = (seat: number): [number, number, number] => {
      const { x, y, z } = this.karts[seat]!.group.position;
      return [x, y + 0.8, z];
    };
    switch (event.type) {
      case "box":
        effects.confetti(this.world.boxSpot(event.index));
        break;
      case "item":
        if (event.seat === you) playSound("pickup");
        break;
      case "use":
        if (event.item === "storm") playSound("thunder", 0.8);
        else if (event.item === "rocket") playSound("whoosh", event.seat === you ? 1 : 0.4);
        else if (event.item === "shield" && event.seat === you) playSound("shield");
        else if (event.item === "banana" && event.seat === you) playSound("plant");
        break;
      case "hit": {
        const { hit, seat } = event;
        const isMine = seat === you;
        if (hit.blocked) {
          effects.spark(spot(seat), { color: "#8fe9ff", spread: 9, size: 0.6, life: 0.5 }, 26);
          playSound("shield", isMine ? 1 : 0.35);
        } else if (hit.kind === "rocket") {
          effects.explode(spot(seat));
          playSound("explode", isMine ? 0.8 : 0.3);
        } else if (hit.kind === "banana") {
          effects.puff(
            spot(seat),
            { color: "#ffe45c", spread: 5, vy: 3, gravity: 9, size: 0.4 },
            12,
          );
          if (isMine) playSound("splat");
        } else {
          effects.spark(spot(seat), { color: "#c9b3ff", spread: 7, vy: 6, size: 0.8 }, 24);
        }
        if (isMine && !hit.blocked) this.jolt(1);
        if (isMine || hit.by === you) this.report({ type: "hit", seat, hit });
        break;
      }
      case "lap":
        if (event.seat === you) playSound(event.isLast ? "whistle" : "coin");
        break;
      case "finish": {
        effects.confetti(spot(event.seat));
        this.report({ type: "finish", seat: event.seat });
        if (event.seat === you) {
          playSound(orderOf(view.cars)[0] === you ? "win" : "bell");
          for (let i = 0; i < 3; i++) effects.confetti(spot(event.seat));
        }
        break;
      }
    }
  }

  /** Bị xe khác húc: chỉ server biết. Quệt rào thì `drive` đã báo rồi. */
  private feelBump(view: RacingView): void {
    const car = view.cars[this.options.you ?? -1];
    if (!car || car.scrape < 3 || Math.abs(car.lateral) > WALL - 0.3) return;
    this.jolt(Math.min(0.4, car.scrape / 25));
    playSound("crash", Math.min(0.5, car.scrape / 18));
  }

  private report(news: News): void {
    this.options.onReport({ ...news, id: ++this.reports });
  }

  private jolt(power: number): void {
    if (this.calm) return;
    this.shake = Math.min(1.2, this.shake + power);
    navigator.vibrate?.(Math.round(60 * power));
  }

  // --- Vòng vẽ ----------------------------------------------------------------------------

  private readonly loop = (now: number): void => {
    if (this.stopped) return;
    this.request = requestAnimationFrame(this.loop);
    const elapsedMs = Math.min(250, now - this.lastFrame);
    this.watchSpeed(now - this.lastFrame);
    this.lastFrame = now;
    const view = this.latest;
    if (!view) return;
    this.budget += elapsedMs;
    while (this.budget >= TICK_MS) {
      this.budget -= TICK_MS;
      this.step(view);
    }
    this.draw(view, now, elapsedMs);
  };

  /** Máy yếu: giảm độ nét trước, vẫn chậm thì bỏ bóng đổ. */
  private watchSpeed(frameMs: number): void {
    if (frameMs > 200) return;
    this.frames++;
    if (frameMs > SLOW_FRAME_MS) this.slowFrames++;
    if (this.frames < 50) return;
    const isSlow = this.slowFrames > this.frames * 0.5;
    this.frames = this.slowFrames = 0;
    if (!isSlow) return;
    if (this.pixelRatio > 0.85) {
      this.pixelRatio = Math.max(0.8, this.pixelRatio * 0.8);
      this.resize();
    } else {
      this.world.dropShadows();
    }
  }

  private step(view: RacingView): void {
    const { input, onMove } = this.options;
    const command = input.take();
    if (!this.predictor || !this.isPlaying || view.tick < 0) {
      this.hasWheel = false;
      return;
    }
    const isIdle = command.steer === 0 && command.gas === 0 && !command.drift && !command.use;
    if (!isIdle) this.hasWheel = true;
    else if (this.hasWheel && this.predictor.car && speedOf(this.predictor.car) < 0.5) {
      // Xe đã đứng im mà không ai bấm gì: thôi gửi, để phòng biết người chơi đi vắng.
      this.hasWheel = this.predictor.lag > 0;
    }
    if (this.hasWheel) this.drive(isIdle ? COASTING : command, view, onMove);
  }

  private drive(input: RaceInput, view: RacingView, send: (move: RacingMove) => void): void {
    const held = this.predictor!.car?.item;
    send(this.predictor!.step(input, view));
    const car = this.predictor!.car!;
    if (input.use && held === "turbo" && car.item === null) playSound("whoosh");
    if (car.scrape > 4) {
      this.jolt(Math.min(0.5, car.scrape / 30));
      playSound("crash", Math.min(0.6, car.scrape / 22));
      const { x, y, z } = this.karts[this.options.you!]!.group.position;
      this.world.effects.spark([x, y + 0.5, z], { color: "#ffd27a", spread: 6, vy: 3 }, 10);
    }
  }

  private draw(view: RacingView, now: number, elapsedMs: number): void {
    const { you } = this.options;
    const elapsed = elapsedMs / 1000;
    const seconds = now / 1000;
    const time = this.serverTick(now);
    const poses = view.cars.map((car, seat): Pose => {
      const isMine = seat === you && this.hasWheel && this.predictor?.car;
      const source: Car = isMine ? this.predictor.car! : car;
      const place = isMine
        ? this.predictor.place(this.budget / TICK_MS, elapsedMs)
        : this.ghosts[seat]!.place(view.tick < 0 ? view.tick : time, elapsedMs);
      return this.poseOf(source, place);
    });
    const { position: eye } = this.camera;
    const distances = poses.map(({ x, z }) => Math.hypot(x - eye.x, z - eye.z));
    const focus = you ?? orderOf(view.cars)[0]!;
    this.karts.forEach((kart, seat) => {
      kart.update(poses[seat]!, seconds, elapsed);
      kart.see(distances[seat]!, distances[focus]!);
    });
    this.trail(poses, elapsed);
    this.world.update(view, seconds, elapsed, Math.max(0, Math.min(6, time - view.tick)));

    this.moveCamera(view, poses[focus]!, seconds, elapsed, time);
    this.world.follow(poses[focus]!.x, poses[focus]!.y, poses[focus]!.z, this.camera);
    this.renderer.render(this.world.scene, this.camera);
    this.writeDials(view, poses, focus, now, time);
    this.makeNoise(view, poses[focus]!);
  }

  private poseOf(car: Car, { x, z, heading }: Place): Pose {
    const { track } = this.world;
    // Chỗ trên đường ứng với vị trí đang vẽ, không phải vị trí server báo.
    const along = ((x - car.x) * car.vx + (z - car.z) * car.vz) / Math.max(1, speedOf(car));
    const s = car.s + along;
    const y = heightAt(track, s);
    const slope = (heightAt(track, s + 1.5) - heightAt(track, s - 1.5)) / 3;

    const forward = car.vx * Math.sin(heading) + car.vz * Math.cos(heading);
    return {
      x,
      y,
      z,
      heading,
      pitch: Math.atan(slope * facing(track, s, heading)),
      speed: forward,
      steer: car.steer,
      drift: car.drift,
      level: driftLevel(car),
      isBoosted: car.boost > 0,
      spin: car.spin,
      isSlow: car.slow > 0,
      isShielded: car.shield > 0,
      isOffRoad: Math.abs(car.lateral) > HALF_ROAD,
    };
  }

  /** Khói, bụi, tia lửa và vệt lốp phía sau mỗi xe. */
  private trail(poses: Pose[], elapsed: number): void {
    const { effects, theme } = this.world;
    this.puffBudget += elapsed * 45;
    const count = Math.min(3, Math.floor(this.puffBudget));
    this.puffBudget -= count;
    poses.forEach((pose, seat) => {
      const [sin, cos] = [Math.sin(pose.heading), Math.cos(pose.heading)];
      const wheel = (side: number): [number, number, number] => [
        pose.x - sin * 1.15 + cos * side,
        pose.y + 0.08,
        pose.z - cos * 1.15 - sin * side,
      ];
      // Hạt khói to, đặt cao hơn mặt đường để không bị cắt mất nửa dưới.
      const smoke = (side: number): [number, number, number] => {
        const [x, y, z] = wheel(side);
        return [x, y + 0.45, z];
      };
      const isSkidding = (pose.drift !== 0 || pose.spin > 0) && !pose.isOffRoad;
      for (const side of [-1, 1]) {
        effects.mark(`${seat}${side}`, isSkidding ? wheel(side) : null, pose.heading);
      }
      for (let i = 0; i < count; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        if (isSkidding && Math.random() < 0.6) {
          effects.puff(smoke(side), {
            color: theme.isNight ? "#8d8fb8" : "#f3f1ee",
            alpha: 0.32,
            vy: 0.6,
          });
        }
        if (pose.isOffRoad && pose.speed > 5) {
          effects.puff(smoke(side), { color: theme.shoulder, alpha: 0.6, vy: 1.4, size: 0.5 });
        }
        if (pose.drift !== 0 && pose.level > 0) {
          const color = LEVEL_COLORS[pose.level]!;
          effects.spark(
            wheel(-pose.drift),
            {
              color,
              vx: -sin * 3,
              vy: 3.2,
              vz: -cos * 3,
              spread: 2.6,
              size: 0.34,
            },
            2,
          );
        }
        if (pose.isBoosted) {
          const at: [number, number, number] = [
            pose.x - sin * 2.4,
            pose.y + 0.8,
            pose.z - cos * 2.4,
          ];
          effects.spark(
            at,
            { color: "#ff8a2a", size: 0.8, gravity: -1, spread: 1.6, life: 0.3 },
            2,
          );
        }
        if (pose.isSlow) {
          const at: [number, number, number] = [pose.x, pose.y + 1.1, pose.z];
          effects.spark(at, { color: "#b9a2ff", spread: 4, size: 0.35, life: 0.25 });
        }
      }
    });
  }

  private moveCamera(
    view: RacingView,
    pose: Pose,
    seconds: number,
    elapsed: number,
    time: number,
  ): void {
    const { camera } = this;
    const isTall = camera.aspect < 0.95;
    this.yaw ??= pose.heading;
    this.yaw += wrapAngle(pose.heading - this.yaw) * (1 - Math.exp(-7.5 * elapsed));
    const rush = Math.max(0, Math.min(1, (pose.speed - 24) / 21));
    let [turn, back, up, lookAhead] = [0, isTall ? 8.6 : 7.1, isTall ? 4.5 : 3.35, 7];

    const tick = view.tick < 0 ? Math.min(0, time) : view.tick;
    if (tick < INTRO_TICKS - COUNTDOWN) {
      // Bay vòng quanh vạch xuất phát rồi hạ xuống sau xe.
      const part = Math.min(1, Math.max(0, (tick + COUNTDOWN) / INTRO_TICKS));
      const ease = 1 - (1 - part) ** 3;
      turn = (1 - ease) * 2.7;
      back += (1 - ease) * 17;
      up += (1 - ease) * 9;
      lookAhead *= ease;
    } else if (view.cars[this.options.you ?? 0]?.finishedAt != null || view.overAt !== null) {
      turn = 2.5 + Math.sin(seconds * 0.35) * 0.7;
      back = 7.4;
      up = 2.6;
      lookAhead = 0;
    }
    const yaw = this.yaw + turn;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    this.eye.set(pose.x - sin * back, pose.y + up, pose.z - cos * back);
    const isJump = camera.position.distanceTo(this.eye) > 40;
    if (isJump) camera.position.copy(this.eye);
    else {
      // Độ cao đi theo từ từ cho êm; còn trước sau thì bám sát xe.
      camera.position.x = this.eye.x;
      camera.position.z = this.eye.z;
      camera.position.y += (this.eye.y - camera.position.y) * (1 - Math.exp(-9 * elapsed));
    }
    this.shake *= Math.exp(-5.5 * elapsed);
    const tremble = this.calm ? 0 : this.shake * 0.45 + (pose.isBoosted ? 0.035 : 0);
    camera.position.x += Math.sin(seconds * 71) * tremble;
    camera.position.y += Math.sin(seconds * 83) * tremble;
    const [fx, fz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    camera.lookAt(pose.x + fx * lookAhead, pose.y + (isTall ? 1.5 : 1.35), pose.z + fz * lookAhead);
    const wanted = (isTall ? 74 : 61) + rush * (this.calm ? 4 : 15);
    this.fov += (wanted - this.fov) * (1 - Math.exp(-5 * elapsed));
    if (Math.abs(this.fov - camera.fov) > 0.05) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }
  }

  private writeDials(
    view: RacingView,
    poses: Pose[],
    focus: number,
    now: number,
    time: number,
  ): void {
    const { dials } = this.options;
    const pose = poses[focus]!;
    const car =
      (focus === this.options.you && this.hasWheel && this.predictor?.car) || view.cars[focus]!;
    if (dials.speed)
      dials.speed.textContent = String(Math.round(Math.abs(pose.speed) * DIAL_SCALE));
    if (dials.clock) {
      const stopped = view.cars[focus]!.finishedAt ?? view.overAt;
      const ticks = Math.max(0, stopped ?? (view.tick < 0 ? 0 : time));
      const total = ticks / 20;
      const minutes = Math.floor(total / 60);
      dials.clock.textContent = `${minutes}:${(total % 60).toFixed(1).padStart(4, "0")}`;
    }
    if (dials.charge) {
      const level = driftLevel(car);
      dials.charge.style.setProperty("--charge", String(Math.min(1, car.charge / 50)));
      dials.charge.dataset.level = car.drift === 0 ? "" : String(level);
    }
    if (dials.rush) {
      const rush = pose.isBoosted ? 1 : car.draft ? 0.45 : 0;
      dials.rush.style.opacity = this.calm ? "0" : String(rush);
    }
    poses.forEach(({ x, z }, seat) =>
      dials.dots[seat]?.setAttribute("transform", `translate(${-x} ${-z})`),
    );
    this.warnWrongWay(view, pose, car, now);

    const spot = new Vector3();
    poses.forEach(({ x, y, z }, seat) => {
      const anchor = dials.anchors[seat];
      if (!anchor) return;
      spot.set(x, y + 1.4, z).project(this.camera);
      const isAhead = spot.z < 1;
      // Xe ở sau lưng máy quay thì để thẻ ở mép dưới, đồ ném vẫn có chỗ mà rơi.
      const left = isAhead ? Math.max(4, Math.min(96, 50 + spot.x * 50)) : 50;
      const top = isAhead ? Math.max(6, Math.min(94, 50 - spot.y * 50)) : 96;
      anchor.style.left = `${left}%`;
      anchor.style.top = `${top}%`;
    });
  }

  private warnWrongWay(view: RacingView, pose: Pose, car: Car, now: number): void {
    const element = this.options.dials.wrongWay;
    if (!element) return;
    const { track } = this.world;
    const isWrong =
      this.isPlaying &&
      view.tick > 0 &&
      car.spin === 0 &&
      pose.speed > 3 &&
      facing(track, car.s, pose.heading) < -0.35;
    this.wrongSince = isWrong ? (this.wrongSince ?? now) : null;
    element.hidden = this.wrongSince === null || now - this.wrongSince < 700;
  }

  private makeNoise(view: RacingView, pose: Pose): void {
    const isOn = view.tick > -60 && this.overSince === null && this.options.you !== null;
    this.sound.set({
      volume: isOn ? 1 : 0,
      speed: Math.abs(pose.speed) / 45,
      skid: pose.drift !== 0 && !pose.isOffRoad ? 1 : 0,
    });
    if (pose.level > this.levelShown && pose.drift !== 0)
      playSound("charge", 0.4 + pose.level * 0.2);
    this.levelShown = pose.drift === 0 ? 0 : pose.level;
    if (pose.isBoosted && !this.wasBoosted && isOn) playSound("boost");
    this.wasBoosted = pose.isBoosted;
  }
}

/** Xe đang hướng xuôi (1) hay ngược (-1) chiều đường. */
function facing(track: ReturnType<typeof trackOf>, s: number, heading: number): number {
  const index = ((Math.round(s / track.step) % track.count) + track.count) % track.count;
  return Math.sin(heading) * track.tx[index]! + Math.cos(heading) * track.tz[index]!;
}
