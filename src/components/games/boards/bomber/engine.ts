import type { BomberMove, BomberView } from "@/games/bomber/game";
import {
  FUSE_TICKS,
  SKY,
  TICK_MS,
  blastCells,
  cellOf,
  type Dir,
  type ItemKind,
} from "@/games/bomber/logic";
import { playSound } from "../../sound";
import type { LiveFeed } from "../types";
import type { BomberInput } from "./controls";
import { Effects } from "./effects";
import { Predictor } from "./predictor";
import { Renderer, SCORCH_TICKS, cellCenter, toX, toY, type Actor } from "./renderer";
import { HEIGHT, ITEM_COLORS, THEMES, WIDTH } from "./sprites";
import { Timeline, eventsBetween, pointOf, type BomberEvent } from "./timeline";

export type Death = { victim: number; killer: number | null; fromSky: boolean; id: number };

export type EngineOptions = {
  canvas: HTMLCanvasElement;
  live: LiveFeed;
  input: BomberInput;
  you: number | null;
  names: string[];
  colors: string[];
  itemLabels: Record<ItemKind, string>;
  /** Thẻ trong suốt đi theo từng nhân vật, để đồ bị ném trúng đúng người. */
  anchors: (HTMLElement | null)[];
  onMove: (move: BomberMove) => void;
  onFrame: (view: BomberView) => void;
  onDeath: (death: Death) => void;
};

/** Nối khung hình từ server, phím bấm, hiệu ứng và tiếng thành một vòng vẽ. */
export class BomberEngine {
  private readonly effects = new Effects(matchMedia("(prefers-reduced-motion: reduce)").matches);
  private readonly timeline = new Timeline();
  private readonly renderer: Renderer;
  private readonly predictor: Predictor | null;
  private readonly unsubscribe: () => void;
  private scorches: { cell: number; at: number }[] = [];
  private stopped = false;
  private request = 0;
  private lastFrame = performance.now();
  private budget = 0;
  private heading: { dir: Dir; moving: boolean } | null = null;
  private deaths = 0;
  private nextConfetti = 0;
  private over: number | null = null;

  constructor(private readonly options: EngineOptions) {
    const { canvas, colors, live, you } = options;
    this.renderer = new Renderer(canvas, colors, [], this.effects);
    this.predictor = you === null ? null : new Predictor(you);
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as BomberView));
    const current = live.latest() as BomberView | null;
    if (current) this.receive(current);
    this.request = requestAnimationFrame(this.loop);
  }

  setFace(seat: number, face: CanvasImageSource): void {
    this.renderer.setFace(seat, face);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
  }

  /** Đang điều khiển được nhân vật: ngoài lúc này phím bấm trả về cho trang. */
  get isPlaying(): boolean {
    const view = this.timeline.latest;
    const { you } = this.options;
    return view !== null && you !== null && view.overAt === null && view.players[you]!.alive;
  }

  private receive(view: BomberView): void {
    if (this.stopped) return;
    const before = this.timeline.latest;
    const isNew = !before || view.tick < before.tick || view.arena !== before.arena;
    if (isNew) {
      this.timeline.clear();
      this.effects.clear();
      this.scorches = [];
      this.predictor?.reset();
      this.heading = null;
    } else {
      for (const event of eventsBetween(before, view)) this.react(event, view);
      this.announce(before, view);
    }
    this.timeline.push(view, performance.now());
    this.predictor?.receive(view);
    this.options.onFrame(view);
  }

  private announce(before: BomberView, view: BomberView): void {
    const passed = (tick: number) => before.tick < tick && view.tick >= tick;
    if (passed(-60) || passed(-40) || passed(-20)) playSound("beep");
    if (passed(0)) playSound("go");
    if (passed(view.shrinkAt - 20)) playSound("whistle");
  }

  private react(event: BomberEvent, view: BomberView): void {
    const { effects } = this;
    const { you, colors, itemLabels } = this.options;
    const chips = THEMES[view.arena].chips;
    const { dust } = THEMES[view.arena];
    const above = (seat: number): [number, number] => {
      const { x, y } = view.players[seat]!;
      return [toX(x), toY(y)];
    };
    switch (event.type) {
      case "blast": {
        const { blast } = event;
        const [x, y] = cellCenter(blast.cell);
        const me = you === null ? null : view.players[you]!;
        const near = me !== null && this.distance(blast.cell, cellOf(me)) <= 4;
        // Khói chỉ bốc lên khi lửa tàn, không thì che mất lửa.
        effects.boom(x, y, near);
        for (const cell of blastCells(blast))
          effects.smoke(...cellCenter(cell), "#5b4a44", 2, 15, 0.32);
        this.scorches.push({ cell: blast.cell, at: view.tick });
        playSound("explode", near ? 0.9 : 0.5);
        break;
      }
      case "crate":
        effects.chips(...cellCenter(event.cell), chips);
        break;
      case "fall":
        effects.smoke(...cellCenter(event.cell), dust, 5, 17);
        effects.shake(0.16);
        playSound("crash", 0.45);
        break;
      case "plant":
        if (event.bomb.owner === SKY) playSound("whistle", 0.6);
        else if (event.bomb.owner !== you) playSound("plant", 0.45);
        break;
      case "kick": {
        const [x, y] = [toX(event.bomb.x), toY(event.bomb.y)];
        effects.smoke(x, y + 18, dust, 5, 12);
        effects.ring(x, y + 10, 34, "#ffffff", 0.25);
        playSound("thud", 0.7);
        break;
      }
      case "pickup": {
        const [x, y] = above(event.seat);
        const mine = event.seat === you;
        effects.sparks(x, y - 10, ITEM_COLORS[event.kind], 12, 230);
        effects.label(
          x,
          y - 74,
          mine ? itemLabels[event.kind] : "",
          this.renderer.itemIcon(event.kind),
        );
        playSound("pickup", mine ? 1 : 0.25);
        break;
      }
      case "shield": {
        const [x, y] = above(event.seat);
        effects.ring(x, y - 8, 70, "#9be4ff", 0.5);
        effects.sparks(x, y - 8, "#9be4ff", 20, 340);
        playSound("shield");
        break;
      }
      case "death": {
        const [x, y] = above(event.seat);
        const { killer, diedAt } = view.players[event.seat]!;
        const crushed = view.grid[cellOf(view.players[event.seat]!)] === "#";
        effects.sparks(x, y - 12, colors[event.seat]!, 24, 380);
        effects.smoke(x, y - 8, "#ffffff", 8, 20);
        effects.shake(event.seat === you ? 0.8 : 0.3);
        playSound(event.seat === you ? "splat" : "thud");
        this.options.onDeath({
          victim: event.seat,
          killer,
          fromSky: killer === null && !crushed,
          id: diedAt! * 10 + event.seat + ++this.deaths * 1e6,
        });
        break;
      }
    }
  }

  private distance(a: number, b: number): number {
    const [from, to] = [pointOf(a), pointOf(b)];
    return (Math.abs(from.x - to.x) + Math.abs(from.y - to.y)) / 100;
  }

  private readonly loop = (now: number): void => {
    if (this.stopped) return;
    this.request = requestAnimationFrame(this.loop);
    const elapsed = Math.min(250, now - this.lastFrame);
    this.lastFrame = now;
    const view = this.timeline.latest;
    if (!view) return;
    this.budget += elapsed;
    while (this.budget >= TICK_MS) {
      this.budget -= TICK_MS;
      this.step(view);
    }
    this.effects.update(elapsed / 1000);
    const hasWinner = view.overAt !== null && view.players.some(({ alive }) => alive);
    if (hasWinner && now > this.nextConfetti && this.tick(now) < view.overAt! + 160) {
      this.nextConfetti = now + 60;
      this.effects.confetti(WIDTH, this.options.colors.concat("#ffd94a", "#ffffff"));
    }
    this.draw(view, now, elapsed);
  };

  private tick(now: number): number {
    const view = this.timeline.latest!;
    // Ván xong thì server ngừng gửi khung hình, nhưng hồn và lửa vẫn phải diễn nốt.
    const extra = view.overAt === null ? 0 : (now - this.overSince(now)) / TICK_MS;
    return Math.max(
      this.timeline.tickAt(now),
      view.overAt === null ? -Infinity : view.overAt + extra,
    );
  }

  private overSince(now: number): number {
    return (this.over ??= now);
  }

  private step(view: BomberView): void {
    const { input, onMove, you } = this.options;
    const command = input.take();
    const me = you === null ? undefined : view.players[you];
    if (!this.predictor || !me?.alive || view.tick < 0 || view.overAt !== null) {
      this.heading = null;
      return;
    }
    const before = this.predictor.newBombs.length;
    const move = this.predictor.step(command.dir, command.bomb, view);
    // Tiếng đặt bom của mình phát ngay lúc bấm, không đợi server.
    if (this.predictor.newBombs.length > before) playSound("plant");
    this.heading = {
      dir: command.dir ?? this.heading?.dir ?? me.dir,
      moving: command.dir !== null,
    };
    if (move) onMove(move);
  }

  private draw(view: BomberView, now: number, elapsed: number): void {
    const { you, names, anchors } = this.options;
    if (view.overAt === null) this.over = null;
    const tick = this.tick(now);
    const own = this.predictor?.position(this.budget / TICK_MS, elapsed);
    const actors = view.players.map((player, seat): Actor => {
      if (!player.alive) return { seat, x: player.x, y: player.y, dir: player.dir, moving: false };
      if (seat === you && own) {
        // Máy đang chơi hộ thì không có phím nào: lấy hướng theo server.
        const heading = this.heading?.moving ? this.heading : player;
        const dir = player.moving ? heading.dir : (this.heading?.dir ?? player.dir);
        return { seat, ...own, dir, moving: heading.moving };
      }
      return { seat, dir: player.dir, ...this.timeline.player(seat, now) };
    });
    const bombs = view.bombs.map((bomb) => ({
      ...this.timeline.bomb(bomb, now),
      owner: bomb.owner,
      boomAt: bomb.boomAt,
    }));
    for (const cell of this.predictor?.newBombs ?? []) {
      bombs.push({ ...pointOf(cell), owner: you!, boomAt: tick + FUSE_TICKS });
    }
    this.scorches = this.scorches.filter(({ at }) => tick - at < SCORCH_TICKS);
    this.renderer.draw({
      view,
      tick,
      seconds: now / 1000,
      actors,
      bombs,
      scorches: this.scorches,
      you,
      names,
    });
    for (const { seat, x, y } of actors) {
      const anchor = anchors[seat];
      if (!anchor) continue;
      anchor.style.left = `${(toX(x) / WIDTH) * 100}%`;
      anchor.style.top = `${((toY(y) - 18) / HEIGHT) * 100}%`;
    }
  }
}
