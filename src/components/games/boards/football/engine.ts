import { PerspectiveCamera, Vector3, type WebGLRenderer } from "three";
import type { FootballView } from "@/games/football/game";
import { FULL_CHARGE, OVER_CHARGE, pickMate } from "@/games/football/kicks";
import { CHEER_TICKS, INTRO_TICKS, REPLAY_TICKS } from "@/games/football/logic";
import { teamOf, teamOfSeat, type FootballMove, type MatchEvent } from "@/games/football/match";
import {
  GOAL,
  HALF_LENGTH,
  HALF_WIDTH,
  TICK_MS,
  attackOf,
  clamp,
  type Team,
} from "@/games/football/pitch";
import { createCrowdSound, playSound } from "../../sound";
import { ServerClock } from "../server-clock";
import { Effects } from "../three/effects";
import { createRenderer, disposeTree } from "../three/kit";
import type { LiveFeed } from "../types";
import type { FootballInput } from "./controls";
import { drawRadar } from "./radar";
import { REPLAY_AFTER, REPLAY_SPEED, Recorder } from "./replay";
import { Arena } from "./scene/arena";
import { FootballModel } from "./scene/football";
import { Player, type Scene } from "./scene/player";
import { Tracker, type Spot } from "./tracker";

export type EngineOptions = {
  stage: HTMLElement;
  radar: HTMLCanvasElement;
  live: LiveFeed;
  input: FootballInput;
  you: number | null;
  colors: string[];
  /** Bảng tên nổi trên đầu cầu thủ của từng ghế. */
  anchors: (HTMLElement | null)[];
  onFrame: (view: FootballView, isReplay: boolean) => void;
  onMove: (move: FootballMove) => void;
};

const SLOW_FRAME_MS = 26;
const LOUD: Partial<Record<MatchEvent["type"], number>> = {
  shot: 0.25,
  fire: 0.6,
  header: 0.35,
  save: 0.7,
  catch: 0.4,
  burn: 0.8,
  post: 0.8,
  steal: 0.1,
};

const leaderOf = ({ score: [red, blue] }: FootballView): Team | null =>
  red === blue ? null : red > blue ? 0 : 1;

/** Nối khung hình từ server với cảnh 3D: máy quay, hiệu ứng, âm thanh, chiếu lại. */
export class FootballEngine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(36, 1, 0.3, 500);
  private readonly arena: Arena;
  private readonly players: Player[];
  private readonly ball = new FootballModel();
  private readonly effects = new Effects();
  private readonly tracker: Tracker;
  private readonly recorder = new Recorder();
  private readonly clock = new ServerClock(TICK_MS);
  private readonly crowd = createCrowdSound();
  private readonly watcher: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly eye = new Vector3(0, 20, 40);
  private readonly aim = new Vector3();
  private readonly spot = new Vector3();
  private view: FootballView | null = null;
  private lastEventId = 0;
  private shot = "";
  private shake = 0;
  private thrill = 0;
  private budget = 0;
  private trailAt = 0;
  private request = 0;
  private lastFrame = performance.now();
  private slowFrames = 0;
  private pixelRatio: number;
  private isReplaying = false;
  private stopped = false;

  constructor(private readonly options: EngineOptions) {
    const { stage, live, you } = options;
    const isPhone = matchMedia("(pointer: coarse)").matches;
    const first = live.latest() as FootballView;
    this.renderer = createRenderer();
    this.pixelRatio = Math.min(devicePixelRatio, isPhone ? 1.75 : 2);
    stage.prepend(this.renderer.domElement);
    this.arena = new Arena(first.pitch, !isPhone);
    this.players = first.runners.map((_, index) => new Player(index));
    this.tracker = new Tracker(you);
    this.arena.scene.add(
      this.effects.group,
      this.ball.group,
      ...this.players.map(({ group }) => group),
    );
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(stage);
    this.resize();
    this.unsubscribe = live.subscribe(() => this.receive(live.latest() as FootballView));
    this.receive(first);
    this.renderer.compile(this.arena.scene, this.camera);
    this.request = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.request);
    this.unsubscribe();
    this.watcher.disconnect();
    this.crowd.stop();
    this.players.forEach((player) => player.dispose());
    disposeTree(this.arena.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Đang được điều khiển: ngoài lúc này phím bấm trả về cho trang. */
  get isPlaying(): boolean {
    return this.options.you !== null && this.view !== null && this.view.stage !== "over";
  }

  /** Mình luôn tấn công sang phải, hoặc lên trên khi cầm dọc điện thoại. */
  private get attack(): 1 | -1 {
    return attackOf(this.options.you === null ? 0 : teamOfSeat(this.options.you));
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
    this.camera.fov = this.isTall ? 52 : clamp(36 + (1.7 - this.camera.aspect) * 9, 30, 46);
    this.camera.updateProjectionMatrix();
    this.effects.resize(height * this.pixelRatio, this.camera.fov);
    this.shot = "";
  }

  // --- Khung hình từ server --------------------------------------------------------------

  private receive(view: FootballView): void {
    if (this.stopped || view.runners.length !== this.players.length) return;
    const now = performance.now();
    const before = this.view;
    const isFresh = !before || view.tick < before.tick;
    if (isFresh) {
      this.clock.reset();
      this.recorder.clear();
      this.effects.clear();
      // Vào giữa trận thì bỏ qua những chuyện đã xảy ra trước đó.
      this.lastEventId = view.events.at(-1)?.id ?? 0;
      this.options.input.touch();
    }
    this.view = view;
    this.clock.sync(view.tick, now);
    this.tracker.receive(view, now);
    if (view.stage === "play" || (view.stage === "goal" && view.tick - view.since <= REPLAY_AFTER))
      this.recorder.record(view);
    if (view.stage === "kickoff" && before?.stage !== "kickoff") this.recorder.clear();
    for (const event of view.events) {
      if (event.id <= this.lastEventId) continue;
      this.lastEventId = event.id;
      this.react(event, view);
    }
    if (view.stage !== "play") this.options.input.touch();
    if (before && view.stage === "kickoff" && view.since === 0) {
      const left = Math.ceil(((INTRO_TICKS - view.tick) * TICK_MS) / 1000);
      const old = Math.ceil(((INTRO_TICKS - before.tick) * TICK_MS) / 1000);
      if (left !== old && left > 0 && left <= 3) playSound("beep");
    }
    this.options.onFrame(view, this.isReplaying);
  }

  /** Bên mình ghi bàn thì reo, bị thủng lưới thì ồ lên tiếc, phía xa vẫn nghe đội bạn ăn mừng. */
  private cheerFor(team: Team | null): void {
    const { you } = this.options;
    if (team !== null && you !== null && teamOfSeat(you) !== team) {
      playSound("aww");
      playSound("cheer", 0.25);
    } else if (team !== null) playSound("cheer");
  }

  private react(event: MatchEvent, view: FootballView): void {
    const { effects } = this;
    const { type, power } = event;
    const at: [number, number, number] = [event.x, Math.max(0.2, view.ball.y), event.z];
    const dust = view.pitch === "beach" ? "#e8c78f" : "#cfe8c0";
    const isMine = event.runner !== null && view.runners[event.runner]?.seat === this.options.you;
    this.thrill = Math.max(this.thrill, LOUD[type] ?? 0);
    switch (type) {
      case "whistle":
        playSound("referee");
        break;
      case "pass":
        playSound("bootKick", 0.25 + power * 0.3);
        break;
      case "shot":
      case "header":
        playSound("bootKick", 0.55 + power * 0.45);
        effects.puff(at, { color: dust, spread: 2, size: 0.3, life: 0.4 }, 6);
        break;
      case "fire":
        playSound("bootKick");
        playSound("fire", 0.9);
        effects.spark(at, { color: "#ff7a1f", spread: 8, vy: 3, size: 0.7, life: 0.5 }, 36);
        this.jolt(0.5);
        break;
      case "slide":
        playSound("whoosh", isMine ? 0.5 : 0.2);
        effects.puff(at, { color: dust, spread: 2.4, size: 0.4, life: 0.6 }, 8);
        break;
      case "steal":
        playSound("thud", isMine ? 0.6 : 0.25);
        break;
      case "trip":
        playSound("thud", 0.6);
        effects.puff(at, { color: dust, spread: 3, size: 0.4, life: 0.6 }, 8);
        break;
      case "catch":
      case "save":
        playSound("slap", 0.8);
        playSound("ooh", type === "save" ? 1 : 0.4);
        if (type === "save") playSound("applause", 0.5);
        effects.spark(at, { color: "#ffffff", spread: 6, size: 0.4, life: 0.3 }, 16);
        if (type === "save") this.jolt(0.25);
        break;
      case "burn":
        playSound("explode", 0.6);
        playSound("ooh");
        effects.explode(at);
        this.jolt(0.8);
        break;
      case "post":
        playSound("clank");
        playSound("aww");
        effects.spark(at, { color: "#ffffff", spread: 9, size: 0.5, life: 0.4 }, 24);
        this.jolt(0.4);
        break;
      case "wall":
      case "block":
        playSound("thud", Math.min(0.8, power));
        break;
      case "bounce":
        playSound("bootKick", Math.min(0.35, power * 0.5));
        break;
      case "goal": {
        const { x, y, z, vx } = view.ball;
        this.arena.goals[x > 0 ? 1 : 0].hit(y, z, Math.max(0.5, Math.abs(vx) / 18));
        playSound("netHit");
        this.cheerFor(view.goals.at(-1)?.team ?? null);
        playSound("referee", 0.7);
        this.celebrate(Math.sign(x));
        this.jolt(0.7);
        break;
      }
      case "golden":
        playSound("bell");
        break;
      case "over":
        playSound("fullTime");
        this.cheerFor(leaderOf(view));
        playSound("applause", 0.8);
        this.celebrate(-1);
        this.celebrate(1);
        break;
    }
  }

  private celebrate(side: number): void {
    for (const z of [-GOAL.half - 1.5, GOAL.half + 1.5])
      for (let i = 0; i < 2; i++) this.effects.confetti([side * (HALF_LENGTH - 0.5), 1 + i, z]);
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
      this.step(view);
    }
    this.draw(view, now, Math.min(0.1, elapsed));
  };

  private step(view: FootballView): void {
    const { input, onMove } = this.options;
    const { attack, isTall } = this;
    const buttons = input.take(isTall ? { x: attack, z: 0 } : { x: 0, z: -attack });
    if (!this.isPlaying || view.stage !== "play" || !input.isPresent) return;
    const me = this.tracker.me;
    const isRelease = me?.runner.holdsShoot === true && !buttons.shoot;
    if (isRelease && me.runner.charge > 0 && view.ball.owner === me.index)
      this.players[me.index]!.startKick();
    onMove(this.tracker.step(buttons));
  }

  private draw(view: FootballView, now: number, elapsed: number): void {
    const seconds = now / 1000;
    const tick = this.clock.at(now);
    const { tracker, recorder } = this;
    tracker.setPart(Math.min(1, this.budget / TICK_MS));
    tracker.decay(elapsed);

    const replayAge = view.stage === "goal" ? tick - view.since - CHEER_TICKS : -1;
    const film =
      replayAge >= 0 && recorder.has(view.since)
        ? recorder.at(view.since, clamp(replayAge / REPLAY_TICKS, 0, 1))
        : null;
    if (Boolean(film) !== this.isReplaying) {
      this.isReplaying = Boolean(film);
      this.options.onFrame(view, this.isReplaying);
    }

    const ball: Spot = film?.ball ?? tracker.ball(now);
    const isFire = film?.ball.isFire ?? view.ball.isFire;
    this.ball.update(ball.x, ball.y, ball.z, isFire);
    const goal = view.goals.at(-1);
    const winner =
      view.stage === "goal"
        ? goal!.team
        : view.stage === "over" && view.score[0] !== view.score[1]
          ? Number(view.score[1] > view.score[0])
          : null;
    const moodOf = (index: number): Scene => {
      if (film || view.stage === "play") return "play";
      if (winner === null) return "wait";
      return teamOf(index) === winner ? "cheer" : "sad";
    };
    this.players.forEach((player, index) => {
      const runner = film?.runners[index] ?? view.runners[index]!;
      player.update(film?.runners[index] ?? tracker.runner(index, now), runner, {
        seconds,
        elapsed: film ? elapsed * REPLAY_SPEED : elapsed,
        scene: moodOf(index),
        isHolding: !film && view.ball.owner === index && index % 5 === 0,
      });
    });
    this.markSeats(view, Boolean(film));
    this.trail(ball, isFire, now);
    this.excite(view, ball, elapsed, film !== null || winner !== null);
    this.arena.animate(seconds, elapsed, this.thrill);
    this.effects.update(elapsed);
    this.moveCamera(view, tick, ball, film !== null, seconds, elapsed);
    this.renderer.render(this.arena.scene, this.camera);
    this.placeAnchors(view, film !== null);
    drawRadar(this.options.radar, {
      view,
      ball,
      spots: this.players.map(({ group }) => group.position),
      attack: this.attack,
      isTall: this.isTall,
      mine: tracker.me?.index ?? null,
    });
  }

  /** Vòng sáng dưới chân: người của từng ghế, và mờ hơn là người sắp nhận đường chuyền. */
  private markSeats(view: FootballView, isReplay: boolean): void {
    const { colors, you } = this.options;
    const me = this.tracker.me;
    let target: number | null = null;
    if (me && view.stage === "play" && view.ball.owner === me.index)
      target = pickMate(view, me.index, me.runner.heading);
    this.players.forEach((player, index) => {
      const { seat } = view.runners[index]!;
      if (isReplay) player.setRing(null);
      else if (seat !== null)
        player.setRing(seat === you ? "#fff04a" : colors[seat]!, seat !== you);
      else player.setRing(index === target ? "#ffffff" : null, true);
    });
  }

  private trail({ x, y, z }: Spot, isFire: boolean, now: number): void {
    if (now - this.trailAt < 24) return;
    this.trailAt = now;
    const { ball } = this.view!;
    const isFlying = ball.shooter !== null || isFire;
    if (!isFlying) return;
    if (isFire) {
      this.effects.spark(
        [x, y + 0.3, z],
        { color: "#ff8a2a", spread: 1.6, size: 0.9, life: 0.45, growth: -0.8, gravity: -2 },
        4,
      );
      this.effects.puff([x, y + 0.3, z], { color: "#5b4a44", size: 0.4, alpha: 0.3, life: 0.6 });
    } else {
      this.effects.puff(
        [x, y + 0.3, z],
        { color: "#ffffff", spread: 0.1, size: 0.32, growth: -0.4, life: 0.32, alpha: 0.32 },
        1,
      );
    }
  }

  /** Bóng tới gần khung thành thì khán đài ồn dần lên. */
  private excite(view: FootballView, ball: Spot, elapsed: number, isParty: boolean): void {
    const near = clamp((Math.abs(ball.x) - 9) / 12, 0, 1) * 0.42;
    const goal = isParty ? 1 : view.stage === "play" ? near : 0.12;
    this.thrill += (goal - this.thrill) * (1 - Math.exp(-(goal > this.thrill ? 6 : 1.4) * elapsed));
    this.crowd.set(view.stage === "over" && !isParty ? 0.1 : this.thrill);
  }

  private moveCamera(
    view: FootballView,
    tick: number,
    ball: Spot,
    isReplay: boolean,
    seconds: number,
    elapsed: number,
  ): void {
    const { attack, isTall, camera, eye, aim } = this;
    const to = new Vector3();
    const look = new Vector3();
    let shot = "play";
    let rate = 4.5;
    const intro = view.stage === "kickoff" && view.since === 0 ? tick / INTRO_TICKS : 1;
    if (isReplay) {
      // Lần thì nhìn từ sau lưới, lần thì đứng sát đường biên.
      const goal = view.goals.at(-1)!;
      const side = attackOf(goal.team);
      const isBehind = view.goals.length % 2 === 1;
      shot = `replay${view.goals.length}`;
      rate = 5;
      if (isBehind) {
        to.set(side * (HALF_LENGTH + 4.1), 3.1, ball.z * 0.25 + 1.2);
        look.set(ball.x, ball.y * 0.7 + 0.7, ball.z);
      } else {
        to.set(side * (HALF_LENGTH - 6), 1.9, attack * (HALF_WIDTH - 1.2));
        look.set(ball.x, ball.y * 0.7 + 0.8, ball.z);
      }
    } else if (intro < 0.62) {
      // Mở màn: lượn một vòng quanh sân cho thấy khán đài.
      const angle = attack * (Math.PI / 2) - (1 - intro / 0.62) * 1.5;
      shot = "intro";
      to.set(Math.cos(angle) * 21, 5 + intro * 9, Math.sin(angle) * 12.6);
      look.set(-Math.cos(angle) * 5, 2.2, -Math.sin(angle) * 7);
    } else if (view.stage === "goal" || (view.stage === "over" && view.goals.length > 0)) {
      const goal = view.goals.at(-1)!;
      const hero = this.players[goal.isOwn ? view.ball.last! : goal.runner]!.group.position;
      shot = view.stage;
      rate = 3;
      const turn = view.stage === "over" ? seconds * 0.16 : attack * 0.6;
      const back = isTall ? 12 : 10.5;
      to.set(hero.x - Math.sin(turn) * back, 4.6, hero.z + Math.cos(turn) * back * attack);
      to.x = clamp(to.x, -HALF_LENGTH - 0.3, HALF_LENGTH + 0.3);
      to.z = clamp(to.z, -HALF_WIDTH - 0.3, HALF_WIDTH + 0.3);
      look.set(hero.x, 0.5, hero.z);
    } else if (isTall) {
      const x = clamp(ball.x, -HALF_LENGTH + 5, HALF_LENGTH - 9);
      to.set(x - attack * 15.5, 15.5, ball.z * 0.55);
      look.set(x + attack * 2.6, 0, ball.z * 0.72);
    } else {
      const me = this.tracker.me;
      const mine = me ? this.players[me.index]!.group.position : ball;
      // Bám theo bóng, nhích về phía người mình điều khiển và phía khung thành đối phương.
      const x = clamp(ball.x * 0.8 + mine.x * 0.2 + attack * 1.4, -14, 14);
      const z = ball.z * 0.34;
      to.set(x * 0.94, 13.8, z + attack * 23.5);
      look.set(x, 0, z - attack * 0.6);
    }
    const isCut =
      this.shot !== shot &&
      (this.shot === "" || this.shot.startsWith("replay") || shot !== "play" || this.calm);
    this.shot = shot;
    const ease = isCut ? 1 : 1 - Math.exp(-rate * elapsed);
    eye.lerp(to, ease);
    aim.lerp(look, ease);
    this.shake *= Math.exp(-7 * elapsed);
    const tremble = this.shake * 0.22;
    camera.position.set(
      eye.x + Math.sin(seconds * 73) * tremble,
      eye.y + Math.sin(seconds * 91) * tremble,
      eye.z,
    );
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    this.arena.clearView(eye.x, eye.z);
  }

  private placeAnchors(view: FootballView, isReplay: boolean): void {
    const { anchors, you } = this.options;
    const isHidden =
      isReplay || view.stage === "goal" || view.stage === "over" || this.shot === "intro";
    anchors.forEach((anchor, seat) => {
      const play = view.seats[seat];
      if (!anchor || !play) return;
      anchor.hidden = isHidden;
      if (isHidden) return;
      const isMe = seat === you;
      const index = isMe ? (this.tracker.me?.index ?? play.runner) : play.runner;
      const { x, z } = this.players[index]!.group.position;
      this.spot.set(x, 2.75, z).project(this.camera);
      const left = clamp(50 + this.spot.x * 50, 3, 97);
      const top = clamp(50 - this.spot.y * 50, 8, 94);
      anchor.style.transform = `translate(${(left * this.options.stage.clientWidth) / 100}px, ${(top * this.options.stage.clientHeight) / 100}px)`;
      if (!isMe) return;
      const runner = this.tracker.me?.runner ?? view.runners[index]!;
      const charge = runner.charge / FULL_CHARGE;
      anchor.style.setProperty("--charge", String(Math.min(1, charge)));
      anchor.dataset.charging = String(runner.charge > 0);
      anchor.dataset.over = String(runner.charge > OVER_CHARGE);
      anchor.style.setProperty("--stamina", String(runner.stamina / 100));
      anchor.dataset.tired = String(runner.isWinded);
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
    } else this.arena.dropShadows();
  }
}
