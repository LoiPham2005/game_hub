import type { BotLevel, Rng } from "../types";
import type { Fighter } from "./battle";
import {
  CALM_ROUNDS,
  MIN_POWER,
  canUse,
  othersOf,
  type ArtilleryMove,
  type ArtilleryState,
} from "./logic";
import { WIDTH } from "./maps";
import {
  BODY_CENTER,
  BODY_RADIUS,
  MAX_WALK,
  glide,
  launch,
  touchesBody,
  walk,
  type Point,
} from "./physics";
import { Terrain } from "./terrain";
import { BLASTS, LIMITED, type WeaponId } from "./weapons";

/** Tính thử thô hơn server hai lần, vẫn đủ đúng để ngắm. */
const STEP = 1 / 60;
const MAX_STEPS = 60 * 9;

type Skill = {
  /** Số góc bắn thử với mỗi đối thủ. */
  tries: number;
  /** Tay run: lệch ngẫu nhiên quanh phát bắn đã chọn. */
  angleError: number;
  powerError: number;
  /** Có biết đi tìm chỗ tốt hơn không. */
  places: number;
  specialChance: number;
};
const SKILLS: Record<BotLevel, Skill> = {
  easy: { tries: 5, angleError: 7.5, powerError: 10, places: 1, specialChance: 0.2 },
  medium: { tries: 9, angleError: 4.3, powerError: 5.6, places: 2, specialChance: 0.4 },
  hard: { tries: 26, angleError: 1.1, powerError: 1.5, places: 4, specialChance: 0.6 },
};

type Impact = Point & { body: number | null; lost: boolean };
type Plan = { x: number; angle: number; power: number; score: number; impact: Impact };

export function chooseArtilleryMove(
  state: ArtilleryState,
  seat: number,
  level: BotLevel,
  rng: Rng,
): ArtilleryMove {
  const skill = SKILLS[level];
  const terrain = new Terrain(state.layers, state.craters);
  const me = state.players[seat]!;
  const others = othersOf(state.players, seat);

  // Đông người thì nhắm người còn khoẻ và đổi ý mỗi lượt, để không ai bị cả bàn dồn vào.
  const grudge = state.players.map(({ hp }) =>
    others.length === 1 ? 1 : (0.45 + (0.55 * hp) / 100) * (0.5 + rng() * 0.5),
  );

  const spots: Point[] = [{ x: me.x, y: me.y }];
  const wanted = [
    ...state.crates.filter(({ x }) => Math.abs(x - me.x) <= MAX_WALK).map(({ x }) => x),
    me.x + (rng() * 2 - 1) * MAX_WALK,
    me.x + (rng() * 2 - 1) * MAX_WALK,
  ].slice(0, skill.places - 1);
  for (const x of wanted) {
    const path = walk(terrain, me, x, others);
    spots.push({ x: path.at(-2)!, y: path.at(-1)! });
  }

  let best: Plan | null = null;
  for (const spot of spots) {
    const plan = aimFrom(state, terrain, seat, spot, grudge, skill.tries, rng);
    if (!plan) continue;
    const isCrate = state.crates.some(
      (crate) => Math.abs(crate.x - spot.x) < 30 && Math.abs(crate.y - spot.y) < 44,
    );
    if (isCrate) plan.score += 9;
    // Nước dâng thì chỗ cao đáng giá hơn.
    if (state.round >= CALM_ROUNDS - 1) plan.score += (me.y - spot.y) * 0.12;
    if (!best || plan.score > best.score) best = plan;
  }
  if (!best) return { x: me.x, angle: 90, power: 40, weapon: "shell" };

  // Càng về sau càng quen tay.
  const nerve = Math.max(0.6, 1.35 - state.round * 0.12);
  const shake = (size: number) => (rng() + rng() + rng() - 1.5) * 1.3 * size * nerve;
  return {
    x: best.x,
    angle: Math.max(-55, Math.min(235, best.angle + shake(skill.angleError))),
    power: Math.max(MIN_POWER, Math.min(100, best.power + shake(skill.powerError))),
    weapon: pickWeapon(state, me, seat, best, skill, rng),
  };
}

function pickWeapon(
  state: ArtilleryState,
  me: Fighter,
  seat: number,
  plan: Plan,
  { specialChance }: Skill,
  rng: Rng,
): WeaponId {
  const { impact } = plan;
  const away = Math.hypot(impact.x - plan.x, impact.y - me.y);
  const nearest = Math.min(
    ...othersOf(state.players, seat).map(({ x, y }) => Math.hypot(x - impact.x, y - impact.y)),
  );
  // Sao băng rải rộng 300, đứng gần quá là dính cả mình.
  if (canUse(me, "storm") && nearest < 130 && away > 330) return "storm";
  if (away < 170 || rng() > specialChance) return "shell";
  const usable = LIMITED.filter(
    (id) => id !== "kite" && canUse(me, id) && (id !== "bouncer" || impact.body !== null),
  );
  if (nearest > 110 && canUse(me, "drill")) return "drill";
  return usable.length > 0 ? usable[Math.floor(rng() * usable.length)]! : "shell";
}

/** Thử nhiều góc; mỗi góc dò lực sao cho đạn rơi đúng hoành độ của đối thủ. */
function aimFrom(
  state: ArtilleryState,
  terrain: Terrain,
  seat: number,
  spot: Point,
  grudge: readonly number[],
  tries: number,
  rng: Rng,
): Plan | null {
  let best: Plan | null = null;
  const consider = (angle: number, power: number): number => {
    const impact = simulate(state, terrain, seat, spot, angle, power);
    const score = judge(state, seat, spot, impact, grudge);
    if (!best || score > best.score) best = { x: spot.x, angle, power, score, impact };
    return impact.x;
  };
  state.players.forEach((target, index) => {
    if (index === seat || target.hp <= 0) return;
    const direction = target.x >= spot.x ? 1 : -1;
    for (let attempt = 0; attempt < tries; attempt++) {
      const lift = 18 + ((attempt + rng()) / tries) * 66;
      const angle = direction > 0 ? lift : 180 - lift;
      let [low, high] = [MIN_POWER, 100];
      for (let step = 0; step < 7; step++) {
        const power = (low + high) / 2;
        const landed = consider(angle, power);
        if ((landed - target.x) * direction < 0) low = power;
        else high = power;
      }
    }
  });
  return best;
}

function simulate(
  state: ArtilleryState,
  terrain: Terrain,
  seat: number,
  spot: Point,
  angle: number,
  power: number,
): Impact {
  const { map, wind, waterline, players } = state;
  const shell = launch(map, spot, angle, power);
  if (terrain.solid(shell.x, shell.y)) return { ...shell, body: null, lost: false };
  for (let step = 0; step < MAX_STEPS; step++) {
    glide(shell, map, wind, STEP);
    if (shell.y > waterline || shell.x < -300 || shell.x > WIDTH + 300) break;
    for (let index = 0; index < players.length; index++) {
      if (index === seat || players[index]!.hp <= 0) continue;
      if (touchesBody(shell, players[index]!)) {
        return { x: shell.x, y: shell.y, body: index, lost: false };
      }
    }
    if (terrain.solid(shell.x, shell.y)) {
      return { x: shell.x, y: shell.y, body: null, lost: false };
    }
  }
  return { x: shell.x, y: shell.y, body: null, lost: true };
}

/** Phát bắn đáng giá bao nhiêu: trúng địch thì cộng, dính mình thì trừ, trượt thì càng gần càng tốt. */
function judge(
  { players }: ArtilleryState,
  seat: number,
  spot: Point,
  { x, y, body, lost }: Impact,
  grudge: readonly number[],
): number {
  const { damage, reach } = BLASTS.shell;
  let score = 0;
  let nearest = Infinity;
  players.forEach((player, index) => {
    if (player.hp <= 0) return;
    const at = index === seat ? spot : player;
    const gap = Math.max(0, Math.hypot(at.x - x, at.y - BODY_CENTER - y) - BODY_RADIUS);
    if (index !== seat) nearest = Math.min(nearest, gap);
    if (lost || gap >= reach) return;
    const hurt = index === body ? damage * 1.2 : damage * (1 - (0.72 * gap) / reach);
    if (index === seat) score -= hurt * 1.4;
    else score += (hurt + (hurt >= player.hp ? 12 : 0)) * grudge[index]!;
  });
  return score - nearest * 0.05 - (lost ? 8 : 0);
}
