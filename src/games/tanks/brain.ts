import type { BotLevel, Rng } from "../types";
import { clamp, wrapAngle } from "../shootout/world";
import { sideOf, type Foe, type GiftKind, type TanksState } from "./battle";
import { BASES, FIELDS, ROWS, lineBetween, tileAt, type Spot } from "./field";
import { driveDistance, isOpen, wayTo } from "./navigation";
import { alive, isHiddenFrom, isRival, type Body } from "./sight";
import { SPECS, STEP, TANK_KINDS, type Buttons, type Tank, type TankKind } from "./tank";

type Skill = {
  /** Mỗi nhịp quay nòng được bao nhiêu radian. */
  turn: number;
  /** Tay run, radian. */
  wobble: number;
  /** Bắn đón đầu đúng tới mức nào. */
  lead: number;
  /** Phần thời gian chịu bóp cò khi đã có mục tiêu. */
  trigger: number;
  dodge: number;
  skill: number;
};
export const SKILLS: Record<BotLevel, Skill> = {
  easy: { turn: 0.13, wobble: 0.2, lead: 0.2, trigger: 0.4, dodge: 0.08, skill: 0.25 },
  medium: { turn: 0.22, wobble: 0.1, lead: 0.65, trigger: 0.72, dodge: 0.45, skill: 0.6 },
  hard: { turn: 0.4, wobble: 0.035, lead: 1, trigger: 1, dodge: 0.9, skill: 1 },
};
/** Khoảng cách mỗi loại xe đánh hay nhất. */
const BEST_RANGE: Record<TankKind, number> = { scout: 5.5, ranger: 7.5, heavy: 8 };
const SIGHT = 17;

/** Số ngẫu nhiên giữ nguyên trong một quãng nhịp: máy đổi ý theo quãng chứ không theo từng nhịp. */
function whim({ tick, salt }: TanksState, every: number, id: number, topic: number): number {
  const value = Math.sin(
    (Math.floor(tick / every) * 12.9898 + (id + salt) * 78.233 + topic * 37.719) * 1.7,
  );
  return Math.abs((value * 43_758.5453) % 1);
}
const between = (from: Spot, to: Spot) => Math.hypot(to.x - from.x, to.z - from.z);
const angleTo = (from: Spot, to: Spot) => Math.atan2(to.z - from.z, to.x - from.x);

type Target = Body & { far: number; line: "clear" | "brick" };

/** Đối thủ đáng bắn nhất đang nhìn thấy. */
function pickTarget(state: TanksState, id: number, me: Tank): Target | null {
  let best: Target | null = null;
  let low = Infinity;
  for (const body of alive(state)) {
    if (!isRival(state, id, body.id)) continue;
    const far = between(me, body.tank);
    if (far > SIGHT) continue;
    const player = state.players[body.id];
    if (player && (state.tick < player.shieldUntil || isHiddenFrom(state, body.id, id))) continue;
    const line = lineBetween(state, me, body.tank);
    if (line === "wall") continue;
    const health = player
      ? player.health / SPECS[body.tank.kind].health
      : state.foes.find((foe) => foe.id === body.id)!.health / 200;
    const worth = far + (line === "brick" ? 7 : 0) + Math.min(1, health) * 3;
    if (worth < low) [best, low] = [{ ...body, far, line }, worth];
  }
  return best;
}

/** Quà này đáng chạy tới mức nào, tính bằng mét đường vòng chịu bỏ ra. */
function wantOf(kind: GiftKind, state: TanksState, seat: number): number {
  const { tank, health } = state.players[seat]!;
  if (kind === "repair") return (1 - health / SPECS[tank.kind].health) * 26;
  if (kind === "star") return tank.level < 3 ? 15 : 0;
  if (kind === "wall") {
    const base = state.bases.find(({ side }) => side === sideOf(state.mode, seat));
    return base ? 4 + (1 - base.health / base.healthMax) * 22 : 0;
  }
  return kind === "strike" ? 13 : 10;
}

function pickGift(state: TanksState, seat: number): Spot | null {
  const { tank } = state.players[seat]!;
  const { pickups } = FIELDS[state.map];
  let best: Spot | null = null;
  let top = 0;
  state.gifts.forEach(({ kind, backAt }, index) => {
    if (backAt !== 0) return;
    const spot = pickups[index]!;
    const far = driveDistance(state.map, tank, spot);
    if (far === null) return;
    // Đồng đội gần hơn thì nhường.
    const isTaken = state.players.some(
      ({ tank: other, backAt: gone }, mate) =>
        mate !== seat &&
        gone === null &&
        !isRival(state, seat, mate) &&
        between(other, spot) < between(tank, spot) - 0.5,
    );
    const worth = wantOf(kind, state, seat) - far - (isTaken ? 8 : 0);
    if (worth > top) [best, top] = [spot, worth];
  });
  return best;
}

/** Giữ căn cứ: xe địch qua vạch này đồng đội máy mới ra đón. */
const FRONT_LINE = 9;

/** Chỗ cần tới lúc này, và có đứng lại khi đã đủ gần không. */
function pickGoal(
  state: TanksState,
  seat: number,
  target: Target | null,
): { spot: Spot; stop: number } {
  const { mode, tick, players, bases } = state;
  const { tank, health } = players[seat]!;
  const gift = pickGift(state, seat);
  if (gift && (!target || health < SPECS[tank.kind].health * 0.4)) return { spot: gift, stop: 0 };
  const range = BEST_RANGE[tank.kind as TankKind];
  if (mode === "defend") {
    const home = BASES[0];
    // Đón chiếc gần căn cứ nhất; rảnh tay thì đứng thủ trước cửa. Không kéo lên tận chỗ địch ra
    // quân, vì thế thì người chơi chẳng còn gì mà bắn; trừ khi chỉ còn vài chiếc cuối.
    const isLastFew = state.foes.length + (state.siege?.queue.length ?? 0) <= 2;
    const threat = state.foes
      .filter((foe) => isLastFew || foe.tank.z > FRONT_LINE)
      .toSorted((a, b) => between(a.tank, home) - between(b.tank, home));
    const mine = threat[seat % Math.max(1, Math.min(3, threat.length))];
    if (mine) return { spot: mine.tank, stop: range };
    return { spot: { x: 9 + ((seat * 7) % 23), z: ROWS - 9 }, stop: 1 };
  }
  if (mode === "team") {
    const side = sideOf(mode, seat) as 0 | 1;
    const home = bases.find((base) => base.side === side);
    const isAlarm = home && tick - home.hurtAt < 60;
    const role = whim(state, 420, seat, 5);
    const isKeeper = role < (isAlarm ? 0.55 : 0.2);
    if (isKeeper) {
      const intruder = alive(state)
        .filter(({ id }) => isRival(state, seat, id) && !isHiddenFrom(state, id, seat))
        .find((body) => between(body.tank, BASES[side]) < 12);
      if (intruder) return { spot: intruder.tank, stop: range };
      return {
        spot: { x: BASES[side].x + (seat % 4 < 2 ? 6 : -6), z: side ? 6 : ROWS - 6 },
        stop: 1,
      };
    }
    if (role < 0.72) return { spot: BASES[side ? 0 : 1], stop: 6 };
  }
  if (target) return { spot: target.tank, stop: range };
  let prey: Spot | null = null;
  let low = Infinity;
  for (const { id, tank: other } of alive(state)) {
    if (!isRival(state, seat, id) || isHiddenFrom(state, id, seat)) continue;
    const far = between(tank, other) + whim(state, 160, seat, id) * 8;
    if (far < low) [prey, low] = [other, far];
  }
  if (prey) return { spot: prey, stop: range };
  const { pickups } = FIELDS[state.map];
  return { spot: pickups[Math.floor(whim(state, 200, seat, 3) * pickups.length)]!, stop: 1 };
}

/** Đạn địch sắp trúng thì né sang bên nào; `null` là không cần né. */
function dodge(state: TanksState, id: number, me: Tank): Spot | null {
  let soon = 0.75;
  let side: Spot | null = null;
  for (const shell of state.shells) {
    if (!isRival(state, id, shell.by)) continue;
    const [dx, dz] = [me.x - shell.x, me.z - shell.z];
    const speed = Math.hypot(shell.vx, shell.vz);
    const [ux, uz] = [shell.vx / speed, shell.vz / speed];
    const ahead = dx * ux + dz * uz;
    const when = ahead / speed;
    const off = dx * -uz + dz * ux;
    if (ahead < 0 || when > soon || Math.abs(off) > SPECS[me.kind].radius + 0.35) continue;
    soon = when;
    const turn = off >= 0 ? 1 : -1;
    side = { x: -uz * turn, z: ux * turn };
    if (!isOpen(state, { x: me.x + side.x * 1.2, z: me.z + side.z * 1.2 }))
      side = { x: -side.x, z: -side.z };
  }
  return side;
}

function lead(from: Tank, to: Tank, quality: number): Spot {
  const time = between(from, to) / SPECS[from.kind].shellSpeed;
  return { x: to.x + to.vx * time * quality, z: to.z + to.vz * time * quality };
}

const turnTo = (now: number, wish: number, most: number) =>
  wrapAngle(now + clamp(wrapAngle(wish - now), -most, most));

/** Gạch đang chắn ngay trước mũi xe, để bắn mở đường. */
function wallAhead(state: TanksState, me: Tank, way: Spot): Spot | null {
  const angle = angleTo(me, way);
  const ahead = { x: me.x + Math.cos(angle) * 1.5, z: me.z + Math.sin(angle) * 1.5 };
  if (isOpen(state, ahead)) return null;
  return lineBetween(state, me, {
    x: me.x + Math.cos(angle) * 3,
    z: me.z + Math.sin(angle) * 3,
  }) === "brick"
    ? { x: me.x + Math.cos(angle) * 3, z: me.z + Math.sin(angle) * 3 }
    : null;
}

export const pickKind = (rng: Rng): TankKind => TANK_KINDS[Math.floor(rng() * TANK_KINDS.length)]!;

/** Lệnh của máy cho một nhịp. */
export function think(state: TanksState, seat: number, skill: Skill, rng: Rng): Buttons {
  const me = state.players[seat]!.tank;
  const target = pickTarget(state, seat, me);
  const goal = pickGoal(state, seat, target);
  const enemyBase = state.bases.find(({ side }) => side !== sideOf(state.mode, seat));
  const far = between(me, goal.spot);
  let [x, z] = [0, 0];
  let way: Spot | null = null;
  const isClose = far < goal.stop && lineBetween(state, me, goal.spot) !== "wall";
  if (!isClose) {
    way = wayTo(state, me, goal.spot);
    const size = between(me, way) || 1;
    [x, z] = [(way.x - me.x) / size, (way.z - me.z) / size];
    if (far < 0.6) [x, z] = [0, 0];
  } else if (target) {
    // Đủ gần thì lượn ngang cho khó trúng, lùi ra nếu quá sát.
    const angle = angleTo(me, target.tank);
    const side = whim(state, 26, seat, 1) < 0.5 ? 1 : -1;
    const push = target.far < goal.stop * 0.55 ? -0.7 : 0;
    [x, z] = [
      -Math.sin(angle) * side + Math.cos(angle) * push,
      Math.cos(angle) * side + Math.sin(angle) * push,
    ];
    if (!isOpen(state, { x: me.x + x * 1.2, z: me.z + z * 1.2 })) [x, z] = [-x, -z];
  }
  const away = whim(state, 12, seat, 2) < skill.dodge ? dodge(state, seat, me) : null;
  if (away) [x, z] = [away.x, away.z];

  const noise = (whim(state, 9, seat, 4) - 0.5) * 2 * skill.wobble;
  let wish = way ? angleTo(me, way) : me.aim;
  let isAimed = false;
  let isWide = false;
  const wall = way && wallAhead(state, me, way);
  if (target && target.line === "clear") {
    const spot = lead(me, target.tank, skill.lead);
    wish = angleTo(me, spot) + noise;
    isAimed = whim(state, 14, seat, 6) < skill.trigger;
  } else if (
    enemyBase &&
    between(me, BASES[enemyBase.side]) < 13 &&
    lineBetween(state, me, BASES[enemyBase.side]) !== "wall"
  ) {
    wish = angleTo(me, BASES[enemyBase.side]);
    isAimed = true;
  } else if (wall) {
    wish = angleTo(me, wall);
    isAimed = true;
    isWide = true;
  } else if (target) {
    wish = angleTo(me, target.tank) + noise;
    isAimed = whim(state, 14, seat, 6) < skill.trigger * 0.6;
  }
  const aim = turnTo(me.aim, wish, skill.turn);
  const isOnMark = Math.abs(wrapAngle(wish - aim)) < (isWide ? 0.3 : 0.1);
  return {
    x: clamp(x, -1, 1),
    z: clamp(z, -1, 1),
    aim,
    fire: isAimed && isOnMark && !isMateAhead(state, seat, me, aim),
    skill:
      rng() < 0.12 * skill.skill &&
      wantsSkill(state, me, target, enemyBase && BASES[enemyBase.side], away),
  };
}

/** Đạn xuyên qua đồng đội được, nhưng đứng dí súng vào lưng nhau thì trông kỳ. */
function isMateAhead(state: TanksState, id: number, me: Tank, aim: number): boolean {
  return alive(state).some(({ id: other, tank }) => {
    if (other === id || isRival(state, id, other)) return false;
    const far = between(me, tank);
    return far < 2.6 && Math.abs(wrapAngle(angleTo(me, tank) - aim)) < 0.35;
  });
}

function wantsSkill(
  state: TanksState,
  me: Tank,
  target: Target | null,
  enemyBase: Spot | undefined,
  away: Spot | null,
): boolean {
  if (me.kind === "scout") {
    if (away) return true;
    return (
      target !== null &&
      target.far < 4 &&
      Math.abs(wrapAngle(angleTo(me, target.tank) - me.hull)) < 0.4
    );
  }
  if (me.kind === "heavy")
    return target !== null
      ? target.far > 2.5 && target.far < 11
      : enemyBase !== undefined && between(me, enemyBase) < 9;
  return target !== null ? target.far < 9 : tileAt(state.map, me.x, me.z) === "bridge";
}

/** Xe địch chậm và khờ hơn máy chơi, nhưng khôn dần theo từng đợt. */
export function thinkFoe(state: TanksState, foe: Foe, rng: Rng): Buttons {
  const { tank: me, id } = foe;
  const wave = state.siege?.wave ?? 1;
  const home = BASES[0];
  const target = pickTarget(state, id, me);
  const isTempted =
    target !== null && target.line === "clear" && target.far < (foe.isHunter ? 11 : 6);
  const prey = foe.isHunter
    ? alive(state)
        .filter((body) => isRival(state, id, body.id) && !isHiddenFrom(state, body.id, id))
        .toSorted((a, b) => between(me, a.tank) - between(me, b.tank))[0]?.tank
    : undefined;
  const goal: Spot = prey ?? home;
  const stop = prey ? 5 : 7;
  const isAtGoal = between(me, goal) < stop && lineBetween(state, me, goal) !== "wall";
  const way = wayTo(state, me, goal);
  const size = between(me, way) || 1;
  let [x, z] = isAtGoal ? [0, 0] : [(way.x - me.x) / size, (way.z - me.z) / size];
  // Xe đứng chôn chân thì dễ ăn quá: cứ vài giây lại nhích sang bên.
  if (isAtGoal && whim(state, 24, id, 1) < 0.5) {
    const angle = angleTo(me, goal);
    const side = whim(state, 48, id, 2) < 0.5 ? 1 : -1;
    [x, z] = [-Math.sin(angle) * side, Math.cos(angle) * side];
  }
  if (me.kind === "boss") [x, z] = clearBoss(state, me, x, z);

  const wall = wallAhead(state, me, way);
  let wish = angleTo(me, way);
  let isAimed = false;
  const noise = (whim(state, 11, id, 4) - 0.5) * Math.max(0.12, 0.42 - wave * 0.04);
  if (isTempted) {
    wish = angleTo(me, lead(me, target.tank, Math.min(0.9, wave * 0.1))) + noise;
    isAimed = true;
  } else if (between(me, home) < 12 && lineBetween(state, me, home) !== "wall") {
    wish = angleTo(me, home);
    isAimed = true;
  } else if (wall) {
    wish = angleTo(me, wall);
    isAimed = true;
  }
  const aim = turnTo(me.aim, wish, 0.14);
  const isOnMark = Math.abs(wrapAngle(wish - aim)) < 0.16;
  return { x, z, aim, fire: isAimed && isOnMark && rng() < 0.5, skill: false };
}

/** Trùm to quá khổ nên cứ lừ lừ thẳng tiến, ủi vỡ gạch trên đường. */
function clearBoss(state: TanksState, me: Tank, x: number, z: number): [number, number] {
  const ahead = { x: me.x + me.vx * STEP * 4, z: me.z + me.vz * STEP * 4 };
  return isOpen(state, ahead) ? [x, z] : [x * 0.8, z * 0.8];
}
