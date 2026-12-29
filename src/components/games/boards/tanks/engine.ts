import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, type WebGLRenderer } from "three";
import { clamp, wrapAngle } from "@/games/shootout/world";
import { isFoe, sideOf, type BattleEvent, type GiftKind } from "@/games/tanks/battle";
import { BASES, COLUMNS, ROWS, lineBetween, type MapId, type Spot } from "@/games/tanks/field";
import type { TanksFrame, TanksMove } from "@/games/tanks/game";
import { isRival } from "@/games/tanks/sight";
import {
  MUZZLE,
  SPECS,
  TICK_MS,
  muzzleOf,
  reloadOf,
  ticksOf,
  type FoeKind,
  type Tank,
} from "@/games/tanks/tank";
import { readTanks, type TanksView } from "@/games/tanks/wire";
import { createEngineSound, playSound, prepareCrowd } from "../../sound";
import { ServerClock } from "../server-clock";
import { Effects } from "../three/effects";
import { createRenderer, disposeTree } from "../three/kit";
import type { LiveFeed } from "../types";
import type { TanksInput } from "./controls";
import { Overlay, type Blip, type Tag } from "./overlay";
import { Props } from "./scene/props";
import { BORE, Shots } from "./scene/shots";
import { TankModel, TankShapes } from "./scene/tank-model";
import { Terrain } from "./scene/terrain";
import { DELAY, Tracker } from "./tracker";

type EngineOptions = {
  stage: HTMLElement;
  overlay: HTMLCanvasElement;
  plan: HTMLCanvasElement;
  live: LiveFeed;
  input: TanksInput;
  you: number | null;
  names: () => string[];
  colors: string[];
  giftName: (kind: GiftKind) => string;
  onFrame: (view: TanksView) => void;
  onMove: (move: TanksMove) => void;
};
type FoeModel = {
  model: TankModel;
  kind: FoeKind;
  at: Tank;
  goneFor: number | null;
  markedUntil: number;
};

const SLOW_FRAME_MS = 26;
const FOV = 36;
/** Máy quay chúi xuống bao nhiêu, radian. */
const TILT = 1.03;
const HEARING = 26;
const FOE_COLORS: Record<FoeKind, string> = {
  grunt: "#c3ccd6",
  runner: "#ffb04a",
  brute: "#b394ff",
  boss: "#ff5a4a",
};
/** Vệt xích hợp với màu đất từng sân. */
const TRACKS: Record<MapId, { color: string; opacity: number }> = {
  meadow: { color: "#4a3a1c", opacity: 0.19 },
  desert: { color: "#6e431d", opacity: 0.2 },
  snow: { color: "#3f5675", opacity: 0.17 },
};
const CONFETTI = ["#ffd23c", "#ff5a6e", "#4fc3ff", "#7dea7a", "#ff9a3c", "#d58bff"];
/** Xác xe nằm lại bao lâu rồi chìm đi. */
const WRECK_SECONDS = 2.4;
const AUTO_REACH = 13;

/** Vẽ và điều khiển cả trận: nhận khung hình từ server, chạy trước phần của mình, dựng cảnh. */
export class TanksEngine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 140);
  private readonly terrain: Terrain;
  private readonly props: Props;
  private readonly shapes = new TankShapes();
  private tanks: { model: TankModel; kind: string }[] = [];
  private readonly foes = new Map<number, FoeModel>();
  private readonly effects: Effects;
  private readonly shots: Shots;
  private readonly tracker: Tracker;
  private readonly overlay: Overlay;
  private readonly clock = new ServerClock(TICK_MS);
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly isPhone = matchMedia("(pointer: coarse)").matches;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly motor = createEngineSound();
  private readonly focus = new Vector3(COLUMNS / 2, 0, ROWS / 2);
  private readonly ray = new Raycaster();
  private distance = 34;
  private view: TanksView;
  private readonly waiting: BattleEvent[] = [];
  private lastEventId = 0;
  private isFresh = true;
  private shake = 0;
  private budget = 0;
  private request = 0;
  private lastFrame = performance.now();
  private slowFrames = 0;
  private pixelRatio: number;
  private beatAt = 0;
  private alarmAt = 0;
  /** Hướng nòng mình muốn, và điểm đang ngắm để vẽ tâm. */
  private aim = 0;
  private target: Spot | null = null;
  private readonly markedUntil: number[];
  private stopped = false;

  constructor(private readonly options: EngineOptions) {
    const { stage, live, you, input } = options;
    const { isPhone } = this;
    const first = readTanks(live.latest() as TanksFrame);
    this.view = first;
    this.renderer = createRenderer();
    this.pixelRatio = Math.min(devicePixelRatio, isPhone ? 1.6 : 2);
    stage.prepend(this.renderer.domElement);
    this.terrain = new Terrain(first.map, !isPhone);
    this.effects = new Effects(TRACKS[first.map]);
    this.props = new Props(first.map, first, this.effects);
    this.shots = new Shots(this.effects);
    this.markedUntil = first.players.map(() => 0);
    this.tracker = new Tracker(you);
    this.overlay = new Overlay(options.overlay, options.plan, first.map);
    this.terrain.scene.add(this.props.group, this.shots.group, this.effects.group);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    // Vào giữa trận thì bỏ qua những chuyện đã xảy ra trước đó.
    this.lastEventId = first.events.at(-1)?.id ?? 0;
    input.touch();
    prepareCrowd();
    this.terrain.setBroken(first.broken);
    this.receive(first);
    this.unsubscribe = live.subscribe(() => this.receive(readTanks(live.latest() as TanksFrame)));
    this.renderer.compile(this.terrain.scene, this.camera);
    this.request = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.watcher.disconnect();
    this.motor.stop();
    this.tanks.forEach(({ model }) => model.dispose());
    this.foes.forEach(({ model }) => model.dispose());
    this.shapes.dispose();
    this.props.dispose();
    disposeTree(this.terrain.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Đang được điều khiển: ngoài lúc này phím bấm trả về cho trang. */
  get isPlaying(): boolean {
    return this.options.you !== null && ["intro", "play"].includes(this.view.stage);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.stage;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.overlay.resize(width, height);
    this.effects.resize(height * this.pixelRatio, FOV);
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: TanksView): void {
    if (this.stopped || view.players.length !== this.markedUntil.length) return;
    const now = performance.now();
    if (view.tick < this.view.tick) {
      // Ván mới trên cùng một bàn.
      this.clock.reset();
      this.tracker.clear();
      this.effects.clear();
      this.shots.clear();
      this.overlay.clear();
      this.waiting.length = 0;
      this.isFresh = true;
      this.lastEventId = view.events.at(-1)?.id ?? 0;
    }
    this.view = view;
    this.clock.sync(view.tick, now);
    this.tracker.receive(view);
    const { you } = this.options;
    for (const { x, z, isBarrel } of this.terrain.setBroken(view.broken)) {
      if (isBarrel) continue;
      this.effects.puff(
        [x, 0.5, z],
        { color: "#d9b08c", spread: 1.2, size: 0.5, growth: 1.1, life: 0.6, alpha: 0.5 },
        3,
      );
      this.effects.puff(
        [x, 0.5, z],
        {
          color: "#a5492b",
          spread: 3,
          vy: 3.4,
          size: 0.2,
          growth: 0,
          gravity: 12,
          life: 0.7,
          alpha: 1,
        },
        5,
      );
    }
    for (const event of view.events) {
      if (event.id <= this.lastEventId) continue;
      this.lastEventId = event.id;
      // Việc của mình thì báo ngay; của người khác thì đợi tới lúc hình của họ kịp tới đó.
      const isMine =
        ("by" in event && event.by === you) ||
        ("seat" in event && event.seat === you) ||
        ("target" in event && event.target === you);
      if (isMine) this.react(event);
      else this.waiting.push(event);
    }
    this.options.onFrame(view);
  }

  private hear(sound: Parameters<typeof playSound>[0], volume: number, { x, z }: Spot): void {
    const [dx, dz] = [x - this.focus.x, z - this.focus.z];
    const loud = volume * Math.max(0, 1 - Math.hypot(dx, dz) / HEARING) ** 1.3;
    if (loud < 0.02) return;
    playSound(sound, loud, Math.round(clamp(dx / 14, -0.8, 0.8) * 20) / 20);
  }
  private quake(power: number, { x, z }: Spot): void {
    const far = Math.hypot(x - this.focus.x, z - this.focus.z);
    this.shake = Math.max(this.shake, power * clamp(1.25 - far / 15, 0, 1));
  }

  private modelOf(id: number): TankModel | undefined {
    return isFoe(id) ? this.foes.get(id)?.model : this.tanks[id]?.model;
  }

  private react(event: BattleEvent): void {
    const { you } = this.options;
    const spot = "at" in event ? { x: event.at[0], z: event.at[1] } : null;
    switch (event.type) {
      case "shot": {
        // Phát của mình đã vẽ lúc bấm rồi; bỏ máy đó cho máy chơi hộ thì vẫn phải vẽ.
        if (event.by === you && this.options.input.isPresent) return;
        this.showShot(event.by, spot!, event.aim, event.kind === "heavy");
        return;
      }
      case "hurt": {
        this.modelOf(event.target)?.hit();
        const isMine = event.by === you;
        if (isMine) {
          this.overlay.rise(spot!, String(event.damage), "#ffe14a", event.damage > 45 ? 26 : 21);
          this.mark(event.target);
          playSound("hitMark", 0.7);
        }
        if (event.target === you) {
          this.overlay.rise(spot!, String(event.damage), "#ff6a5a", 22);
          this.shake = Math.max(this.shake, Math.min(0.8, event.damage / 60));
          playSound("clank", 0.75);
        } else if (!isMine) this.hear("clank", 0.35, spot!);
        this.effects.spark(
          [spot!.x, BORE, spot!.z],
          { color: "#ffcf5a", spread: 5, vy: 2.5, size: 0.24, life: 0.35 },
          9,
        );
        return;
      }
      case "block":
        this.effects.spark(
          [spot!.x, BORE, spot!.z],
          { color: "#8fe4ff", spread: 4, vy: 2, size: 0.3, life: 0.35, gravity: 0 },
          10,
        );
        return this.hear("ping", 0.8, spot!);
      case "kill":
        return this.showKill(event, spot!);
      case "spark": {
        const [color, sound, volume] = (
          {
            steel: ["#e8f4ff", "ping", 0.5],
            rock: ["#d8d0c4", "thud", 0.35],
            brick: ["#ffb27a", "crumble", 0.6],
            shell: ["#fff0a0", "ping", 0.7],
            base: ["#ffd23c", "clank", 0.7],
          } as const
        )[event.on];
        this.effects.spark(
          [spot!.x, BORE, spot!.z],
          { color, spread: 4, vy: 2.4, size: 0.24, life: 0.32 },
          7,
        );
        return this.hear(sound, volume, spot!);
      }
      case "blast":
        this.shots.blast(spot!, { heavy: 2.7, mine: 2.3, strike: 2.6, barrel: 2.8 }[event.cause]);
        this.quake(0.7, spot!);
        return this.hear("explode", 0.85, spot!);
      case "gift": {
        const color = event.kind === "repair" ? "#7df09a" : "#fff3b0";
        this.effects.spark(
          [spot!.x, 0.8, spot!.z],
          { color, spread: 2.8, vy: 2, size: 0.26, life: 0.55, gravity: 0 },
          16,
        );
        if (event.seat === you) {
          playSound(
            event.kind === "star" ? "boost" : event.kind === "shield" ? "shield" : "pickup",
            0.9,
          );
          this.overlay.rise(spot!, this.options.giftName(event.kind), "#ffffff", 16);
        } else this.hear("pickup", 0.4, spot!);
        if (event.kind === "strike") playSound("whistle", 0.5);
        return;
      }
      case "skill": {
        if (event.seat === you && this.options.input.isPresent) return;
        return this.showSkill(event.seat);
      }
      case "spawn": {
        if (isFoe(event.target)) return;
        const { x, z } = this.view.players[event.target]!.tank;
        this.effects.spark(
          [x, 0.4, z],
          { color: "#8feaff", spread: 2.4, vy: 3, size: 0.3, life: 0.6, gravity: 0 },
          18,
        );
        if (event.target === you) playSound("shield", 0.7);
        return;
      }
      case "wave":
        playSound("horn", event.hasBoss ? 1 : 0.8);
        if (event.hasBoss) this.shake = Math.max(this.shake, 0.6);
        return;
      case "cleared":
        return playSound("win", 0.8);
      case "double":
        return playSound("alarm", 0.9);
      case "fallen": {
        const base = BASES[event.side];
        for (const [dx, dz] of [
          [0, 0],
          [0.9, -0.5],
          [-0.8, 0.5],
        ] as const)
          this.shots.blast({ x: base.x + dx, z: base.z + dz }, 3);
        this.shake = 1;
        return playSound("explode", 1);
      }
      case "over": {
        const { places, mode } = this.view;
        const isWinner = you !== null && places?.[you] === 1;
        const isLost = mode === "defend" && places?.[0] === 2;
        playSound("fullTime", 0.8);
        setTimeout(() => {
          if (!this.stopped)
            playSound(isLost ? "aww" : isWinner || you === null ? "cheer" : "applause", 0.9);
        }, 500);
      }
    }
  }

  private mark(id: number): void {
    const until = performance.now() + 3_000;
    const foe = this.foes.get(id);
    if (foe) foe.markedUntil = until;
    else this.markedUntil[id] = until;
  }

  private showKill(event: Extract<BattleEvent, { type: "kill" }>, at: Spot): void {
    const { you } = this.options;
    const isBoss = event.foe === "boss";
    this.modelOf(event.target)?.wreck();
    const foe = this.foes.get(event.target);
    if (foe) foe.goneFor ??= 0;
    this.shots.blast(at, isBoss ? 4 : 1.7);
    if (isBoss) this.shots.blast({ x: at.x + 0.7, z: at.z - 0.6 }, 3);
    this.quake(isBoss ? 1 : 0.55, at);
    this.hear("explode", isBoss ? 1 : 0.75, at);
    if (event.by === you) {
      this.overlay.rise(at, `+${event.points}`, "#8dff9c", isBoss ? 40 : 28);
      playSound("takedown", 0.8);
      if (event.chain >= 2) playSound("bell", 0.55);
    } else if (event.target === you) playSound("lose", 0.9);
  }

  private showShot(id: number, at: Spot, aim: number, isHeavy: boolean): void {
    this.modelOf(id)?.fire(isHeavy);
    this.shots.flash(at, aim, isHeavy);
    const isMine = id === this.options.you;
    if (isMine) {
      playSound(isHeavy ? "cannon" : "tankShot", isHeavy ? 0.9 : 0.6);
      this.shake = Math.max(this.shake, isHeavy ? 0.5 : 0.12);
    } else this.hear(isHeavy ? "cannon" : "tankShot", isHeavy ? 0.8 : 0.45, at);
  }

  private showSkill(seat: number): void {
    const { kind, x, z, hull } = this.view.players[seat]!.tank;
    if (kind === "scout") {
      this.effects.puff(
        [x, 0.3, z],
        {
          color: "#efe6d6",
          vx: -Math.cos(hull) * 4,
          vz: -Math.sin(hull) * 4,
          spread: 1.4,
          size: 0.5,
          growth: 1.8,
          life: 0.6,
        },
        10,
      );
      this.hear("whoosh", 0.9, { x, z });
    }
    if (kind === "ranger") this.hear("plant", 0.8, { x, z });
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
    this.point(tick);
    this.budget += elapsed * 1000;
    while (this.budget >= TICK_MS) {
      this.budget -= TICK_MS;
      this.step(tick);
    }
    this.draw(now, tick, Math.min(0.1, elapsed));
  };

  /** Quyết định nòng quay về đâu: theo chuột, theo cần cảm ứng, hoặc tự tìm xe gần nhất. */
  private point(tick: number): void {
    const { input, you } = this.options;
    const { me } = this.tracker;
    this.target = null;
    if (!me || you === null) return;
    const mine = this.tracker.player(you, tick);
    if (input.usesPointer) {
      this.ray.setFromCamera(new Vector2(input.pointer!.x, input.pointer!.y), this.camera);
      const at = this.ray.ray.intersectPlane(LEVEL, new Vector3());
      if (!at) return;
      this.target = { x: at.x, z: at.z };
      // Trỏ sát vào xe mình thì hướng nhảy lung tung, nên giữ hướng cũ.
      if (Math.hypot(at.x - mine.x, at.z - mine.z) > 0.5)
        this.aim = Math.atan2(at.z - mine.z, at.x - mine.x);
      return;
    }
    if (input.aimStick !== null) {
      // Ngắm bằng ngón tay thì khó chuẩn, nên lệch chút ít sẽ được hút vào mục tiêu.
      const near = this.nearest(mine, tick, input.aimStick, 0.24);
      this.aim = near ?? input.aimStick;
      return;
    }
    const auto = this.nearest(mine, tick, null, Math.PI);
    if (auto !== null) this.aim = auto;
    else if (Math.hypot(me.vx, me.vz) > 1) this.aim = Math.atan2(me.vz, me.vx);
  }

  /** Hướng bắn đón đầu đối thủ gần nhất trong tầm nhìn, lệch không quá `most` so với `wish`. */
  private nearest(me: Tank, tick: number, wish: number | null, most: number): number | null {
    const { view, tracker } = this;
    const you = this.options.you!;
    const rivals: Spot[] = view.foes.flatMap(({ id, readyAt }) => {
      const tank = view.tick >= readyAt ? tracker.foe(id, tick) : null;
      return tank ? [lead(me, tank)] : [];
    });
    view.players.forEach(({ backAt, isHidden }, seat) => {
      if (backAt === null && !isHidden && isRival(view, you, seat))
        rivals.push(lead(me, tracker.player(seat, tick)));
    });
    for (const { side } of view.bases)
      if (side !== sideOf(view.mode, you)) rivals.push(BASES[side]);
    let best: number | null = null;
    let low = Infinity;
    for (const rival of rivals) {
      const far = Math.hypot(rival.x - me.x, rival.z - me.z);
      const angle = Math.atan2(rival.z - me.z, rival.x - me.x);
      const off = wish === null ? 0 : Math.abs(wrapAngle(angle - wish));
      if (far > AUTO_REACH || off > most) continue;
      const line = lineBetween(view, me, rival);
      if (line === "wall") continue;
      const worth = far + off * 14 + (line === "brick" ? 6 : 0);
      if (worth < low) [best, low] = [angle, worth];
    }
    return best;
  }

  private step(tick: number): void {
    const { input, onMove, you } = this.options;
    const { view } = this;
    this.tracker.stepGhosts(tick);
    if (you === null) return;
    if (view.stage !== "play" || view.players[you]!.backAt !== null) {
      input.rest(TICK_MS);
      input.take(this.aim);
      return;
    }
    const buttons = input.take(Math.round(this.aim * 1_000) / 1_000);
    if (buttons.fire) input.keepPointer();
    if (!input.isPresent) return;
    const done = this.tracker.step(buttons);
    if (!done) return;
    onMove({ type: "drive", ...done.move });
    const { tank, shot, skill } = done;
    if (skill) this.showSkill(you);
    if (skill && tank.kind === "heavy") this.showShot(you, muzzleOf(tank), tank.aim, true);
    if (shot) this.showShot(you, muzzleOf(tank), tank.aim, false);
  }

  private draw(now: number, tick: number, elapsed: number): void {
    const { view, tracker } = this;
    const { you, input } = this.options;
    const seconds = now / 1000;
    tracker.setPart(Math.min(1, this.budget / TICK_MS), elapsed);
    while (this.waiting[0] && this.waiting[0].tick <= tick + 1) this.react(this.waiting.shift()!);

    const shown = tracker.viewAt(tick);
    this.dressPlayers();
    const tanks = view.players.map((_, seat) => tracker.player(seat, tick));
    const me = you !== null && tracker.me ? tanks[you]! : null;
    // Bỏ máy đó thì máy chơi hộ: nòng quay theo nó.
    if (me && !input.isPresent) me.aim = view.players[you!]!.tank.aim;
    else if (me) me.aim = this.aim;

    this.moveCamera(tanks, me, seconds, elapsed);
    this.celebrate(elapsed);
    tanks.forEach((tank, seat) =>
      this.posePlayer(seat, seat === you ? view : shown, tank, seconds, elapsed),
    );
    this.poseFoes(tick, seconds, elapsed);
    const colorOf = (id: number) =>
      isFoe(id) ? "#ff7a5a" : (this.options.colors[id] ?? "#ffffff");
    const shells = view.stage === "play" ? tracker.shells(tick) : [];
    this.shots.show(
      shells
        // Đạn đi ra từ giữa xe: chờ nó ló khỏi nòng rồi hãy vẽ.
        .filter(({ gone, vx, vz }) => (gone * Math.hypot(vx, vz) * TICK_MS) / 1000 > MUZZLE * 0.8)
        .map((shell) => ({ ...shell, color: colorOf(shell.by) })),
    );
    this.props.update(view, tick + DELAY, seconds, elapsed);
    this.terrain.animate(seconds, elapsed, me);
    this.shots.update(elapsed);
    this.effects.update(elapsed);
    this.renderer.render(this.terrain.scene, this.camera);
    this.drawOverlay(tanks, me, seconds, elapsed);
    this.warn(me, seconds);
    const speed = me ? Math.hypot(me.vx, me.vz) / 7 : 0;
    this.motor.set({
      volume: me && view.stage === "play" && input.isPresent ? 0.32 + speed * 0.3 : 0,
      speed: Math.min(0.6, speed * 0.55),
      skid: 0,
    });
  }

  /** Dựng lại mẫu xe khi có người đổi loại lúc chọn. */
  private dressPlayers(): void {
    const { players, stage } = this.view;
    players.forEach(({ tank, pick }, seat) => {
      const kind = stage === "pick" ? (pick ?? "ranger") : tank.kind;
      const old = this.tanks[seat];
      if (old?.kind === kind) return;
      old?.model.dispose();
      const model = new TankModel(this.shapes, kind, this.options.colors[seat]!);
      this.tanks[seat] = { model, kind };
      this.terrain.scene.add(model.group);
    });
  }

  private posePlayer(
    seat: number,
    shown: TanksView,
    tank: Tank,
    seconds: number,
    elapsed: number,
  ): void {
    const { model } = this.tanks[seat]!;
    const player = shown.players[seat]!;
    // Kết màn thì xe thắng hiện nguyên vẹn, dù vừa nổ ở giây cuối.
    const isChampion = shown.stage === "over" && shown.places?.[seat] === 1;
    const isDead = player.backAt !== null && !isChampion;
    if (isDead) model.wreck();
    else model.restore();
    const isSunk = isDead && player.backAt! - shown.tick < 12;
    model.group.visible = (!player.isHidden || isChampion) && !isSunk && tank.x > 0;
    if (!model.group.visible) return;
    const isActive = !isDead && shown.stage === "play";
    this.pose(model, tank, isActive && shown.tick < player.shieldUntil, 1, elapsed, seconds);
    if (isDead) return this.smoulder(tank, elapsed);
    if (!isActive) return;
    this.leaveTracks(seat, tank);
    if (player.health / SPECS[tank.kind].health < 0.35) this.smoulder(tank, elapsed * 0.6);
    if (shown.tick < player.turboUntil && Math.random() < elapsed * 45)
      this.effects.spark(
        [tank.x - Math.cos(tank.hull) * 0.9, 0.5, tank.z - Math.sin(tank.hull) * 0.9],
        { color: "#ff9a3c", spread: 0.5, vy: 0.4, size: 0.42, life: 0.3, gravity: 0 },
        2,
      );
    if (tank.dash > 0)
      this.effects.puff(
        [tank.x, 0.3, tank.z],
        { color: "#efe6d6", spread: 0.8, size: 0.5, growth: 1.4, life: 0.4, alpha: 0.4 },
        1,
      );
  }

  private pose(
    model: TankModel,
    { x, z, vx, vz, hull, aim, level }: Tank,
    isShielded: boolean,
    rising: number,
    elapsed: number,
    seconds: number,
  ): void {
    model.update(
      {
        x,
        z,
        hull,
        aim,
        level,
        isShielded,
        rising,
        speed: Math.hypot(vx, vz),
        forward: vx * Math.cos(hull) + vz * Math.sin(hull),
      },
      elapsed,
      seconds,
    );
  }

  private smoulder({ x, z }: Spot, elapsed: number): void {
    if (Math.random() > elapsed * 16) return;
    this.effects.puff(
      [x, 0.8, z],
      { color: "#38343a", spread: 0.35, vy: 1.5, size: 0.36, growth: 0.9, life: 1, alpha: 0.5 },
      1,
    );
  }

  /** Hai vệt xích in xuống đất. */
  private leaveTracks(seat: number, { x, z, vx, vz, hull }: Tank): void {
    const isMoving = Math.hypot(vx, vz) > 0.6;
    const [cos, sin] = [Math.cos(hull), Math.sin(hull)];
    for (const side of [-0.54, 0.54])
      this.effects.mark(
        `${seat}:${side}`,
        isMoving ? [x - sin * side - cos * 0.5, 0.012, z + cos * side - sin * 0.5] : null,
        Math.atan2(-cos, -sin),
      );
  }

  private poseFoes(tick: number, seconds: number, elapsed: number): void {
    const { view, tracker } = this;
    for (const { id, tank, readyAt } of view.foes) {
      const at = tracker.foe(id, tick) ?? tank;
      let foe = this.foes.get(id);
      if (!foe) {
        const model = new TankModel(this.shapes, tank.kind, "#ffffff");
        foe = { model, kind: tank.kind, at, goneFor: null, markedUntil: 0 };
        this.foes.set(id, foe);
        this.terrain.scene.add(model.group);
      }
      foe.at = at;
      const rising = clamp(1 - (readyAt - tick) / ticksOf(1.1), 0, 1);
      if (rising < 1 && Math.random() < elapsed * 40)
        this.effects.spark(
          [at.x + (Math.random() - 0.5) * 1.6, 0.2, at.z + (Math.random() - 0.5) * 1.6],
          { color: "#ff5a3c", spread: 0.5, vy: 3, size: 0.3, life: 0.5, gravity: 0 },
          1,
        );
    }
    for (const [id, foe] of this.foes) {
      const now = view.foes.find((each) => each.id === id);
      if (!now) foe.goneFor = (foe.goneFor ?? 0) + elapsed;
      if (foe.goneFor !== null && foe.goneFor > WRECK_SECONDS) {
        foe.model.dispose();
        this.foes.delete(id);
        continue;
      }
      if (foe.goneFor !== null) this.smoulder(foe.at, elapsed);
      const sink = foe.goneFor === null ? 0 : clamp((foe.goneFor - WRECK_SECONDS + 0.5) * 2, 0, 1);
      const rising = now ? clamp(1 - (now.readyAt - tick) / ticksOf(1.1), 0, 1) : 1 - sink;
      this.pose(foe.model, foe.at, false, rising, elapsed, seconds);
    }
  }

  // --- Máy quay ------------------------------------------------------------------------------

  private moveCamera(
    tanks: readonly Tank[],
    me: Tank | null,
    seconds: number,
    elapsed: number,
  ): void {
    const { camera, focus, view } = this;
    const { you } = this.options;
    const { aspect } = camera;
    const half = Math.tan((FOV * Math.PI) / 360);
    this.shake *= Math.exp(-elapsed * 6);
    // Đủ xa để thấy cả sân, hoặc chỉ đủ thấy chừng này ô ngang quanh xe mình.
    const wideView = Math.max(COLUMNS / 2 + 1.5, (ROWS / 2 + 2.4) * aspect) / (half * aspect);
    const closeView = clamp(aspect < 1 ? 7 : 12.6, 6, 13) / (half * aspect);
    let [x, z, distance, rate] = [COLUMNS / 2, ROWS / 2 + 0.6, wideView, 2.2];
    if (view.stage === "over") {
      const spot = this.finale(tanks);
      [x, z, distance, rate] = [
        // Bảng điểm nằm bên phải, nên đẩy người thắng sang trái.
        spot.x + (aspect > 1 ? 3 : 0),
        spot.z - 1.5,
        Math.max(17, 7 / (half * aspect)),
        2.6,
      ];
    } else if (you !== null && view.stage !== "pick") {
      const at = me ?? this.tracker.player(you, this.clock.at(performance.now()) - DELAY);
      if (view.stage === "play" || -view.tick < ticksOf(2.2)) {
        // Nhìn chếch về phía đang ngắm cho thoáng.
        const ahead = me ? 1.7 : 0;
        x = at.x + Math.cos(this.aim) * ahead;
        z = at.z + Math.sin(this.aim) * ahead;
        distance = Math.min(closeView, wideView * 1.5);
        rate = me ? 7 : 2.4;
        // Không trôi quá xa ra ngoài mép sân; trên điện thoại thì nới ra để xe khỏi nằm dưới ngón tay.
        const [slack, below] = !this.isPhone ? [3.2, 3] : aspect < 1 ? [3.4, 11.5] : [7.5, 5];
        const seen = distance * half * aspect;
        if (seen * 2 < COLUMNS) x = clamp(x, seen - slack, COLUMNS - seen + slack);
        else x = COLUMNS / 2;
        const deep = (distance * half) / Math.sin(TILT);
        if (deep * 2 < ROWS) z = clamp(z, deep - 2, ROWS - deep + below);
        else z = ROWS / 2 + 0.6;
      }
    }
    if (this.isFresh || (this.calm && Math.hypot(x - focus.x, z - focus.z) > 5)) {
      focus.set(x, 0, z);
      this.distance = distance;
      this.isFresh = false;
    }
    const ease = 1 - Math.exp(-rate * elapsed);
    focus.x += (x - focus.x) * ease;
    focus.z += (z - focus.z) * ease;
    this.distance += (distance - this.distance) * (1 - Math.exp(-2.6 * elapsed));
    const tremble = this.calm ? 0 : this.shake * 0.22;
    camera.position.set(
      focus.x + Math.sin(seconds * 71) * tremble,
      Math.sin(TILT) * this.distance + Math.sin(seconds * 93) * tremble,
      focus.z + Math.cos(TILT) * this.distance + Math.cos(seconds * 67) * tremble,
    );
    camera.lookAt(
      focus.x + Math.sin(seconds * 71) * tremble,
      0,
      focus.z + Math.cos(seconds * 67) * tremble,
    );
    camera.updateMatrixWorld();
  }

  /** Pháo giấy tung lên quanh chỗ người thắng. */
  private celebrate(elapsed: number): void {
    const { stage, mode, places } = this.view;
    if (stage !== "over" || (mode === "defend" && places?.[0] === 2)) return;
    if (this.calm || Math.random() > elapsed * 5) return;
    const { x, z } = this.focus;
    const color = CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!;
    this.effects.spark(
      [x + (Math.random() - 0.5) * 13, 2.5 + Math.random() * 2, z + (Math.random() - 0.5) * 6],
      { color, spread: 4.5, vy: 3.5, size: 0.34, life: 1.3, gravity: 5 },
      22,
    );
  }

  /** Kết màn nhìn vào căn cứ vừa sập, hoặc vào người thắng. */
  private finale(tanks: readonly Tank[]): Spot {
    const { bases, places, mode } = this.view;
    const fallen = bases.find(({ health }) => health <= 0);
    if (fallen) return BASES[fallen.side];
    if (mode === "defend") return BASES[0];
    const { x, z } = tanks[Math.max(0, places?.indexOf(1) ?? 0)]!;
    return { x, z };
  }

  // --- Lớp chữ và số --------------------------------------------------------------------------

  private drawOverlay(
    tanks: readonly Tank[],
    me: Tank | null,
    seconds: number,
    elapsed: number,
  ): void {
    const { view, overlay } = this;
    const { you, names, colors } = this.options;
    const now = performance.now();
    const label = names();
    const tags: Tag[] = [];
    const blips: Blip[] = [];
    if (view.stage === "play" || view.stage === "intro") {
      view.foes.forEach(({ id, health, healthMax, tank, readyAt }) => {
        const { at, markedUntil } = this.foes.get(id)!;
        blips.push({ x: at.x, z: at.z, color: "#ff3b2e", isMe: false, isFoe: true });
        const isBoss = tank.kind === "boss";
        if (view.tick < readyAt || (!isBoss && markedUntil < now && health === healthMax)) return;
        tags.push({
          x: at.x,
          z: at.z,
          height: isBoss ? 3 : 1.5,
          name: null,
          color: FOE_COLORS[tank.kind],
          health: health / healthMax,
          level: 0,
          isBig: isBoss,
        });
      });
      view.players.forEach(({ backAt, isHidden, health }, seat) => {
        const tank = tanks[seat]!;
        if (backAt !== null || isHidden || tank.x < 0) return;
        const isMe = seat === you;
        blips.push({ x: tank.x, z: tank.z, color: colors[seat]!, isMe, isFoe: false });
        tags.push({
          x: tank.x,
          z: tank.z,
          height: 1.7,
          name: isMe ? null : label[seat]!,
          color: you !== null && isRival(view, you, seat) ? "#ff7a5a" : "#62e08a",
          health: view.stage === "play" ? health / SPECS[tank.kind].health : null,
          level: tank.level,
          isBig: false,
          isMe,
        });
      });
      // Xe mình vẽ sau cùng để không bị ai che trên bản đồ nhỏ.
      blips.sort((a, b) => Number(a.isMe) - Number(b.isMe));
    }
    const isAuto = this.target === null;
    const spot =
      this.target ?? (me && { x: me.x + Math.cos(this.aim) * 5, z: me.z + Math.sin(this.aim) * 5 });
    overlay.draw(
      this.camera,
      elapsed,
      tags,
      me && spot && view.stage === "play" && this.options.input.isPresent
        ? {
            ...spot,
            from: me,
            isAuto,
            reload: 1 - me.reload / reloadOf(me.kind, me.level, me.isTurbo),
          }
        : null,
    );
    overlay.drawPlan(view, blips, seconds);
  }

  /** Còi báo căn cứ bị bắn, tim đập lúc sắp nổ, và các con số cập nhật thẳng vào khung. */
  private warn(me: Tank | null, seconds: number): void {
    const { you, stage } = this.options;
    const { view } = this;
    if (you === null) return;
    const { health, tank } = view.players[you]!;
    const { dataset, style } = stage;
    const isDying = me !== null && health < SPECS[tank.kind].health * 0.3;
    if (isDying && seconds - this.beatAt > 0.85) {
      this.beatAt = seconds;
      playSound("heartbeat", 0.8);
    }
    const home = view.bases.find(({ side }) => side === sideOf(view.mode, you));
    const isAlarmed = home !== undefined && view.stage === "play" && view.tick - home.hurtAt < 24;
    if (isAlarmed && seconds - this.alarmAt > 4) {
      this.alarmAt = seconds;
      playSound("alarm", 0.6);
    }
    dataset.dying = String(isDying);
    dataset.alarm = String(isAlarmed);
    style.setProperty("--health", String(health / SPECS[tank.kind].health));
    const mine = me ?? tank;
    const rest = SPECS[tank.kind].skillRest || 1;
    style.setProperty("--skill", String(1 - mine.skillRest / rest));
    dataset.skill = String(mine.skillRest === 0);
    dataset.level = String(mine.level);
    const text = stage.querySelector('[data-part="health"]');
    const value = String(Math.ceil(health));
    if (text && text.textContent !== value) text.textContent = value;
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
    } else this.terrain.dropShadows();
  }
}

/** Mặt phẳng ngang tầm nòng súng, để chỉ chuột vào xe là bắn trúng xe. */
const LEVEL = new Plane(new Vector3(0, 1, 0), -BORE);

function lead(from: Tank, to: Tank): Spot {
  const time = Math.hypot(to.x - from.x, to.z - from.z) / SPECS[from.kind].shellSpeed;
  return { x: to.x + to.vx * time * 0.8, z: to.z + to.vz * time * 0.8 };
}
