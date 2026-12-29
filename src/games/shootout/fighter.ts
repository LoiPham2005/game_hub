import { GRENADE_MAX, GUNS, type GunId } from "./guns";
import {
  STEP,
  add,
  clamp,
  directionOf,
  floorAt,
  raycast,
  round,
  type Block,
  type Point,
} from "./world";

export const RADIUS = 0.36;
export const BODY_HEIGHT = 1.5;
export const HEAD_AT = 1.68;
export const HEAD_RADIUS = 0.23;
export const EYE_AT = 1.62;
/** Lăn người thì thấp hẳn xuống. */
export const ROLL_HEIGHT = 0.95;

const WALK = 5.4;
const SPRINT = 7.6;
const AIM_PACE = 0.55;
const ROLL_SPEED = 11.5;
export const ROLL_TICKS = 8;
export const ROLL_COOLDOWN = 44;
const GRAVITY = 19;
const JUMP = 7.4;
/** Cao chừng này thì cứ bước lên, khỏi phải nhảy. */
export const STEP_UP = 0.45;
/** Rời mép rồi vẫn nhảy được trong mấy nhịp, và bấm nhảy sớm một chút vẫn ăn. */
const COYOTE = 2;
export const PITCH_MAX = 1.35;
const THROW_TICKS = 12;
export const SWITCH_TICKS = 7;

/** Lệnh của một nhịp. `x` là sang phải, `y` là tiến tới, so với hướng nhìn. */
export type Buttons = {
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  fire: boolean;
  aim: boolean;
  jump: boolean;
  roll: boolean;
  sprint: boolean;
  reload: boolean;
  grenade: boolean;
  swap: boolean;
  /** Đổi súng đang cầm lấy khẩu dưới chân. */
  take: boolean;
};
/** `at`: nhịp mà người chơi đang nhìn thấy đối thủ, để bù độ trễ mạng. */
export type ShootoutMove = Buttons & { seq: number; at: number };

/** Khẩu nhặt được ở ô thứ hai; ô thứ nhất luôn là súng trường. */
export type Extra = { gun: Exclude<GunId, "rifle">; ammo: number; reserve: number };

/** Phần mà cả server lẫn trình duyệt cùng tính, nên bấm là thấy chạy và bắn ngay. */
export type Fighter = Point & {
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  isGrounded: boolean;
  isAiming: boolean;
  isSprinting: boolean;
  coyote: number;
  /** Còn bao nhiêu nhịp lăn, và bao lâu nữa mới lăn tiếp được. */
  roll: number;
  rollRest: number;
  rollX: number;
  rollZ: number;
  gun: GunId;
  ammo: number;
  extra: Extra | null;
  /** Chờ giữa hai phát, và chờ nạp đạn. */
  cooldown: number;
  reload: number;
  heat: number;
  grenades: number;
  throwing: number;
  wasFiring: boolean;
};

export function createFighter(x: number, y: number, z: number, yaw: number): Fighter {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    isGrounded: true,
    isAiming: false,
    isSprinting: false,
    coyote: 0,
    roll: 0,
    rollRest: 0,
    rollX: 0,
    rollZ: 0,
    gun: "rifle",
    ammo: GUNS.rifle.magazine,
    extra: null,
    cooldown: 0,
    reload: 0,
    heat: 0,
    grenades: 2,
    throwing: 0,
    wasFiring: false,
  };
}

/** Đạn còn trong băng của khẩu đang cầm. */
export const ammoOf = ({ gun, ammo, extra }: Fighter) =>
  gun === "rifle" ? ammo : (extra?.ammo ?? 0);
export const reserveOf = ({ gun, extra }: Fighter) =>
  gun === "rifle" ? null : (extra?.reserve ?? 0);

/** Độ toả của phát kế tiếp, radian. */
export function spreadOf(fighter: Fighter): number {
  const { gun, isAiming, isGrounded, heat, vx, vz } = fighter;
  const { spread, aimSpread } = GUNS[gun];
  const moving = Math.min(1, Math.hypot(vx, vz) / SPRINT);
  const still = spread * (1 + heat * 2.4) + moving * 0.018 + (isGrounded ? 0 : 0.045);
  return isAiming ? still * aimSpread : still;
}

/**
 * Điểm ngang vai mà tia đạn đi ra. Máy quay nằm đúng trên đường này, lùi về sau, nên tâm ngắm chỉ
 * đâu là đạn tới đó.
 */
export function shoulderOf(fighter: Fighter, blocks: readonly Block[]): Point {
  const { yaw, pitch, isAiming, gun } = fighter;
  const isScoped = isAiming && gun === "sniper";
  const eye = { x: fighter.x, y: fighter.y + EYE_AT + (isScoped ? 0 : 0.06), z: fighter.z };
  // Bên phải theo hướng nhìn.
  const right = { x: -Math.cos(yaw), y: 0, z: Math.sin(yaw) };
  const side = isScoped ? 0.02 : isAiming ? 0.42 : 0.6;
  const room = raycast(blocks, eye, right, side + 0.2) - 0.2;
  const out = add(eye, right, clamp(room, 0, side));
  return pitch > 0 ? { ...out, y: out.y + pitch * 0.05 } : out;
}

type Outcome = { fighter: Fighter; shot: boolean; thrown: boolean };

/** Một nhịp: đi đứng, nhảy, lăn, rồi tới tay súng. `blocks` gồm cả thùng xăng còn nguyên. */
export function stepFighter(from: Fighter, move: Buttons, blocks: readonly Block[]): Outcome {
  const next = { ...from };
  next.yaw = move.yaw;
  next.pitch = clamp(move.pitch, -PITCH_MAX, PITCH_MAX);
  walk(next, move, blocks);
  return { fighter: next, ...handle(next, move) };
}

function walk(next: Fighter, move: Buttons, blocks: readonly Block[]): void {
  const size = Math.max(1, Math.hypot(move.x, move.y));
  const [side, ahead] = [move.x / size, move.y / size];
  const [sin, cos] = [Math.sin(next.yaw), Math.cos(next.yaw)];
  const toX = sin * ahead - cos * side;
  const toZ = cos * ahead + sin * side;
  const push = Math.hypot(toX, toZ);

  if (next.rollRest > 0) next.rollRest--;
  if (move.roll && next.rollRest === 0 && next.roll === 0) {
    next.roll = ROLL_TICKS;
    next.rollRest = ROLL_COOLDOWN;
    next.rollX = push > 0.1 ? toX / push : sin;
    next.rollZ = push > 0.1 ? toZ / push : cos;
  }
  const isRolling = next.roll > 0;
  next.isAiming = move.aim && !isRolling && next.reload === 0;
  next.isSprinting =
    move.sprint && ahead > 0.3 && !next.isAiming && !move.fire && next.throwing === 0;

  if (isRolling) {
    next.roll--;
    const speed = ROLL_SPEED * (0.55 + (0.45 * next.roll) / ROLL_TICKS);
    [next.vx, next.vz] = [next.rollX * speed, next.rollZ * speed];
  } else {
    const pace = GUNS[next.gun].pace * (next.isAiming ? AIM_PACE : 1);
    const speed = (next.isSprinting ? SPRINT : WALK) * pace;
    // Trên không thì khó đổi hướng hơn dưới đất.
    const grip = next.isGrounded ? 0.42 : 0.12;
    next.vx += (toX * speed - next.vx) * grip;
    next.vz += (toZ * speed - next.vz) * grip;
    if (push < 0.05 && Math.hypot(next.vx, next.vz) < 0.25) next.vx = next.vz = 0;
  }

  if (next.isGrounded) next.coyote = COYOTE;
  else if (next.coyote > 0) next.coyote--;
  if (move.jump && next.coyote > 0) {
    next.vy = JUMP;
    next.coyote = 0;
    next.isGrounded = false;
  }
  next.vy -= GRAVITY * STEP;

  slide(next, "x", next.vx * STEP, blocks);
  slide(next, "z", next.vz * STEP, blocks);
  next.y += next.vy * STEP;
  const reach = next.isGrounded && next.vy <= 0 ? STEP_UP : 0;
  const floor = floorAt(blocks, next.x, next.z, RADIUS - SKIN, next.y - next.vy * STEP + 0.01);
  // Đang xuống bậc thang thì dính theo bậc, không bay khỏi mép.
  if (next.vy <= 0 && next.y <= floor + reach) {
    next.y = floor;
    next.vy = 0;
    next.isGrounded = true;
  } else next.isGrounded = false;
  for (const key of ["x", "y", "z", "vx", "vy", "vz"] as const) next[key] = round(next[key]);
}

/** Chạm mép vì làm tròn số thì chưa tính là vướng. */
const SKIN = 0.02;

/** Đi theo một trục, gặp vật cản thì dừng sát mép, gặp bậc thấp thì bước lên. */
function slide(next: Fighter, axis: "x" | "z", by: number, blocks: readonly Block[]): void {
  if (by === 0) return;
  const old = next[axis];
  const [cross, size, crossSize] =
    axis === "x" ? (["z", "w", "d"] as const) : (["x", "d", "w"] as const);
  next[axis] += by;
  const hits = blocks.filter(
    (block) =>
      block.h > next.y + 0.001 &&
      Math.abs(next[axis] - block[axis]) < block[size] / 2 + RADIUS &&
      Math.abs(next[cross] - block[cross]) < block[crossSize] / 2 + RADIUS - SKIN &&
      // Đang đi ra xa thì cứ để đi.
      (block[axis] - old) * by > 0,
  );
  if (hits.length === 0) return;
  const top = Math.max(...hits.map(({ h }) => h));
  if (next.isGrounded && top - next.y <= STEP_UP) {
    next.y = top;
    return;
  }
  for (const block of hits) {
    if (next.isGrounded && block.h - next.y <= STEP_UP) continue;
    const edge = block[axis] - Math.sign(by) * (block[size] / 2 + RADIUS);
    // Lỡ nằm sâu bên trong thì đứng lại, đừng văng ngược ra.
    const stop = (edge - old) * by >= 0 ? edge : old;
    if ((next[axis] - stop) * by > 0) next[axis] = stop;
  }
  next[axis === "x" ? "vx" : "vz"] = 0;
}

function handle(next: Fighter, move: Buttons): { shot: boolean; thrown: boolean } {
  if (next.cooldown > 0) next.cooldown--;
  if (next.throwing > 0) next.throwing--;
  next.heat = round(Math.max(0, next.heat - 0.045));
  const isFresh = move.fire && !next.wasFiring;
  next.wasFiring = move.fire;

  if (move.swap && next.extra) {
    next.gun = next.gun === "rifle" ? next.extra.gun : "rifle";
    next.reload = 0;
    next.cooldown = Math.max(next.cooldown, SWITCH_TICKS);
  }
  if (next.reload > 0 && --next.reload === 0) fill(next);
  if (next.roll > 0) return { shot: false, thrown: false };

  if (move.grenade && next.grenades > 0 && next.throwing === 0) {
    next.grenades--;
    next.throwing = THROW_TICKS;
    next.reload = 0;
    next.cooldown = Math.max(next.cooldown, THROW_TICKS);
    return { shot: false, thrown: true };
  }

  const gun = GUNS[next.gun];
  const isEmpty = ammoOf(next) === 0;
  const wantsReload = move.reload && ammoOf(next) < gun.magazine;
  if (next.reload === 0 && next.cooldown === 0 && (isEmpty || wantsReload)) {
    if (reserveOf(next) !== 0) next.reload = gun.reloadTicks;
    else if (isEmpty) {
      // Khẩu nhặt được đã hết sạch đạn: vứt đi, rút lại súng trường.
      next.extra = null;
      next.gun = "rifle";
      next.cooldown = SWITCH_TICKS;
    }
  }
  const canFire = next.cooldown === 0 && next.reload === 0 && ammoOf(next) > 0;
  if (!canFire || !(gun.isAuto ? move.fire : isFresh)) return { shot: false, thrown: false };
  next.cooldown = gun.interval;
  next.heat = round(Math.min(1, next.heat + gun.heat));
  if (next.gun === "rifle") next.ammo--;
  else next.extra = { ...next.extra!, ammo: next.extra!.ammo - 1 };
  return { shot: true, thrown: false };
}

function fill(next: Fighter): void {
  const { magazine } = GUNS[next.gun];
  if (next.gun === "rifle") {
    next.ammo = magazine;
    return;
  }
  const extra = next.extra!;
  const taken = Math.min(magazine - extra.ammo, extra.reserve);
  next.extra = { ...extra, ammo: extra.ammo + taken, reserve: extra.reserve - taken };
}

export function giveGun(fighter: Fighter, gun: Extra["gun"]): Fighter {
  const { magazine, reserve } = GUNS[gun];
  const isSame = fighter.extra?.gun === gun;
  const extra = isSame ? { ...fighter.extra!, reserve } : { gun, ammo: magazine, reserve };
  return {
    ...fighter,
    extra,
    gun,
    reload: isSame && fighter.gun === gun ? fighter.reload : 0,
    cooldown: Math.max(fighter.cooldown, isSame ? 0 : SWITCH_TICKS),
  };
}

export const giveGrenades = (fighter: Fighter): Fighter => ({ ...fighter, grenades: GRENADE_MAX });

/** Chỗ máy quay có thể lùi tới sau vai mà không chui vào tường. */
export function cameraBack(
  shoulder: Point,
  yaw: number,
  pitch: number,
  blocks: readonly Block[],
  far: number,
): number {
  const ahead = directionOf(yaw, pitch);
  const back = { x: -ahead.x, y: -ahead.y, z: -ahead.z };
  return Math.max(0.1, raycast(blocks, shoulder, back, far + 0.25) - 0.25);
}
