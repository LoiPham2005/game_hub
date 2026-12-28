import { PerspectiveCamera, Vector3, type WebGLRenderer } from "three";
import { HALF_LENGTH, TICK_MS, clamp, sideOf, type Team } from "@/games/badminton/court";
import type { BadmintonView } from "@/games/badminton/game";
import { INTRO_TICKS, POINT_TICKS, winnerOf } from "@/games/badminton/logic";
import { teamOf, type BadmintonMove, type MatchEvent } from "@/games/badminton/rally";
import type { Flight } from "@/games/badminton/shuttle";
import { PERFECT } from "@/games/badminton/strokes";
import { createCrowdSound, playSound } from "../../sound";
import { ServerClock } from "../server-clock";
import { Effects } from "../three/effects";
import { createRenderer, disposeTree } from "../three/kit";
import type { LiveFeed } from "../types";
import type { BadmintonInput } from "./controls";
import { isHawkTime } from "./hud";
import { PlayerModel, type Mood } from "./scene/player";
import { MeetingMark, ShuttleModel, createLandingMark } from "./scene/shuttle";
import { Venue } from "./scene/venue";
import { Tracker } from "./tracker";

export type EngineOptions = {
  stage: HTMLElement;
  live: LiveFeed;
  input: BadmintonInput;
  you: number | null;
  colors: string[];
  /** Bảng tên nổi trên đầu từng người trên sân. */
  anchors: (HTMLElement | null)[];
  onFrame: (view: BadmintonView) => void;
  onMove: (move: BadmintonMove) => void;
};

const SLOW_FRAME_MS = 26;
/** Từ chừng này chạm thì xong pha là khán đài vỗ tay, ai thắng cũng vậy. */
const LONG_RALLY = 9;
/** Bấm rồi thì giữ dáng lấy đà chừng này, dù server chưa kịp báo lại. */
const WINDUP_MS = 400;

/** Nối khung hình từ server với cảnh 3D: máy quay, hiệu ứng, âm thanh. */
export class BadmintonEngine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(40, 1, 0.2, 400);
  private readonly venue: Venue;
  private readonly players: PlayerModel[];
  private readonly shuttle = new ShuttleModel();
  private readonly meeting = new MeetingMark();
  private readonly landing = createLandingMark();
  private readonly effects = new Effects();
  private readonly tracker: Tracker;
  private readonly clock = new ServerClock(TICK_MS);
  private readonly crowd = createCrowdSound();
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly spot = new Vector3();
  /** Mình luôn đứng ở nửa sân gần máy quay. */
  private readonly side: 1 | -1;
  private view: BadmintonView | null = null;
  private lastEventId = 0;
  private windup: { at: number; swing: BadmintonView["players"][number]["swing"] } | null = null;
  private shot = "";
  private shake = 0;
  private thrill = 0;
  private budget = 0;
  private trailAt = 0;
  private request = 0;
  private lastFrame = performance.now();
  private slowFrames = 0;
  private pixelRatio: number;
  private stopped = false;

  constructor(private readonly options: EngineOptions) {
    const { stage, live, you, colors } = options;
    const isPhone = matchMedia("(pointer: coarse)").matches;
    const first = live.latest() as BadmintonView;
    this.side = sideOf(you === null ? 0 : teamOf(you));
    this.renderer = createRenderer();
    this.pixelRatio = Math.min(devicePixelRatio, isPhone ? 1.75 : 2);
    stage.prepend(this.renderer.domElement);
    this.venue = new Venue(first.venue, first.isDoubles, !isPhone);
    this.players = first.players.map(({ seat }, index) => {
      const model = new PlayerModel(index);
      model.setRing(seat === null ? null : seat === you ? "#ffffff" : colors[seat]!);
      return model;
    });
    this.tracker = new Tracker(you);
    this.venue.scene.add(
      this.effects.group,
      this.shuttle.group,
      this.meeting.group,
      this.landing,
      ...this.players.map(({ group }) => group),
    );
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as BadmintonView));
    this.receive(first);
    this.renderer.compile(this.venue.scene, this.camera);
    this.request = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.watcher.disconnect();
    this.crowd.stop();
    this.players.forEach((player) => player.dispose());
    disposeTree(this.venue.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Đang được điều khiển: ngoài lúc này phím bấm trả về cho trang. */
  get isPlaying(): boolean {
    return this.options.you !== null && this.view !== null && this.view.stage !== "over";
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
    this.camera.fov = this.isTall ? 54 : 40;
    this.camera.updateProjectionMatrix();
    this.effects.resize(height * this.pixelRatio, this.camera.fov);
    this.shot = "";
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: BadmintonView): void {
    if (this.stopped || view.players.length !== this.players.length) return;
    const now = performance.now();
    const before = this.view;
    if (!before || view.tick < before.tick) {
      this.clock.reset();
      this.effects.clear();
      // Vào giữa trận thì bỏ qua những chuyện đã xảy ra trước đó.
      this.lastEventId = view.events.at(-1)?.id ?? 0;
    }
    this.view = view;
    this.clock.sync(view.tick, now);
    this.tracker.receive(view, now);
    for (const event of view.events) {
      if (event.id <= this.lastEventId) continue;
      this.lastEventId = event.id;
      this.react(event, view);
    }
    const { you, input } = this.options;
    const isWaiting = view.stage !== "rally" && !(view.stage === "serve" && view.server === you);
    if (isWaiting) input.rest(TICK_MS);
    if (before && before.stage !== "serve" && view.stage === "serve") playSound("referee", 0.3);
    this.options.onFrame(view);
  }

  private react(event: MatchEvent, view: BadmintonView): void {
    const { effects } = this;
    const { type, stroke, player, quality } = event;
    const at: [number, number, number] = [event.x, event.y, event.z];
    const isMine = player !== null && player === this.options.you;
    const model = player === null ? null : this.players[player];
    switch (type) {
      case "serve":
        model?.strike("serve", event.y);
        playSound("racketHit", 0.5);
        break;
      case "hit": {
        model?.strike(stroke!, event.y);
        if (isMine) this.windup = null;
        const isPerfect = quality >= PERFECT;
        if (stroke === "thunder") {
          playSound("smashHit");
          playSound("thunder", 0.7);
          playSound("ooh", 0.6);
          effects.spark(at, { color: "#ffe14a", spread: 9, size: 0.6, life: 0.5 }, 40);
          effects.spark(at, { color: "#7fd8ff", spread: 5, size: 0.8, life: 0.35 }, 20);
          this.thrill = 0.9;
          this.jolt(0.7);
        } else if (stroke === "smash") {
          playSound("smashHit", 0.6 + quality * 0.4);
          effects.spark(at, { color: "#ffffff", spread: 5, size: 0.35, life: 0.25 }, 14);
          this.thrill = Math.max(this.thrill, 0.45);
          if (isMine) this.jolt(0.22);
        } else playSound("racketHit", stroke === "net" || stroke === "drop" ? 0.35 : 0.75);
        if (isPerfect && isMine)
          effects.spark(at, { color: "#5dff8a", spread: 3, size: 0.4, life: 0.4 }, 12);
        break;
      }
      case "whiff":
        playSound("whoosh", isMine ? 0.7 : 0.35);
        break;
      case "net":
      case "tape":
        this.venue.net.hit(event.z, type === "net" ? 1 : 0.5);
        playSound("netHit", type === "net" ? 0.8 : 0.4);
        if (type === "tape") this.thrill = Math.max(this.thrill, 0.5);
        break;
      case "land":
        playSound("thud", 0.3);
        effects.puff(
          [event.x, 0.1, event.z],
          { color: "#ffffff", spread: 1.4, size: 0.22, life: 0.4 },
          6,
        );
        break;
      case "point": {
        const { hits, team, reason } = view.verdict!;
        const isNeutral = this.options.you === null;
        const isWin = this.options.you !== null && team === teamOf(this.options.you);
        // Pha cầu càng dài thì khán đài càng vỡ oà; mất điểm hay đánh hỏng thì ồ lên tiếc.
        const heat = clamp(0.35 + hits * 0.05, 0.35, 1);
        if (isWin) playSound("bell", 0.4);
        if (isWin || (isNeutral && reason === "in")) playSound("cheer", heat);
        else playSound("aww", Math.max(0.6, heat));
        if (hits >= LONG_RALLY) playSound("applause", 0.8);
        break;
      }
      case "over": {
        const { you } = this.options;
        const isLoss = you !== null && winnerOf(view) !== teamOf(you);
        playSound("fullTime");
        playSound(isLoss ? "aww" : "cheer");
        playSound("applause", 0.8);
        for (const z of [-3.4, 3.4]) for (const x of [-4, 4]) effects.confetti([x, 1.5, z]);
        this.jolt(0.4);
        break;
      }
    }
  }

  private jolt(power: number): void {
    if (this.calm) return;
    this.shake = Math.min(1, this.shake + power);
    navigator.vibrate?.(Math.round(50 * power));
  }

  // --- Vòng vẽ ----------------------------------------------------------------------------

  private readonly loop = (now: number): void => {
    if (this.stopped) return;
    this.request = requestAnimationFrame(this.loop);
    const gap = now - this.lastFrame;
    this.lastFrame = now;
    this.watchSpeed(gap);
    const { view } = this;
    if (!view) return;
    const elapsed = Math.min(0.25, gap / 1000);
    this.budget += elapsed * 1000;
    while (this.budget >= TICK_MS) {
      this.budget -= TICK_MS;
      this.step(view, now);
    }
    this.draw(view, now, Math.min(0.1, elapsed));
  };

  private step(view: BadmintonView, now: number): void {
    const { input, onMove } = this.options;
    const buttons = input.take({ x: -this.side, z: 0 });
    const isLive = view.stage === "rally" || view.stage === "serve";
    if (!this.isPlaying || !isLive || !input.isPresent) return;
    if (buttons.shot && !this.windup)
      this.windup = { at: now, swing: { shot: buttons.shot, since: view.tick, aim: 0 } };
    onMove(this.tracker.step(buttons));
  }

  private draw(view: BadmintonView, now: number, elapsed: number): void {
    const seconds = now / 1000;
    const tick = this.clock.at(now);
    const { tracker } = this;
    tracker.advance(Math.min(1, this.budget / TICK_MS), elapsed);
    if (this.windup && now - this.windup.at > WINDUP_MS) this.windup = null;

    const shuttle = tracker.shuttle(now);
    const isThunder = view.stage === "rally" && view.last?.stroke === "thunder";
    this.shuttle.update(shuttle, shuttle, elapsed, isThunder);
    const mood = this.moodOf(view, tick);
    this.players.forEach((player, index) => {
      const body = view.players[index]!;
      const swing =
        body.swing ?? (index === this.options.you ? (this.windup?.swing ?? null) : null);
      player.update(
        tracker.player(index, now),
        { act: body.act, swing: view.stage === "rally" ? swing : null },
        { seconds, elapsed, mood: mood(index), shuttleHeight: shuttle.y },
      );
    });

    const meeting = tracker.meeting(now);
    if (meeting && view.stage === "rally")
      this.meeting.show(meeting.x, meeting.z, meeting.time, meeting.slack < 0);
    else this.meeting.hide();
    const { verdict } = view;
    const isMarked = view.stage === "point" && verdict !== null && verdict.reason !== "net";
    this.landing.visible = isMarked;
    if (isMarked) {
      this.landing.position.set(verdict.spot.x, 0.04, verdict.spot.z);
      this.landing.material.color.set(verdict.reason === "in" ? "#5dff8a" : "#ff5a4a");
    }

    this.trail(view, shuttle, now);
    this.excite(view, elapsed);
    this.venue.animate(seconds, elapsed, this.thrill);
    this.effects.update(elapsed);
    this.moveCamera(view, tick, shuttle, seconds, elapsed);
    this.renderer.render(this.venue.scene, this.camera);
    this.placeAnchors(view);
  }

  private moodOf(view: BadmintonView, tick: number): (index: number) => Mood {
    const { stage, verdict, score } = view;
    if (stage === "serve") return (index) => (index === view.server ? "serving" : "play");
    let winner: Team | null = null;
    if (stage === "point" && verdict && tick - view.since < POINT_TICKS / 2) winner = verdict.team;
    if (stage === "over" && score[0] !== score[1]) winner = score[0] > score[1] ? 0 : 1;
    if (winner === null) return () => "play";
    return (index) => (teamOf(index) === winner ? "cheer" : "sad");
  }

  private trail(view: BadmintonView, { x, y, z }: Flight, now: number): void {
    const stroke = view.last?.stroke;
    if (view.stage !== "rally" || now - this.trailAt < 16) return;
    this.trailAt = now;
    if (stroke === "thunder") {
      this.effects.spark(
        [x, y, z],
        {
          color: now % 48 < 24 ? "#ffe14a" : "#7fd8ff",
          spread: 0.8,
          size: 0.6,
          life: 0.4,
          growth: -0.8,
        },
        3,
      );
      return;
    }
    const isFast = stroke === "smash" || stroke === "drive";
    this.effects.puff(
      [x, y, z],
      {
        color: isFast ? "#ffe9b0" : "#ffffff",
        spread: 0,
        size: isFast ? 0.24 : 0.17,
        growth: -0.2,
        life: isFast ? 0.3 : 0.24,
        alpha: isFast ? 0.75 : 0.55,
      },
      1,
    );
  }

  /** Pha cầu càng dài khán đài càng ồn. */
  private excite(view: BadmintonView, elapsed: number): void {
    const isParty = view.stage === "point" || view.stage === "over";
    const goal = isParty
      ? 0.85
      : view.stage === "rally"
        ? clamp(view.hits * 0.035, 0.05, 0.6)
        : 0.1;
    this.thrill += (goal - this.thrill) * (1 - Math.exp(-(goal > this.thrill ? 5 : 1.3) * elapsed));
    this.crowd.set(this.thrill);
  }

  private moveCamera(
    view: BadmintonView,
    tick: number,
    shuttle: Flight,
    seconds: number,
    elapsed: number,
  ): void {
    const { side, isTall, camera, eye, aim } = this;
    const to = new Vector3();
    const look = new Vector3();
    let shot = "play";
    let rate = 4;
    const intro = view.stage === "intro" ? tick / INTRO_TICKS : 1;
    if (intro < 0.6) {
      // Mở màn: lượn từ bên hông ra sau lưng mình.
      const angle = (1 - intro / 0.6) * 1.35;
      const far = isTall ? 15 : 11.5;
      shot = "intro";
      to.set(side * Math.cos(angle) * far, 3 + intro * 3, Math.sin(angle) * Math.min(far, 6.4));
      look.set(-side * 1.5, 1.4, 0);
    } else if (isHawkTime(view, tick)) {
      const { x, z } = view.verdict!.spot;
      shot = "hawk";
      rate = 7;
      const back = isTall ? 2.6 : 1.9;
      to.set(x - Math.sign(x) * back, 1.7, z * 0.75);
      look.set(x, 0, z);
    } else if (view.stage === "over") {
      const winner: Team = view.score[0] >= view.score[1] ? 0 : 1;
      const { position } = this.players[winner]!.group;
      shot = "over";
      rate = 2.5;
      // Quay chếch từ phía lưới, không vượt qua lưới để khỏi vướng.
      const far = isTall ? 7 : 6;
      const along = Math.min(far * 0.86, Math.abs(position.x) - 0.4);
      const across = Math.sqrt(far * far - along * along) * (position.z > 0 ? -1 : 1);
      to.set(
        position.x - sideOf(winner) * along,
        2 + Math.sin(seconds * 0.3) * 0.3,
        position.z + across,
      );
      look.set(position.x, isTall ? 0.4 : 0.95, position.z);
    } else {
      const me = this.players[this.options.you ?? 0]!.group.position;
      // Mình lùi sâu hay cầu bay bổng thì máy quay lùi và nâng lên theo, để lúc nào cũng thấy cả hai.
      const deep = Math.max(0, me.x * side - 3.5);
      const lift = Math.max(0, shuttle.y - 3.4);
      const isCrowded = isTall && view.isDoubles;
      const drift = me.z * (isTall && !isCrowded ? 0.5 : 0.28) + shuttle.z * 0.12;
      if (isTall)
        to.set(
          side * (HALF_LENGTH + (isCrowded ? 8.8 : 7.8) + deep * 0.4),
          7.4 + deep * 0.3,
          drift,
        );
      else to.set(side * (HALF_LENGTH + 5.4 + deep * 0.55), 5 + deep * 0.35, drift);
      const near = side * (isTall ? 1 : 0.2) + side * deep * 0.5;
      look.set(near, 0.6 + Math.min(3, lift) * 0.3, drift * 0.75);
    }
    const isCut =
      this.shot !== shot &&
      (this.shot === "" || shot === "hawk" || this.shot === "hawk" || this.calm);
    this.shot = shot;
    const ease = isCut ? 1 : 1 - Math.exp(-rate * elapsed);
    eye.lerp(to, ease);
    aim.lerp(look, ease);
    this.shake *= Math.exp(-7 * elapsed);
    const tremble = this.shake * 0.12;
    camera.position.set(
      eye.x,
      eye.y + Math.sin(seconds * 91) * tremble,
      eye.z + Math.sin(seconds * 73) * tremble,
    );
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    this.venue.clearView(eye.x);
    // Soi vạch thì ai đứng gần quá sẽ che mất vết cầu.
    for (const { group } of this.players)
      group.visible = shot !== "hawk" || group.position.distanceTo(look) > 3;
  }

  private placeAnchors(view: BadmintonView): void {
    const { anchors, stage } = this.options;
    const isHidden = view.stage === "over" || this.shot === "intro" || this.shot === "hawk";
    anchors.forEach((anchor, index) => {
      const model = this.players[index];
      if (!anchor || !model) return;
      anchor.hidden = isHidden;
      if (isHidden) return;
      const { x, z } = model.group.position;
      this.spot.set(x, 2.3, z).project(this.camera);
      const left = clamp(50 + this.spot.x * 50, 4, 96);
      const top = clamp(50 - this.spot.y * 50, 6, 94);
      anchor.style.transform = `translate(${(left * stage.clientWidth) / 100}px, ${(top * stage.clientHeight) / 100}px)`;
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
    } else this.venue.dropShadows();
  }
}
