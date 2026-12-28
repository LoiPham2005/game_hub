import {
  CanvasTexture,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderer,
} from "three";
import { READY_TICKS, SWING_TICKS, TICK_MS, isGood, type ClaypotView } from "@/games/claypot/logic";
import { YARD, REACH, START_Z, potAt, wrapAngle, type PotKind } from "@/games/claypot/yard";
import { playSound, prepareCrowd } from "../../sound";
import { Effects } from "../three/effects";
import { createRenderer, disposeTree } from "../three/kit";
import type { LiveFeed } from "../types";
import { Darkness } from "./scene/darkness";
import { Debris, HangingPot, POT_Y } from "./scene/pots";
import { createVillage, type Village } from "./scene/village";
import { Villager, type Coat, type Mood } from "./scene/villager";

export type MapParts = {
  yard: SVGGElement | null;
  striker: SVGGElement | null;
  pots: (SVGGElement | null)[];
};

export type EngineOptions = {
  stage: HTMLElement;
  live: LiveFeed;
  colors: string[];
  /** Thẻ trong suốt đi theo đầu từng người: chỗ đặt lời hô và chỗ đồ ném trúng. */
  anchors: (HTMLElement | null)[];
  /** Bản đồ nhỏ: cả sân xoay theo người bịt mắt nên trái phải khớp với lời hô. */
  map: MapParts;
  onFrame: (view: ClaypotView) => void;
};

const SLOW_FRAME_MS = 26;
const LANDING: Record<PotKind, Coat> = { gold: null, candy: null, flour: "flour", water: "water" };

/** Nối khung hình từ server với cảnh 3D: sân đình cho người đứng xem, bóng tối cho người bịt mắt. */
export class ClaypotEngine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(50, 1, 0.2, 400);
  private readonly village: Village;
  private readonly darkness = new Darkness();
  private readonly villagers: Villager[];
  /** Bản sao của chính mình trong bóng tối. */
  private readonly blindSelf: Villager[];
  private readonly effects = new Effects();
  private readonly debris = new Debris();
  private pots: HangingPot[] = [];
  private potsKey = "";
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private view: ClaypotView | null = null;
  private receivedAt = 0;
  private readonly pose = { x: 0, z: START_Z, heading: 0, speed: 0 };
  private yaw = 0;
  private readonly eye = new Vector3(0, 3, 9);
  private readonly aim = new Vector3(0, 1.6, 0);
  private shot = "";
  private shake = 0;
  private stepAt = 0;
  private request = 0;
  private lastFrame = performance.now();
  private slowFrames = 0;
  private pixelRatio: number;
  private stopped = false;

  constructor(private readonly options: EngineOptions) {
    prepareCrowd();
    const { stage, live, colors } = options;
    const isPhone = matchMedia("(pointer: coarse)").matches;
    this.renderer = createRenderer();
    this.pixelRatio = Math.min(devicePixelRatio, isPhone ? 1.75 : 2);
    stage.prepend(this.renderer.domElement);
    this.village = createVillage(!isPhone);
    this.villagers = colors.map((color) => new Villager(color));
    this.blindSelf = colors.map((color) => new Villager(color));
    this.village.scene.add(
      this.effects.group,
      this.debris.group,
      ...this.villagers.map(({ group }) => group),
    );
    for (const self of this.blindSelf) {
      self.setRole(true);
      self.group.visible = false;
      this.darkness.scene.add(self.group);
    }
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as ClaypotView));
    const current = live.latest() as ClaypotView | null;
    if (current) this.receive(current);
    // Dịch shader của cả hai cảnh trước, không thì lúc bịt mắt sẽ khựng.
    this.renderer.compile(this.village.scene, this.camera);
    this.renderer.compile(this.darkness.scene, this.camera);
    this.request = requestAnimationFrame(this.loop);
  }

  setFace(seat: number, face: HTMLCanvasElement): void {
    if (this.stopped) return;
    for (const villager of [this.villagers[seat], this.blindSelf[seat]]) {
      const texture = new CanvasTexture(face);
      texture.colorSpace = SRGBColorSpace;
      villager?.setFace(texture);
    }
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.watcher.disconnect();
    this.village.dispose();
    disposeTree(this.village.scene);
    disposeTree(this.darkness.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.stage;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Màn dọc thì mở rộng góc nhìn cho thấy đủ bề ngang sân.
    this.camera.fov = Math.min(74, 48 + Math.max(0, 1.35 - this.camera.aspect) * 34);
    this.camera.updateProjectionMatrix();
    this.effects.resize(height * this.pixelRatio, this.camera.fov);
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: ClaypotView): void {
    if (this.stopped || view.scores.length !== this.villagers.length) return;
    const before = this.view;
    this.view = view;
    this.receivedAt = performance.now();
    const isNewTurn = before?.turn !== view.turn || view.tick < before.tick;
    if (isNewTurn) {
      this.debris.clear();
      this.effects.clear();
      this.villagers.forEach((villager) => villager.setCoat(null));
      this.darkness.reset();
    }
    // Đổi gốc toạ độ hoặc sang lượt mới: nhảy thẳng tới chỗ mới, đừng trượt qua sân.
    if (isNewTurn || before?.isBlind !== view.isBlind) {
      Object.assign(this.pose, view.pose, { speed: 0 });
      this.yaw = view.pose.heading;
    }
    this.hangPots(view);
    if (before && !isNewTurn && before.stage !== view.stage) this.react(view);
    if (before && view.bumpedAt !== null && view.bumpedAt !== before.bumpedAt) this.bump(view);
    this.options.onFrame(view);
  }

  private hangPots(view: ClaypotView): void {
    if (view.pots.length === 0) return;
    const key = `${view.turn}-${view.pots.map(({ kind }) => kind).join()}`;
    if (key === this.potsKey) return;
    this.potsKey = key;
    for (const { group } of this.pots) {
      this.village.scene.remove(group);
      disposeTree(group);
    }
    this.pots = view.pots.map(({ kind }, index) => new HangingPot(kind, index));
    for (const { group } of this.pots) this.village.scene.add(group);
  }

  private bumpAt = 0;
  private bump({ tick }: ClaypotView): void {
    if (tick < this.bumpAt) return;
    this.bumpAt = tick + 14;
    this.shake = Math.max(this.shake, 0.5);
    playSound("wood", 0.7);
  }

  private react(view: ClaypotView): void {
    if (view.stage === "spin") playSound("whoosh", 0.8);
    if (view.stage === "walk") playSound("drum", 0.5);
    if (view.stage === "swing") setTimeout(() => !this.stopped && playSound("whoosh"), 230);
    if (view.stage !== "result" || !view.hit) return;
    const { pot, kind } = view.hit;
    const { x, z, heading } = view.pose;
    if (pot === null || kind === null) {
      const at: [number, number, number] = [
        x + Math.sin(heading) * REACH,
        0.1,
        z - Math.cos(heading) * REACH,
      ];
      this.effects.puff(at, { color: "#d9a780", spread: 2.2, vy: 1, size: 0.5, life: 0.9 }, 12);
      this.shake = 0.6;
      playSound("thud");
      playSound("aww", 0.8);
      return;
    }
    const at: [number, number, number] = [potAt(view.pots[pot]!, view.tick), POT_Y, 0];
    this.debris.burst(at, kind, heading);
    this.effects.puff(at, { color: "#c98a62", spread: 3, vy: 1, size: 0.4, life: 0.7 }, 14);
    this.shake = 1;
    playSound("crash");
    this.villagers[view.striker]!.setCoat(LANDING[kind]);
    if (isGood(kind)) {
      this.effects.confetti(at);
      this.effects.spark(at, { color: "#ffd86b", spread: 6, vy: 4, size: 0.32, life: 0.8 }, 30);
      playSound(kind === "gold" ? "cash" : "coin");
      playSound("firecracker", 0.55);
      playSound("cheer", 0.8);
    } else if (kind === "flour") {
      const cloud = { color: "#fffaf2", spread: 2.6, vy: 0.6, size: 1.1, growth: 1.5, alpha: 0.8 };
      this.effects.puff(at, { ...cloud, life: 2.4, gravity: 0.5 }, 46);
      playSound("splat");
      playSound("ooh", 0.7);
    } else {
      const drops = { color: "#69b9ff", spread: 3.4, vy: 2.5, size: 0.24, growth: 0, alpha: 0.95 };
      this.effects.puff(at, { ...drops, life: 1.3, gravity: 9 }, 80);
      playSound("splash");
      playSound("ooh", 0.7);
    }
  }

  // --- Vòng vẽ ----------------------------------------------------------------------------

  private readonly loop = (now: number): void => {
    if (this.stopped) return;
    this.request = requestAnimationFrame(this.loop);
    const gap = now - this.lastFrame;
    this.lastFrame = now;
    const elapsed = Math.min(0.1, gap / 1000);
    const { view } = this;
    if (!view) return;
    this.watchSpeed(gap);
    const seconds = now / 1000;
    const tick = view.tick + Math.min(3, (now - this.receivedAt) / TICK_MS);

    this.movePose(view, elapsed);
    if (view.isBlind) this.drawDarkness(view, tick, seconds, elapsed);
    else this.drawVillage(view, tick, seconds, elapsed);
    this.aimCamera(view, tick, seconds, elapsed);
    this.renderer.render(view.isBlind ? this.darkness.scene : this.village.scene, this.camera);
    this.placeAnchors(view);
    this.drawMap(view, tick);
  };

  private movePose(view: ClaypotView, elapsed: number): void {
    const { pose } = this;
    const ease = 1 - Math.exp(-16 * elapsed);
    const [x, z] = [pose.x, pose.z];
    pose.x += (view.pose.x - x) * ease;
    pose.z += (view.pose.z - z) * ease;
    pose.heading += wrapAngle(view.pose.heading - pose.heading) * ease;
    const moved = elapsed > 0 ? Math.hypot(pose.x - x, pose.z - z) / elapsed : 0;
    pose.speed += (Math.min(2, moved) - pose.speed) * (1 - Math.exp(-12 * elapsed));
    if (pose.speed < 0.5) return;
    this.stepAt += elapsed;
    if (this.stepAt < 0.34) return;
    this.stepAt = 0;
    playSound("footstep", view.isBlind ? 0.9 : 0.4);
  }

  /** Cú đập đang tới đâu, từ 0 tới 1. */
  private swingOf(view: ClaypotView, tick: number): number | null {
    if (view.stage === "swing") return Math.min(1, (tick - view.since) / SWING_TICKS);
    // Đập xong giữ nguyên gậy một nhịp cho kịp nhìn.
    return view.stage === "result" && tick - view.since < 26 ? 1 : null;
  }

  private drawDarkness(view: ClaypotView, tick: number, seconds: number, elapsed: number): void {
    const { x, z, heading, speed } = this.pose;
    this.blindSelf.forEach((self, seat) => (self.group.visible = seat === view.striker));
    const self = this.blindSelf[view.striker]!;
    self.group.position.set(x, 0, z);
    const age = tick - view.since;
    const dizzy = view.stage === "spin" ? 1 : view.stage === "walk" ? Math.max(0, 1 - age / 50) : 0;
    self.group.rotation.y = view.stage === "spin" ? age * 0.62 : -heading;
    self.update(seconds, elapsed, { speed, swing: this.swingOf(view, tick), dizzy });
    this.darkness.follow(x, z, heading);
  }

  private drawVillage(view: ClaypotView, tick: number, seconds: number, elapsed: number): void {
    const { striker, stage, roles, calls } = view;
    const age = tick - view.since;
    const hasResult = stage === "result" || stage === "over";
    const isWin = hasResult && isGood(view.hit?.kind ?? null);
    const { pose } = this;
    const isOver = stage === "over";
    // Hết ván thì cả bàn đứng một hàng cho máy quay lượn qua.
    const callers = isOver ? view.order : view.order.filter((seat) => seat !== striker);

    this.villagers.forEach((villager, seat) => {
      const { group } = villager;
      if (seat === striker && !isOver) {
        group.position.set(pose.x, 0, pose.z);
        // Máy quay đang lướt qua ngay chỗ đứng: tránh ra cho thấy giàn niêu.
        group.visible = stage !== "ready" || age > READY_TICKS * 0.5;
        // Xoay mấy vòng rồi hãm lại đúng hướng bắt đầu đi.
        const spin = stage === "spin" ? age * 0.62 : 0;
        const wobble = stage === "walk" ? Math.max(0, 1 - age / 50) : stage === "spin" ? 1 : 0;
        const swing = this.swingOf(view, tick);
        const isDone = hasResult && swing === null;
        // Đập xong thì tháo khăn, bỏ gậy, quay lại phía máy quay.
        villager.setRole(!isDone, stage !== "ready" && !hasResult);
        const turned = isDone ? Math.atan2(this.eye.x - pose.x, pose.z - this.eye.z) : pose.heading;
        const wanted = -turned + spin;
        group.rotation.y =
          stage === "spin" ? wanted : towards(group.rotation.y, wanted, isDone ? 7 : 20, elapsed);
        villager.update(seconds, elapsed, {
          speed: pose.speed,
          swing,
          hasHit: view.hit ? view.hit.pot !== null : potIsNear(view, tick),
          dizzy: wobble,
          mood: isDone ? (isWin ? "cheer" : "sad") : "idle",
        });
        return;
      }
      group.visible = true;
      const index = callers.indexOf(seat);
      villager.setRole(false);
      const spread = Math.min(8.6, 1.6 * callers.length);
      const x = callers.length < 2 ? -2.2 : -spread / 2 + (index / (callers.length - 1)) * spread;
      const z = -3.45 - (index % 2) * 0.5;
      const isCalling = calls.some((call) => call.seat === seat && tick - call.tick < 14);
      const got = isOver ? view.places?.[seat] === 1 : view.gains[seat]! > 0;
      const mood: Mood = hasResult
        ? got
          ? "cheer"
          : roles[seat]
            ? "sad"
            : "idle"
        : isCalling
          ? "call"
          : "idle";
      const facing = hasResult && got ? 0 : Math.atan2(pose.x - x, pose.z - z);
      group.rotation.y = towards(group.rotation.y, facing + Math.PI, 6, elapsed);
      villager.update(seconds, elapsed, { mood, beat: seat * 1.7 });
      group.position.x = x;
      group.position.z = z;
    });

    this.pots.forEach((pot, index) => {
      const spec = view.pots[index];
      if (!spec) return;
      const x = potAt(spec, tick);
      const drift = (potAt(spec, tick - 3) - x) * 1.6;
      pot.update(x, seconds, index, drift, hasResult && view.hit?.pot === index);
    });
    this.village.animate(seconds, isWin ? Math.max(0, 1 - age / 90) : stage === "walk" ? 0.12 : 0);
    this.debris.update(elapsed);
    this.effects.update(elapsed);
  }

  private aimCamera(view: ClaypotView, tick: number, seconds: number, elapsed: number): void {
    const { pose, camera } = this;
    const { stage } = view;
    const age = tick - view.since;
    const isTall = camera.aspect < 1;
    const eye = new Vector3();
    const aim = new Vector3();
    let shot = view.isBlind ? "blind" : (stage as string);
    let rate = 5;
    const behind = (back: number, up: number, ahead: number, height: number) => {
      const [sin, cos] = [Math.sin(this.yaw), -Math.cos(this.yaw)];
      eye.set(pose.x - sin * back, up, pose.z - cos * back);
      aim.set(pose.x + sin * ahead, height, pose.z + cos * ahead);
    };

    if (view.isBlind) {
      this.yaw += wrapAngle(pose.heading - this.yaw) * (1 - Math.exp(-5 * elapsed));
      behind(isTall ? 4.6 : 4, 3.1, 1.3, 1);
      rate = 12;
    } else if (stage === "ready") {
      const part = Math.min(1, Math.max(0, (age / READY_TICKS - 0.5) * 2.6));
      const slide = 1 - Math.min(1, age / (READY_TICKS * 0.52));
      // Lướt qua dàn niêu rồi lùi ra sau lưng người chơi.
      if (part === 0) {
        eye.set((slide * 6.4 - 3.2) * (isTall ? 0.5 : 1), 2.35, isTall ? 7.2 : 4.8);
        aim.set((slide * 3.6 - 1.8) * (isTall ? 0.6 : 1), 1.95, 0);
      } else {
        this.yaw = 0;
        behind(isTall ? 5 : 4.4, 2.9, 3.4, 1.55);
        rate = 3.4;
        shot = "ready";
      }
    } else if (stage === "spin") {
      eye.set(pose.x + 2.6, 2.5, pose.z - (isTall ? 5 : 3.9));
      aim.set(pose.x, 1.05, pose.z);
      this.yaw = pose.heading;
    } else if (stage === "walk" || stage === "swing") {
      this.yaw += wrapAngle(pose.heading - this.yaw) * (1 - Math.exp(-4.2 * elapsed));
      behind(isTall ? 5 : 4.5, 3.05, 2.8, 1.35);
      rate = 9;
      shot = "walk";
    } else if (stage === "result") {
      // Luôn nhìn từ phía trước giàn niêu: thấy mặt người đập, quà rơi, và trượt thì trượt bao xa.
      const pot = view.hit?.pot ?? null;
      const target = pot === null ? pose.x : potAt(view.pots[pot]!, view.since);
      const x = pose.x + (target - pose.x) * (isTall ? 0.3 : 0.5);
      const near = Math.max(pose.z, 0.6);
      const slide = this.calm ? 0 : Math.min(age, 90) * 0.012;
      eye.set(
        x * 0.9 + (isTall ? 0.9 : 1.5) - slide,
        isTall ? 2.5 : 2.3,
        near + (isTall ? 5 : 4.4),
      );
      aim.set(x * 0.94 + 0.1, isTall ? 1.5 : 1.05, Math.min(near - 1.2, 0.8));
      rate = 4;
    } else {
      eye.set(Math.sin(seconds * 0.16) * 4.5, 3.3, isTall ? 8.4 : 6.6);
      aim.set(0, 1.7, -2.4);
      rate = 2;
    }

    const isCut =
      this.shot !== shot &&
      (shot === "blind" ||
        this.shot === "blind" ||
        this.shot === "" ||
        shot === "ready" ||
        shot === "walk" ||
        shot === "spin");
    this.shot = shot;
    const ease = isCut ? 1 : 1 - Math.exp(-rate * elapsed);
    this.eye.lerp(eye, ease);
    this.aim.lerp(aim, ease);
    this.shake *= Math.exp(-6 * elapsed);
    const tremble = this.calm ? 0 : this.shake * 0.13;
    camera.position.set(
      this.eye.x + Math.sin(seconds * 71) * tremble,
      this.eye.y + Math.sin(seconds * 83) * tremble,
      this.eye.z,
    );
    camera.lookAt(this.aim);
    camera.updateMatrixWorld();
  }

  private drawMap(view: ClaypotView, tick: number): void {
    const { yard, striker, pots } = this.options.map;
    if (!yard || view.isBlind) return;
    const { x, z, heading } = this.pose;
    const turn = (-heading * 180) / Math.PI;
    yard.setAttribute("transform", `rotate(${turn}) translate(0 ${-(YARD.near + YARD.far) / 2})`);
    striker?.setAttribute("transform", `translate(${x} ${z}) rotate(${-turn})`);
    // Hình trong niêu luôn đứng thẳng dù bản đồ xoay.
    view.pots.forEach((pot, index) =>
      pots[index]?.setAttribute("transform", `translate(${potAt(pot, tick)} 0) rotate(${-turn})`),
    );
  }

  private readonly spot = new Vector3();
  private placeAnchors(view: ClaypotView): void {
    const callers = view.order.filter((seat) => seat !== view.striker);
    const isTall = this.camera.aspect < 1;
    const placed: { left: number; top: number }[] = [];
    const away = [0, 0] as [number, number];
    this.options.anchors.forEach((anchor, seat) => {
      if (!anchor) return;
      if (view.isBlind && seat !== view.striker) {
        // Trong bóng tối không thấy ai: người hô xếp vòng cung cố định, không theo hướng thật.
        const index = callers.indexOf(seat);
        const part = (index + 0.5) / callers.length;
        const from = isTall ? 7 : 24;
        anchor.style.left = `${from + part * (94 - from)}%`;
        anchor.style.top = `${45 - Math.sin(part * Math.PI) * 6 - (index % 2) * 10}%`;
        anchor.dataset.away = "false";
        return;
      }
      const { group } = (view.isBlind ? this.blindSelf : this.villagers)[seat]!;
      const { x, z } = group.position;
      this.spot.set(x, 2.16, z).project(this.camera);
      // Sau lưng máy quay thì phép chiếu lật ngược trái phải.
      const isAhead = this.spot.z < 1;
      const side = isAhead ? this.spot.x : -this.spot.x;
      const isAway = !isAhead || Math.abs(side) > 0.94;
      const isWalking = view.stage === "walk";
      const gap = isTall ? 5.5 : 9;
      const [low, high] = isTall ? [14, 86] : isWalking ? [26, 78] : [8, 92];
      let left = clamp(50 + side * 50, low, high);
      let top = clamp(50 - this.spot.y * 50, isTall ? 28 : 24, 74);
      if (isAway) {
        // Khuất khỏi khung hình: xếp ở mép bên đó, bốn người một cột.
        const index = away[side > 0 ? 1 : 0]++;
        const inset = (isTall ? 15 : 26) + Math.floor(index / 4) * (isTall ? 25 : 13);
        left = side > 0 ? 100 - inset : inset;
        top = 55 - (index % 4) * gap;
      } else if (seat !== view.striker) {
        // Đứng sát nhau thì chồng lên cao dần cho đọc được hết.
        const isCrowded = () =>
          placed.some(
            (other) =>
              Math.abs(other.left - left) < (isTall ? 24 : 13) && Math.abs(other.top - top) < gap,
          );
        while (top > 18 && isCrowded()) top -= 1;
        placed.push({ left, top });
      }
      anchor.style.left = `${left}%`;
      anchor.style.top = `${top}%`;
      anchor.dataset.away = String(isAway || !group.visible);
    });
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
    } else {
      this.village.dropShadows();
    }
  }
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const towards = (from: number, to: number, rate: number, elapsed: number) =>
  from + wrapAngle(to - from) * (1 - Math.exp(-rate * elapsed));

/** Chưa có kết quả mà gậy đang giáng: đoán xem sẽ dừng ở niêu hay xuống tới đất. */
function potIsNear(view: ClaypotView, tick: number): boolean {
  const { x, z, heading } = view.pose;
  const [tipX, tipZ] = [x + Math.sin(heading) * REACH, z - Math.cos(heading) * REACH];
  return view.pots.some((pot) => Math.hypot(potAt(pot, tick) - tipX, tipZ) < 0.62);
}
