import { canBoost, radiusOf } from "@/games/snake/body";
import type { SnakeMove, SnakeView } from "@/games/snake/game";
import { TICK_MS, shrinkStart, type EffectKind, type SnakeEvent } from "@/games/snake/logic";
import { readFood } from "@/games/snake/wire";
import { playSound } from "../../sound";
import { Effects } from "../bomber/effects";
import { ServerClock } from "../server-clock";
import type { LiveFeed } from "../types";
import type { SnakeInput } from "./controls";
import { Crawler, headOf } from "./crawler";
import { orderOf } from "./hud";
import {
  GULP_MS,
  Renderer,
  type Actor,
  type Camera,
  type Gulp,
  type Morsel,
  type Scene,
} from "./renderer";
import { ITEM_LOOKS, THEMES } from "./sprites";

export type Report = Extract<SnakeEvent, { type: "death" }>;
export type EngineOptions = {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  map: HTMLCanvasElement;
  live: LiveFeed;
  input: SnakeInput;
  you: number | null;
  names: string[];
  colors: string[];
  itemLabels: Record<EffectKind | "apple", string>;
  /** Thẻ trong suốt đi theo từng con rắn, để đồ bị ném trúng đúng người. */
  anchors: (HTMLElement | null)[];
  onMove: (move: SnakeMove) => void;
  onFrame: (view: SnakeView) => void;
  onDeath: (report: Report) => void;
};

const SLOW_FRAME_MS = 24;
const MAP_EVERY_MS = 100;

/** Nối khung hình từ server, lệnh lái, hiệu ứng và tiếng thành một vòng vẽ. */
export class SnakeEngine {
  private readonly world: Effects;
  private readonly air: Effects;
  private readonly clock = new ServerClock(TICK_MS);
  private readonly renderer: Renderer;
  private readonly crawlers: Crawler[];
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly unlisten: () => void;
  private latest: SnakeView | null = null;
  private food = new Map<string, Morsel>();
  private gulps: Gulp[] = [];
  private lastEvent = 0;
  private camera: Camera | null = null;
  private stopped = false;
  private request = 0;
  private lastFrame = performance.now();
  private budget = 0;
  private nextMap = 0;
  private nextBite = 0;
  private nextConfetti = 0;
  private wasBoosting = false;
  private sharpness = 1;
  private frames = 0;
  private slowFrames = 0;

  constructor(private readonly options: EngineOptions) {
    const { stage, canvas, map, live, input, you, names, colors } = options;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.world = new Effects(calm);
    this.air = new Effects(calm);
    const current = live.latest() as SnakeView;
    this.crawlers = current.snakes.map(() => new Crawler());
    this.renderer = new Renderer(canvas, map, current.field, colors, names, you);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    this.unlisten = input.listen(
      stage,
      () => this.isPlaying,
      () => this.headOnScreen(),
    );
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as SnakeView));
    this.receive(current);
    this.request = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.unlisten();
    this.watcher.disconnect();
    this.options.input.release();
  }

  /** Đang có con rắn để lái: ngoài lúc này chuột và phím trả về cho trang. */
  get isPlaying(): boolean {
    const { latest } = this;
    const { you } = this.options;
    return latest !== null && you !== null && latest.overAt === null;
  }

  private get isAlive(): boolean {
    const view = this.latest!;
    return this.isPlaying && view.tick >= 0 && view.snakes[this.options.you!]!.respawnAt === null;
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.options.stage;
    if (clientWidth > 0 && clientHeight > 0) {
      this.renderer.resize(clientWidth, clientHeight, this.sharpness);
    }
  }

  private headOnScreen(): { x: number; y: number } {
    const { width, height } = this.renderer;
    const mine = this.options.you === null ? null : this.shown.get(this.options.you);
    if (!mine || !this.camera) return { x: width / 2, y: height / 2 };
    const [x, y] = this.renderer.toScreen(this.camera, mine.x, mine.y);
    return { x, y };
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: SnakeView): void {
    if (this.stopped || view.snakes.length !== this.crawlers.length) return;
    const now = performance.now();
    const before = this.latest;
    const { you, input } = this.options;
    const isNew = !before || view.tick < before.tick;
    if (isNew) {
      this.clock.reset();
      this.crawlers.forEach((crawler) => crawler.reset());
      this.world.clear();
      this.air.clear();
      this.food.clear();
      this.gulps = [];
      this.camera = null;
      this.lastEvent = Math.max(0, ...view.events.map(({ id }) => id));
    }
    this.latest = view;
    const time = this.serverTick(now);
    this.clock.sync(view.tick, now);
    const alpha = this.budget / TICK_MS;
    view.snakes.forEach((snake, seat) => {
      const crawler = this.crawlers[seat]!;
      const rises = before?.snakes[seat]?.respawnAt != null && snake.respawnAt === null;
      if (rises || snake.respawnAt !== null) crawler.reset();
      crawler.receive(snake, view.tick, seat === you ? time : this.serverTick(now), alpha);
      if (seat === you && (isNew || rises)) input.face(headOf(snake).heading);
      if (rises) this.appear(seat, view);
    });
    this.syncFood(view, now, isNew);
    if (!isNew) {
      this.announce(before, view);
      for (const event of view.events) {
        if (event.id <= this.lastEvent) continue;
        this.lastEvent = event.id;
        this.react(event);
      }
    }
    if (view.tick < 0) input.touch();
    this.options.onFrame(view);
  }

  /** Nhịp của server lúc này, cộng độ trễ của mình: mọi con được vẽ ở cùng một thời điểm. */
  private serverTick(now: number): number {
    const mine = this.options.you === null ? undefined : this.crawlers[this.options.you];
    if (this.latest!.tick <= 0 || this.latest!.overAt !== null) return this.latest!.tick;
    return this.clock.at(now) + (mine?.isDriven ? mine.lag : 0);
  }

  private syncFood(view: SnakeView, now: number, isNew: boolean): void {
    const next = readFood(view.food);
    for (const [key, piece] of this.food) {
      if (next.has(key)) continue;
      this.food.delete(key);
      this.swallow(piece, view, now);
    }
    for (const [key, piece] of next) {
      if (this.food.has(key)) continue;
      const phase = (piece.x * 7 + piece.y * 13) % 6;
      this.food.set(key, { ...piece, bornAt: isNew ? 0 : now, phase });
    }
  }

  /** Viên mồi vừa biến mất: con rắn gần nhất đã ăn, cho nó bay vào miệng. */
  private swallow(piece: Morsel, view: SnakeView, now: number): void {
    let [eater, nearest] = [-1, 190];
    view.snakes.forEach((snake, seat) => {
      if (snake.respawnAt !== null) return;
      const { x, y } = headOf(snake);
      const far = Math.hypot(piece.x - x, piece.y - y);
      if (far < nearest) [eater, nearest] = [seat, far];
    });
    if (eater < 0) return;
    const { x, y, value: size, color } = piece;
    this.gulps.push({ x, y, seat: eater, size, color, at: now });
    if (eater !== this.options.you || now < this.nextBite) return;
    this.nextBite = now + 75;
    playSound("pop", 0.3 + Math.min(0.35, size * 0.05));
  }

  private announce(before: SnakeView, view: SnakeView): void {
    const passed = (tick: number) => before.tick < tick && view.tick >= tick;
    if (passed(-60) || passed(-40) || passed(-20)) playSound("beep");
    if (passed(0)) playSound("go");
    if (passed(shrinkStart(view))) playSound("whistle");
    for (let left = 1; left <= 5; left++) {
      if (passed(view.endAt - left * 20)) playSound("beep", 0.7);
    }
  }

  private appear(seat: number, view: SnakeView): void {
    const { x, y } = headOf(view.snakes[seat]!);
    this.world.ring(x, y, 120, this.options.colors[seat]!, 0.6);
    if (seat === this.options.you) playSound("whoosh", 0.6);
  }

  private react(event: SnakeEvent): void {
    const { you, colors, itemLabels, onDeath } = this.options;
    const shape = this.shown.get(event.seat);
    if (event.type === "item") {
      if (!shape) return;
      const { color } = ITEM_LOOKS[event.kind];
      this.world.sparks(shape.x, shape.y, color, 16, 300);
      this.world.ring(shape.x, shape.y, 90, color);
      if (event.seat !== you) return;
      this.world.label(shape.x, shape.y - 40, itemLabels[event.kind], undefined);
      playSound(event.kind === "apple" ? "bite" : event.kind === "ghost" ? "shield" : "pickup");
      return;
    }
    onDeath(event);
    const isMine = event.seat === you;
    if (shape) {
      const color = colors[event.seat]!;
      const { path } = shape;
      const step = Math.max(2, Math.floor(path.length / 24) * 2);
      for (let i = 0; i < path.length; i += step) {
        this.world.sparks(path[i]!, path[i + 1]!, color, 5, 240);
        this.world.smoke(path[i]!, path[i + 1]!, "#ffffff", 1, radiusOf(shape.mass) * 1.2);
      }
      this.world.ring(shape.x, shape.y, 150, "#ffffff");
    }
    if (isMine) {
      this.world.shake(0.75);
      navigator.vibrate?.(120);
      playSound("crash", 0.8);
      playSound("lose", 0.5);
    } else if (event.by === you && you !== null) {
      this.world.shake(0.3);
      navigator.vibrate?.(30);
      playSound("coin");
      playSound("splat", 0.6);
    } else if (shape && this.camera) {
      const far = Math.hypot(shape.x - this.camera.x, shape.y - this.camera.y);
      if (far < 700) playSound("splat", 0.35);
    }
  }

  // --- Vòng vẽ ----------------------------------------------------------------------------

  private readonly loop = (now: number): void => {
    if (this.stopped) return;
    this.request = requestAnimationFrame(this.loop);
    const elapsedMs = Math.min(250, now - this.lastFrame);
    this.watchSpeed(now - this.lastFrame);
    this.lastFrame = now;
    this.budget += elapsedMs;
    while (this.budget >= TICK_MS) {
      this.budget -= TICK_MS;
      this.step(now);
    }
    this.draw(now, elapsedMs);
  };

  /** Máy yếu thì giảm độ nét. */
  private watchSpeed(frameMs: number): void {
    if (frameMs > 200) return;
    this.frames++;
    if (frameMs > SLOW_FRAME_MS) this.slowFrames++;
    if (this.frames < 60) return;
    const isSlow = this.slowFrames > this.frames * 0.5;
    this.frames = this.slowFrames = 0;
    if (!isSlow || this.sharpness < 0.55) return;
    this.sharpness *= 0.8;
    this.resize();
  }

  private step(now: number): void {
    const { you, input, onMove } = this.options;
    if (you === null) return;
    const crawler = this.crawlers[you]!;
    const steer = this.isAlive ? input.take() : null;
    if (!steer) {
      if (crawler.isDriven && this.isAlive) crawler.letGo(this.serverTick(now), 0);
      this.wasBoosting = false;
      return;
    }
    const { mass } = this.latest!.snakes[you]!;
    const boost = steer.boost && canBoost(mass);
    if (boost && !this.wasBoosting) playSound("boost", 0.5);
    this.wasBoosting = boost;
    onMove(crawler.drive({ ...steer, boost }, this.serverTick(now)));
  }

  /** Hình các con rắn ở khung vẽ gần nhất. */
  private shown = new Map<number, Actor>();

  private draw(now: number, elapsedMs: number): void {
    const view = this.latest!;
    const { you, input, anchors } = this.options;
    const alpha = Math.min(1, this.budget / TICK_MS);
    const time = this.serverTick(now);
    const order = orderOf(view);
    const actors = view.snakes.flatMap((snake, seat): Actor[] => {
      if (snake.respawnAt !== null) return [];
      const shape = this.crawlers[seat]!.shape(time, view.tick <= 0 ? 0 : alpha, elapsedMs);
      const aim = seat === you ? shape.heading : snake.at[3] / 1000;
      const { effects, boost } = snake;
      return [
        { ...shape, seat, aim, effects, boost, isLeader: seat === order[0] && view.tick > 0 },
      ];
    });
    for (const actor of actors) {
      if (actor.boost && Math.random() < elapsedMs / 45) {
        const { path } = actor;
        this.world.smoke(path.at(-2)!, path.at(-1)!, "#ffffff", 1, 9);
      }
    }
    this.shown = new Map(actors.map((actor) => [actor.seat, actor]));

    const seconds = elapsedMs / 1000;
    this.world.update(seconds);
    this.air.update(seconds);
    if (view.overAt !== null && now > this.nextConfetti) {
      this.nextConfetti = now + 90;
      this.air.confetti(this.renderer.width, THEMES[view.field].food);
    }
    this.gulps = this.gulps.filter(({ at }) => now - at < GULP_MS);
    const scene: Scene = {
      now,
      camera: this.follow(view, order, elapsedMs),
      radius: view.radius,
      isShrinking: view.overAt === null && view.tick >= shrinkStart(view),
      actors,
      food: this.food.values(),
      gulps: this.gulps,
      items: view.items,
    };
    this.renderer.draw(scene, this.world, this.air);
    if (input.stick && this.isAlive) this.renderer.drawStick(input.stick, input.isBoosting);
    if (now >= this.nextMap) {
      this.nextMap = now + MAP_EVERY_MS;
      this.renderer.drawMap(scene, view.fullRadius);
    }
    for (const { seat, x, y } of actors) {
      const anchor = anchors[seat];
      if (!anchor) continue;
      const { width, height } = this.renderer;
      const [sx, sy] = this.renderer.toScreen(scene.camera, x, y);
      const [px, py] = [
        Math.max(24, Math.min(width - 24, sx)),
        Math.max(24, Math.min(height - 24, sy)),
      ];
      anchor.style.transform = `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px)`;
    }
  }

  /** Bám theo rắn của mình; khán giả và lúc hết giờ thì bám con đang dẫn đầu. */
  private follow(view: SnakeView, order: number[], elapsedMs: number): Camera {
    const { width, height } = this.renderer;
    const { you } = this.options;
    const seat = you === null || view.overAt !== null ? order[0]! : you;
    const target = this.shown.get(seat);
    const radius = radiusOf(target?.mass ?? view.snakes[seat]!.mass);
    const span = 720 + (radius - 13) * 20;
    const scale = Math.sqrt(width * height) / span;
    if (!this.camera) {
      const { x, y } = target ?? headOf(view.snakes[seat]!);
      this.camera = { x, y, scale };
      return this.camera;
    }
    const old = this.camera;
    // Đang bị hạ thì đứng yên nhìn chỗ vừa chết.
    const { x, y } = target ?? old;
    const far = Math.hypot(x - old.x, y - old.y);
    // Theo sát rắn đang lái; đổi mục tiêu hay sống lại ở xa thì lướt tới.
    const pull = far > 90 ? 1 - Math.exp(-elapsedMs / 140) : 1 - Math.exp(-elapsedMs / 45);
    const zoom = 1 - Math.exp(-elapsedMs / 500);
    this.camera = {
      x: old.x + (x - old.x) * pull,
      y: old.y + (y - old.y) * pull,
      scale: old.scale + (scale - old.scale) * zoom,
    };
    return this.camera;
  }
}
