import type { BotLevel, Rng } from "../types";
import { EYE_AT, HEAD_AT, ammoOf, shoulderOf, type Buttons } from "./fighter";
import { GRENADE_SPEED, GUNS, ROCKET_SPEED, type GunId } from "./guns";
import { ARENAS, type PickupKind } from "./maps";
import { areRivals, type ShootoutState } from "./match";
import { isBlocked, walkDistance, wayTo } from "./navigation";
import { STEP, aimAt, canSee, clamp, distance, wrapAngle, type Point } from "./world";

type Skill = {
  /** Thấy thế giới chậm bao nhiêu nhịp. */
  react: number;
  /** Mỗi nhịp xoay được bao nhiêu phần quãng lệch, và nhiều nhất bao nhiêu radian. */
  turn: number;
  turnMax: number;
  /** Tay run, radian. */
  wobble: number;
  /** Phần thời gian chịu bóp cò khi đã có mục tiêu. */
  trigger: number;
  head: number;
  dodge: number;
  grenade: number;
  /** Góc nhìn mỗi bên, radian. */
  sight: number;
};

export const SKILLS: Record<BotLevel, Skill> = {
  easy: {
    react: 10,
    turn: 0.16,
    turnMax: 0.16,
    wobble: 0.085,
    trigger: 0.42,
    head: 0,
    dodge: 0.1,
    grenade: 0.15,
    sight: 0.95,
  },
  medium: {
    react: 7,
    turn: 0.26,
    turnMax: 0.28,
    wobble: 0.045,
    trigger: 0.66,
    head: 0.12,
    dodge: 0.4,
    grenade: 0.4,
    sight: 1.2,
  },
  hard: {
    react: 4,
    turn: 0.42,
    turnMax: 0.5,
    wobble: 0.021,
    trigger: 0.92,
    head: 0.4,
    dodge: 0.8,
    grenade: 0.7,
    sight: 1.5,
  },
};

/** Khoảng cách mỗi khẩu đánh hay nhất. */
const BEST_RANGE: Record<GunId, number> = { rifle: 13, smg: 7, shotgun: 4, sniper: 20, rocket: 11 };
const IDLE: Buttons = {
  x: 0,
  y: 0,
  yaw: 0,
  pitch: 0,
  fire: false,
  aim: false,
  jump: false,
  roll: false,
  sprint: false,
  reload: false,
  grenade: false,
  swap: false,
  take: false,
};

/** Số ngẫu nhiên giữ nguyên trong một quãng nhịp: máy đổi ý theo quãng chứ không theo từng nhịp. */
function whim(tick: number, every: number, seat: number, salt: number): number {
  const value = Math.sin(
    (Math.floor(tick / every) * 12.9898 + seat * 78.233 + salt * 37.719) * 1.7,
  );
  return Math.abs((value * 43_758.5453) % 1);
}

type Foe = { seat: number; at: Point; vx: number; vz: number; far: number; isLow: boolean };

/** Đối thủ đang nhìn thấy, theo hình ảnh trễ mất `react` nhịp. */
function pickFoe(state: ShootoutState, seat: number, skill: Skill): Foe | null {
  const { history, soldiers, map, mode, tick, wanted } = state;
  const { blocks } = ARENAS[map];
  const me = soldiers[seat]!;
  const seen = history.at(-1 - skill.react) ?? history[0];
  const older = history.at(-4 - skill.react) ?? history[0];
  if (!seen || !older) return null;
  const eye = { x: me.body.x, y: me.body.y + EYE_AT, z: me.body.z };
  const isAlert = tick - me.hurtAt < 20;
  let best: Foe | null = null;
  let low = Infinity;
  seen.spots.forEach((spot, other) => {
    if (!spot || soldiers[other]!.backAt !== null || !areRivals(mode, seat, other)) return;
    const [x, y, z, isLow] = spot;
    const at = { x, y, z };
    const far = distance(me.body, at);
    const off = Math.abs(wrapAngle(aimAt(eye, at).yaw - me.body.yaw));
    if (off > skill.sight && far > 5 && !isAlert) return;
    const isOpen =
      canSee(blocks, eye, { x, y: y + 1.1, z }) || canSee(blocks, eye, { x, y: y + HEAD_AT, z });
    if (!isOpen) return;
    const worth = far + off * 6 - (wanted === other ? 4 : 0);
    if (worth >= low) return;
    low = worth;
    const past = older.spots[other];
    const span = Math.max(1, seen.tick - older.tick) * STEP;
    best = {
      seat: other,
      at,
      far,
      isLow,
      vx: past ? (x - past[0]) / span : 0,
      vz: past ? (z - past[2]) / span : 0,
    };
  });
  return best;
}

/** Vật phẩm này đáng chạy tới mức nào. */
function wantOf(kind: PickupKind, state: ShootoutState, seat: number): number {
  const { body, health, armor } = state.soldiers[seat]!;
  if (kind === "medkit") return health < 60 ? 34 : health < 85 ? 10 : 0;
  if (kind === "armor") return armor < 25 ? 15 : 0;
  if (kind === "grenades") return body.grenades === 0 ? 10 : 0;
  if (kind === "power") return 24;
  if (body.extra) return 0;
  return kind === "rocket" ? 20 : 15;
}

/** Không thấy ai: nhặt đồ gần, không thì lần tới chỗ đối thủ. */
function pickGoal(state: ShootoutState, seat: number): { x: number; z: number } {
  const { map, mode, soldiers, pickups, tick } = state;
  const { body } = soldiers[seat]!;
  let goal: { x: number; z: number } = { x: 0, z: 0 };
  let top = -Infinity;
  ARENAS[map].pickups.forEach((spot, index) => {
    const want = pickups[index] === 0 ? wantOf(spot.kind, state, seat) : 0;
    if (want === 0) return;
    const far = walkDistance(map, body, spot);
    if (far !== null && want - far > top) [goal, top] = [spot, want - far];
  });
  soldiers.forEach((other, index) => {
    if (other.backAt !== null || !areRivals(mode, seat, index)) return;
    // Chỉ biết áng chừng, và mỗi máy thích đuổi một người khác nhau.
    const x = Math.round(other.body.x / 3) * 3;
    const z = Math.round(other.body.z / 3) * 3;
    const far = walkDistance(map, body, { x, z });
    if (far === null) return;
    const worth = 8 - far * 0.6 + whim(tick, 160, seat, index) * 9;
    if (worth > top) [goal, top] = [{ x, z }, worth];
  });
  return goal;
}

/** Một nhịp suy nghĩ của máy: nhìn, quay súng, chạy, bóp cò. */
export function think(state: ShootoutState, seat: number, skill: Skill, rng: Rng): Buttons {
  const { map, soldiers, tick } = state;
  const { blocks } = ARENAS[map];
  const { body, health, hurtAt } = soldiers[seat]!;
  const foe = pickFoe(state, seat, skill);
  const turn = (goal: { yaw: number; pitch: number }, pace: number) => ({
    yaw: wrapAngle(
      body.yaw + clamp(wrapAngle(goal.yaw - body.yaw) * pace, -skill.turnMax, skill.turnMax),
    ),
    pitch: body.pitch + clamp((goal.pitch - body.pitch) * pace, -skill.turnMax, skill.turnMax),
  });
  const run = (to: { x: number; z: number }, yaw: number) => {
    const angle = Math.atan2(to.x - body.x, to.z - body.z) - yaw;
    return { x: -Math.sin(angle), y: Math.cos(angle) };
  };
  const speed = Math.hypot(body.vx, body.vz);
  const isStuck = speed < 0.8 && whim(tick, 12, seat, 5) < 0.4;

  if (!foe) {
    const goal = pickGoal(state, seat);
    const way = wayTo(map, body, goal);
    const isHurt = tick - hurtAt < 12;
    const ahead = aimAt(body, { ...way, y: body.y });
    // Đang bị bắn mà chưa thấy ai thì quay lại tìm.
    const look = isHurt ? { yaw: body.yaw + 1.2, pitch: 0 } : { yaw: ahead.yaw, pitch: 0 };
    const { yaw, pitch } = turn(look, 0.35);
    const isLow = ammoOf(body) < GUNS[body.gun].magazine * 0.5;
    const isFacing = Math.abs(wrapAngle(yaw - ahead.yaw)) < 0.6;
    return {
      ...IDLE,
      ...run(way, yaw),
      yaw,
      pitch,
      jump: way.jump && Math.hypot(way.x - body.x, way.z - body.z) < 1.3 ? true : isStuck,
      sprint: isFacing && !isLow,
      reload: isLow,
      // Cầm sẵn khẩu nhặt được, trừ súng phóng lựu để dành.
      swap: body.extra !== null && body.gun === "rifle" && rng() < 0.05,
    };
  }

  const gun = GUNS[body.gun];
  const isRocket = body.gun === "rocket";
  const late =
    skill.react * STEP * 0.75 +
    (isRocket ? foe.far / ROCKET_SPEED : 0) +
    whim(tick, 30, seat, 1) * 0.06;
  const wantsHead = !foe.isLow && whim(tick, 40, seat, 2) < skill.head;
  const height = isRocket ? 0.25 : foe.isLow ? 0.5 : wantsHead ? HEAD_AT : 1.05;
  const point = {
    x: foe.at.x + foe.vx * late,
    y: foe.at.y + height,
    z: foe.at.z + foe.vz * late,
  };
  const from = shoulderOf(body, blocks);
  const shake = (salt: number) =>
    (Math.sin(tick * 0.19 + seat * 7 + salt) + Math.sin(tick * 0.083 + seat * 3 + salt * 2)) *
    skill.wobble *
    0.5;
  const exact = aimAt(from, point);
  const aim = turn({ yaw: exact.yaw + shake(1), pitch: exact.pitch + shake(4) * 0.6 }, skill.turn);
  const off = Math.hypot(wrapAngle(aim.yaw - exact.yaw), aim.pitch - exact.pitch);
  const size = 0.55 / Math.max(1.5, foe.far);

  const range = BEST_RANGE[body.gun];
  const wish = whim(tick, 17, seat, 3) < 0.5 ? -1 : 1;
  const isWalled = isBlocked(map, body, -Math.cos(body.yaw) * wish, Math.sin(body.yaw) * wish);
  const side = isWalled ? -wish : wish;
  const isWeak = health < 35;
  const close = foe.far > range * 1.35 ? 1 : foe.far < range * 0.55 ? -1 : 0;
  let steer = { x: side * (0.4 + skill.dodge * 0.6), y: isWeak ? -1 : close };
  // Quá xa thì chạy theo đường, đừng đâm thẳng vào tường.
  if (close > 0) {
    const way = wayTo(map, body, foe.at);
    const straight = run(way, aim.yaw);
    steer = { x: straight.x + steer.x * 0.5, y: straight.y };
  }
  steer = { x: clamp(steer.x, -1, 1), y: clamp(steer.y, -1, 1) };
  const wasHurt = tick - hurtAt < 5;
  const canUse = foe.far < gun.reach * 0.85;
  const isBurst = whim(tick, 5, seat, 6) < skill.trigger;
  const isEmptySoon = ammoOf(body) === 0 && body.reload === 0;
  const throwsNow =
    body.grenades > 0 &&
    foe.far > 7 &&
    foe.far < 13 &&
    whim(tick, 70, seat, 7) < skill.grenade * 0.35;
  if (throwsNow && off < 0.2) {
    const lift = 0.5 * Math.asin(clamp((foe.far * 17) / GRENADE_SPEED ** 2, 0, 1)) - 0.28;
    return { ...IDLE, ...steer, yaw: aim.yaw, pitch: lift, grenade: true };
  }
  const swapsAway = isRocket && foe.far < 4.5;
  const swapsIn =
    body.gun === "rifle" &&
    body.extra !== null &&
    Math.abs(BEST_RANGE[body.extra.gun] - foe.far) < Math.abs(range - foe.far) - 3 &&
    body.cooldown === 0;
  return {
    ...IDLE,
    ...aim,
    ...steer,
    aim: foe.far > 9 && !wasHurt,
    fire:
      off < Math.max(size, gun.spread) * 1.25 &&
      canUse &&
      isBurst &&
      // Súng bắn từng phát thì phải nhả cò ra.
      (gun.isAuto || !body.wasFiring),
    roll: wasHurt && whim(tick, 22, seat, 8) < skill.dodge * 0.4,
    jump: isStuck || (whim(tick, 26, seat, 9) < skill.dodge * 0.18 && foe.far < 14),
    swap: (swapsAway || swapsIn) && rng() < 0.3,
    reload: isEmptySoon,
  };
}
