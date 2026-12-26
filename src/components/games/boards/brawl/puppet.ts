import type { ActionKind } from "@/games/brawl/fighter";
import { attackOf, isAttack, type AttackKind, type FighterId } from "@/games/brawl/moves";
import { drawBody, lookOf, type Look } from "./body";
import { INK, type Mood } from "./heads";
import { blend, easeOf, jointsOf, poseOf, type Joints, type Pose } from "./poses";
import { disc, line } from "../bomber/sprites";

type Ctx = CanvasRenderingContext2D;
/** Võ sĩ ở một thời điểm bất kỳ giữa hai nhịp. */
export type Actor = {
  id: FighterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  action: ActionKind;
  at: number;
  isDead: boolean;
};

const LIMB_OF: Partial<Record<AttackKind, "armB" | "armF" | "legF">> = {
  jab1: "armB",
  jab2: "armF",
  jab3: "armF",
  kick: "legF",
  sweep: "legF",
  upper: "armF",
  airkick: "legF",
};
const TRAIL_MS = 130;

/** Hình một võ sĩ: dáng đổi mượt, vệt đòn, gậy, hào quang. */
export class Puppet {
  x = 0;
  y = 0;
  private pose: Pose | null = null;
  private face = 1;
  private readonly look: Look;
  private trail: { x: number; y: number; at: number }[] = [];
  private joltUntil = 0;
  private joints: Joints | null = null;

  constructor(
    private readonly id: FighterId,
    isSecond: boolean,
  ) {
    this.look = lookOf(id, isSecond);
  }

  get glow(): string {
    return this.look.glow;
  }

  jolt(now: number): void {
    this.joltUntil = now + 130;
  }

  /** Vị trí trên hình của một chỗ trên người, theo toạ độ sàn đấu (y lên trên). */
  private spot([x, y]: readonly [number, number]): { x: number; y: number } {
    return { x: this.x + x * this.face, y: this.y - y };
  }

  update(actor: Actor, now: number, elapsedMs: number): void {
    const target = poseOf(this.id, actor.action, actor.at, actor.vy);
    const share = 1 - Math.exp(-elapsedMs / easeOf(this.id, actor.action, actor.at));
    this.pose = this.pose ? blend(this.pose, target, share) : target;
    // Dự đoán lệch thì kéo về êm; đi xa quá (hiệp mới) thì nhảy thẳng tới.
    const isFar = Math.hypot(actor.x - this.x, actor.y - this.y) > 170;
    const pull = isFar ? 1 : 1 - Math.exp(-elapsedMs / 16);
    this.x += (actor.x - this.x) * pull;
    this.y += (actor.y - this.y) * pull;
    this.face = actor.face;
    this.joints = jointsOf(this.pose);

    const limb = isAttack(actor.action) ? this.strikingLimb(actor) : null;
    if (limb) this.trail.push({ ...this.spot(this.joints[limb][2]), at: now });
    this.trail = this.trail.filter(({ at }) => now - at < TRAIL_MS);
  }

  private strikingLimb({ action, at }: Actor): "armB" | "armF" | "legF" | null {
    if (!isAttack(action)) return null;
    const { startup, active } = attackOf(this.id, action);
    if (at < startup - 1 || at > startup + Math.min(active, 6)) return null;
    if (action === "special" || action === "super") {
      return this.id === "crane" ? "legF" : this.id === "tiger" ? "armF" : null;
    }
    return LIMB_OF[action] ?? null;
  }

  drawShadow(ctx: Ctx): void {
    const size = Math.max(0.45, 1 - this.y / 420);
    ctx.globalAlpha = 0.3 * size;
    disc(ctx, this.x, 5, 52 * size, "#12091f", 10 * size);
    ctx.globalAlpha = 1;
  }

  draw(ctx: Ctx, actor: Actor, now: number, isCharged: boolean): void {
    if (!this.joints) return;
    const { action, at } = actor;
    const isSuper = action === "super";
    if (isCharged || isSuper) this.drawAura(ctx, now, isSuper);
    this.drawTrail(ctx, now, action);
    // Vừa trúng đòn thì rung người.
    const jolt = now < this.joltUntil ? Math.sin(now / 9) * 5 : 0;
    ctx.save();
    ctx.translate(this.x + jolt, -this.y);
    // Hạc xoáy tròn: lật mặt liên tục cho giống đang quay.
    const isSpinning =
      this.id === "crane" &&
      (action === "special" || isSuper) &&
      at > 2 &&
      at < (isSuper ? 17 : 10);
    const twist = isSpinning ? Math.cos(at * 1.9) : 1;
    ctx.scale(this.face * (Math.abs(twist) < 0.25 ? 0.25 * Math.sign(twist || 1) : twist), 1);
    drawBody(ctx, this.joints, {
      id: this.id,
      look: this.look,
      mood: moodOf(actor),
      drift: 0.25 + (actor.vx * this.face) / 24,
      time: now,
    });
    if (this.id === "monkey") this.drawStaff(ctx, actor);
    ctx.restore();
    if (action === "dizzy") this.drawStars(ctx, now);
    if (action === "block" || action === "guarded") this.drawGuard(ctx, action === "guarded");
  }

  private drawAura(ctx: Ctx, now: number, isStrong: boolean): void {
    const { glow } = this.look;
    for (let i = 0; i < (isStrong ? 9 : 5); i++) {
      const life = (now / (isStrong ? 420 : 760) + i * 0.37) % 1;
      const x = this.x + Math.sin(i * 2.4) * (isStrong ? 46 : 34);
      const tall = (isStrong ? 74 : 40) * (1 - life * 0.4);
      ctx.globalAlpha = (1 - life) * (isStrong ? 0.75 : 0.45);
      ctx.fillStyle = glow;
      ctx.beginPath();
      const y = -this.y - life * 130;
      ctx.moveTo(x - 11, y);
      ctx.quadraticCurveTo(x - 6, y - tall * 0.6, x, y - tall);
      ctx.quadraticCurveTo(x + 6, y - tall * 0.6, x + 11, y);
      ctx.quadraticCurveTo(x, y + 12, x - 11, y);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Dải sáng cong theo đường tay chân vừa quét. */
  private drawTrail(ctx: Ctx, now: number, action: ActionKind): void {
    const { trail } = this;
    if (trail.length < 2) return;
    const isBig = action === "special" || action === "super";
    const lanes = isBig && this.id === "tiger" ? [-20, 0, 20] : [0];
    for (const lane of lanes) {
      for (const [color, width] of [
        [this.look.glow, isBig && lanes.length === 1 ? 40 : 24],
        ["#ffffff", isBig && lanes.length === 1 ? 17 : 9],
      ] as const) {
        for (let i = 1; i < trail.length; i++) {
          const [a, b] = [trail[i - 1]!, trail[i]!];
          const left = 1 - (now - b.at) / TRAIL_MS;
          ctx.globalAlpha = left * 0.8;
          line(ctx, [a.x, -a.y + lane, b.x, -b.y + lane], Math.max(1, width * left), color);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawStaff(ctx: Ctx, { action, at }: Actor): void {
    if (action !== "special" && action !== "super") return;
    const attack = attackOf(this.id, action);
    const [hx, hy] = this.joints!.armF[2];
    const end = attack.startup + attack.active;
    const grown =
      at < attack.startup - 1 ? 0 : at < end + 1 ? 1 : Math.max(0, 1 - (at - end - 1) / 4);
    const tip = hx + 40 + (attack.reach - 60) * grown;
    const thick = action === "super" ? 30 : 13;
    const width = 8 + (thick - 8) * grown;
    line(ctx, [hx - 44, hy, tip, hy], width + 7, INK);
    line(ctx, [hx - 44, hy, tip, hy], width, "#d8232f");
    line(ctx, [hx - 44, hy - width * 0.22, tip, hy - width * 0.22], width * 0.22, "#ff7a7f");
    for (const x of [hx - 40, tip - 6]) line(ctx, [x - 10, hy, x + 8, hy], width + 1, "#ffd23e");
  }

  private drawStars(ctx: Ctx, now: number): void {
    const { x, y } = this.spot(this.joints!.head);
    for (let i = 0; i < 4; i++) {
      const turn = now / 210 + (i * Math.PI) / 2;
      star(ctx, x + Math.cos(turn) * 34, -y - 30 + Math.sin(turn) * 9, 8);
    }
  }

  private drawGuard(ctx: Ctx, isHit: boolean): void {
    ctx.globalAlpha = isHit ? 0.85 : 0.4;
    ctx.strokeStyle = "#bff3ff";
    ctx.lineWidth = isHit ? 10 : 5;
    ctx.lineCap = "round";
    const start = this.face > 0 ? -1 : Math.PI - 1;
    ctx.beginPath();
    ctx.ellipse(this.x + this.face * 8, -this.y - 88, 52, 84, 0, start, start + 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function star(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const far = i % 2 ? size * 0.45 : size;
    const turn = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(turn) * far, y + Math.sin(turn) * far);
  }
  ctx.closePath();
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = "#ffd23e";
  ctx.fill();
}

function moodOf({ action, isDead }: Actor): Mood {
  if (action === "dizzy" || (isDead && action === "down")) return "dizzy";
  if (action === "hurt" || action === "flung" || action === "down") return "hurt";
  return isAttack(action) || action === "dash" ? "fierce" : "calm";
}
