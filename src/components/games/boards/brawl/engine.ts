import { ENERGY_MAX, type Fighter } from "@/games/brawl/fighter";
import {
  TICK_MS,
  type BrawlEvent,
  type BrawlMove,
  type BrawlView,
  type Fireball,
} from "@/games/brawl/logic";
import { isAttack } from "@/games/brawl/moves";
import { playSound } from "../../sound";
import { Effects } from "../bomber/effects";
import { ServerClock } from "../server-clock";
import type { LiveFeed } from "../types";
import type { BrawlInput } from "./controls";
import { Predictor, between } from "./predictor";
import { Puppet, type Actor } from "./puppet";
import { BURST_MS, Renderer, type Burst, type Camera } from "./renderer";

export type Combo = { id: number; seat: number; count: number };
export type EngineOptions = {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  live: LiveFeed;
  input: BrawlInput;
  you: number | null;
  /** Chữ trên đầu từng người. */
  tags: string[];
  colors: string[];
  labels: { broken: string };
  anchors: (HTMLElement | null)[];
  onMove: (move: BrawlMove) => void;
  onFrame: (view: BrawlView) => void;
  onCombo: (combo: Combo) => void;
};

const SLOW_FRAME_MS = 24;
const DIM_MS = 620;
const CONFETTI = ["#ffd23e", "#ff5d6c", "#5ad1ff", "#7ee081", "#ffffff"];

/** Nối khung hình từ server, lệnh của người chơi, hiệu ứng và tiếng thành một vòng vẽ. */
export class BrawlEngine {
  private readonly world: Effects;
  private readonly air: Effects;
  private readonly clock = new ServerClock(TICK_MS);
  private readonly predictor = new Predictor();
  private readonly renderer: Renderer;
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly unlisten: () => void;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private puppets: Puppet[] = [];
  private cast = "";
  private latest: BrawlView;
  private previous: BrawlView;
  private lastEvent = 0;
  private bursts: Burst[] = [];
  private actions: string[] = [];
  private front = 0;
  private camera: Camera | null = null;
  private holdUntil = 0;
  private dim = { from: -Infinity, seat: 0 };
  private stopped = false;
  private request = 0;
  private lastFrame = performance.now();
  private budget = 0;
  private nextConfetti = 0;
  private sharpness = 1;
  private frames = 0;
  private slowFrames = 0;

  constructor(private readonly options: EngineOptions) {
    const { stage, canvas, live, input } = options;
    this.world = new Effects(this.calm);
    this.air = new Effects(this.calm);
    this.latest = this.previous = live.latest() as BrawlView;
    this.lastEvent = Math.max(0, ...this.latest.events.map(({ id }) => id));
    this.renderer = new Renderer(canvas, this.latest.stage);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    this.unlisten = input.listen(() => this.isPlaying);
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as BrawlView));
    this.receive(this.latest);
    input.touch();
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

  /** Đang có võ sĩ để điều khiển: ngoài lúc này phím trả về cho trang. */
  private get isPlaying(): boolean {
    const { phase } = this.latest;
    return this.options.you !== null && phase !== "pick" && phase !== "over";
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.options.stage;
    if (clientWidth > 0 && clientHeight > 0) {
      this.renderer.resize(clientWidth, clientHeight, this.sharpness);
    }
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: BrawlView): void {
    if (this.stopped) return;
    const now = performance.now();
    const before = this.latest;
    const { you, input, onFrame } = this.options;
    const isNew = view.tick < before.tick;
    if (isNew) {
      this.clock.reset();
      this.predictor.reset();
      this.world.clear();
      this.air.clear();
      this.bursts = [];
      this.camera = null;
      this.lastEvent = 0;
    }
    this.previous = isNew ? view : before;
    this.latest = view;
    this.clock.sync(view.tick, now);
    const cast = view.picks.join();
    if (cast !== this.cast) {
      this.cast = cast;
      const [a, b] = view.fighters;
      this.puppets = view.fighters.map(
        ({ id }, seat) => new Puppet(id, seat === 1 && a!.id === b!.id),
      );
    }
    if (you !== null) this.predictor.receive(view, you);
    if (view.phase === "intro" && before.phase !== "intro") {
      this.world.clear();
      this.camera = null;
      input.touch();
      playSound("bell", 0.8);
    }
    if (view.phase === "fight" && before.phase === "intro") playSound("go");
    if (view.phase === "fight") {
      const left = view.clock;
      if (left > 0 && left <= 100 && left % 20 === 0) playSound("beep", 0.7);
    }
    for (const event of view.events) {
      if (event.id <= this.lastEvent) continue;
      this.lastEvent = event.id;
      this.react(event, now);
    }
    onFrame(view);
  }

  private react(event: BrawlEvent, now: number): void {
    const { world, puppets } = this;
    const { you, labels, onCombo } = this.options;
    if (event.type === "hit") {
      const { by, seat, x, y, damage, combo, isBlocked, isHeavy } = event;
      const { glow } = puppets[by]!;
      const isMine = seat === you;
      this.front = by;
      if (isBlocked) {
        world.sparks(x, -y, "#bff3ff", 9, 260);
        world.ring(x, -y, 46, "#bff3ff", 0.25);
        world.shake(0.12);
        playSound("clank", 0.45);
        this.hold(now, 35);
        return;
      }
      puppets[seat]!.jolt(now);
      const size = 26 + damage * 2.3;
      this.bursts.push({ x, y, at: now, size, color: glow, turn: Math.random() * 6 });
      world.sparks(x, -y, glow, 6 + damage, 300 + damage * 12);
      if (isHeavy) world.ring(x, -y, 60 + damage * 3, "#ffffff", 0.35);
      world.shake(Math.min(0.75, 0.14 + damage * 0.022));
      this.hold(now, isHeavy ? 85 : 45);
      playSound(isHeavy ? "thud" : "slap", isHeavy ? 1 : 0.8);
      if (damage >= 20) playSound("explode", 0.6);
      if (isMine) navigator.vibrate?.(isHeavy ? 60 : 25);
      if (combo >= 2) onCombo({ id: event.id, seat: by, count: combo });
    } else if (event.type === "break") {
      const { x, y } = puppets[event.seat]!;
      world.label(x, -y - 175, labels.broken, undefined);
      world.sparks(x, -y - 90, "#bff3ff", 26, 460);
      world.shake(0.5);
      playSound("crash", 0.7);
    } else if (event.type === "clash") {
      world.boom(event.x, -event.y, false);
      playSound("explode", 0.5);
    } else if (event.type === "super") {
      this.dim = { from: now, seat: event.seat };
      this.front = event.seat;
      playSound("charge");
      playSound("shout", 0.6);
    } else {
      this.hold(now, 170);
      world.shake(0.7);
      playSound(event.byTime ? "whistle" : "crash", 0.8);
      playSound("bell", 0.7);
    }
  }

  /** Khựng lại một thoáng lúc trúng đòn cho cú đánh có sức nặng. */
  private hold(now: number, ms: number): void {
    if (!this.calm) this.holdUntil = Math.max(this.holdUntil, now + ms);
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
      this.step();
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

  private step(): void {
    const { you, input, onMove } = this.options;
    if (you === null || !this.isPlaying) return;
    const control = input.take();
    if (control) onMove(this.predictor.drive(control, this.latest, you));
    else this.predictor.letGo();
  }

  /** Võ sĩ lúc này: của mình thì đoán trước, của người khác thì đi giữa hai khung vừa nhận. */
  private fighterAt(seat: number, now: number): Fighter {
    if (seat === this.options.you && this.predictor.isDriven) {
      return this.predictor.shape(Math.min(1, this.budget / TICK_MS));
    }
    const alpha = Math.max(0, Math.min(1, this.clock.at(now) - this.latest.tick));
    return between(this.previous.fighters[seat]!, this.latest.fighters[seat]!, alpha);
  }

  private draw(now: number, elapsedMs: number): void {
    const { latest: view, puppets, renderer } = this;
    const moving = now < this.holdUntil ? 0 : elapsedMs;
    const actors = view.fighters.map((_, seat): Actor => {
      const fighter = this.fighterAt(seat, now);
      return { ...fighter, isDead: fighter.hp <= 0 };
    });
    actors.forEach((actor, seat) => {
      puppets[seat]!.update(actor, now, moving);
      this.watchAction(actor, seat);
    });

    const seconds = elapsedMs / 1000;
    this.world.update(seconds);
    this.air.update(seconds);
    if (view.phase === "over" && now > this.nextConfetti) {
      this.nextConfetti = now + 90;
      this.air.confetti(renderer.width, CONFETTI);
    }
    this.bursts = this.bursts.filter(({ at }) => now - at < BURST_MS);
    const since = (now - this.dim.from) / DIM_MS;
    const camera = this.follow(elapsedMs);
    renderer.draw(
      {
        now,
        camera,
        puppets,
        actors,
        front: this.front,
        charged: view.fighters.map(({ energy, hp }) => energy >= ENERGY_MAX && hp > 0),
        fireballs: this.fireballsAt(now),
        bursts: this.bursts,
        dim: since >= 1 ? 0 : Math.min(1, since * 8, (1 - since) * 3),
        dimSeat: this.dim.seat,
        tags: this.options.tags.map((text, seat) => ({ text, color: this.options.colors[seat]! })),
      },
      this.world,
      this.air,
    );
    puppets.forEach(({ x, y }, seat) => {
      const anchor = this.options.anchors[seat];
      if (!anchor) return;
      const [px, py] = renderer.toScreen(camera, x, y + 130);
      anchor.style.transform = `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px)`;
    });
  }

  private fireballsAt(now: number): Fireball[] {
    const ahead = Math.max(0, Math.min(1.5, this.clock.at(now) - this.latest.tick));
    return this.latest.fireballs.map((ball) => ({ ...ball, x: ball.x + ball.vx * (ahead - 1) }));
  }

  /** Tiếng và bụi khi vừa đổi động tác. */
  private watchAction({ action, x, y, face, id }: Actor, seat: number): void {
    const before = this.actions[seat];
    if (action === before) return;
    this.actions[seat] = action;
    if (before === undefined) return;
    const { world } = this;
    if (isAttack(action)) {
      this.front = seat;
      const isBig = action === "special" || action === "super";
      playSound(isBig && id === "tiger" ? "growl" : "whoosh", isBig ? 0.8 : 0.35);
      if (isBig && id === "dragon") playSound("fire", 0.7);
    } else if (action === "jump") {
      world.smoke(x, -2, "#ffffff", 3, 9);
      playSound("pop", 0.3);
    } else if (action === "dash" || action === "backdash") {
      world.smoke(x - face * 20, -4, "#ffffff", 4, 11);
      playSound("whoosh", 0.35);
    } else if (action === "land") {
      world.smoke(x, -2, "#ffffff", 4, 9);
    } else if (action === "down") {
      world.smoke(x, -y - 4, "#ffffff", 7, 15);
      world.shake(0.28);
      playSound("thud", 0.7);
    }
  }

  /** Ôm trọn hai người, gần thì phóng to; hạ gục thì lia vào người vừa ngã. */
  private follow(elapsedMs: number): Camera {
    const { width, height, groundAt } = this.renderer;
    const [a, b] = this.puppets as [Puppet, Puppet];
    const { phase, tick, since, fighters } = this.latest;
    const isTall = height > width;
    const [least, margin] = isTall ? [440, 210] : [640, 400];
    const fallen = fighters.findIndex(({ hp }) => hp <= 0);
    const isClose = phase === "ko" && fallen >= 0 && tick - since < 24 && !this.calm;
    const span = isClose
      ? least * 0.78
      : Math.max(least, Math.min(1_240, Math.abs(a.x - b.x) + margin));
    const scale = Math.min(width / span, groundAt / (isTall ? 340 : 290));
    const half = width / scale / 2;
    const middle = isClose
      ? this.puppets[fallen]!.x * 0.7 + ((a.x + b.x) / 2) * 0.3
      : (a.x + b.x) / 2;
    const room = Math.max(0, 720 - half);
    const target: Camera = {
      x: Math.max(-room, Math.min(room, middle)),
      y: Math.max(0, Math.max(a.y, b.y) - 70) * 0.4,
      scale,
    };
    if (!this.camera) return (this.camera = target);
    const pull = 1 - Math.exp(-elapsedMs / 130);
    const zoom = 1 - Math.exp(-elapsedMs / (isClose ? 110 : 260));
    const old = this.camera;
    this.camera = {
      x: old.x + (target.x - old.x) * pull,
      y: old.y + (target.y - old.y) * pull,
      scale: old.scale + (target.scale - old.scale) * zoom,
    };
    return this.camera;
  }
}
