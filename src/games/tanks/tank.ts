import { clamp, round, wrapAngle } from "../shootout/world";
import { BASE_RADIUS, COLUMNS, ROWS, blockAt, tileAt, type Ground, type Spot } from "./field";

export const TICK_MS = 50;
export const STEP = TICK_MS / 1000;
export const TICKS_PER_SECOND = 1000 / TICK_MS;
export const ticksOf = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);

export const TANK_KINDS = ["scout", "ranger", "heavy"] as const;
export type TankKind = (typeof TANK_KINDS)[number];
/** Xe địch trong chế độ giữ căn cứ. */
export const FOE_KINDS = ["grunt", "runner", "brute", "boss"] as const;
export type FoeKind = (typeof FOE_KINDS)[number];

export type Spec = {
  health: number;
  /** Mét mỗi giây. */
  speed: number;
  damage: number;
  /** Nhịp giữa hai phát. */
  reload: number;
  shellSpeed: number;
  radius: number;
  /** Nhịp chờ giữa hai lần dùng chiêu. */
  skillRest: number;
};
const TANK_RADIUS = 0.8;
export const SPECS: Record<TankKind | FoeKind, Spec> = {
  scout: {
    health: 85,
    speed: 6,
    damage: 21,
    reload: ticksOf(0.45),
    shellSpeed: 17,
    radius: TANK_RADIUS,
    skillRest: ticksOf(4),
  },
  ranger: {
    health: 115,
    speed: 4.9,
    damage: 33,
    reload: ticksOf(0.7),
    shellSpeed: 15.5,
    radius: TANK_RADIUS,
    skillRest: ticksOf(5),
  },
  heavy: {
    health: 165,
    speed: 3.9,
    damage: 46,
    reload: ticksOf(1),
    shellSpeed: 14,
    radius: TANK_RADIUS,
    skillRest: ticksOf(8),
  },
  grunt: {
    health: 60,
    speed: 2.9,
    damage: 15,
    reload: ticksOf(1.7),
    shellSpeed: 10.5,
    radius: TANK_RADIUS,
    skillRest: 0,
  },
  runner: {
    health: 40,
    speed: 4.8,
    damage: 11,
    reload: ticksOf(1.3),
    shellSpeed: 11.5,
    radius: TANK_RADIUS,
    skillRest: 0,
  },
  brute: {
    health: 190,
    speed: 2.2,
    damage: 28,
    reload: ticksOf(2.1),
    shellSpeed: 10,
    radius: TANK_RADIUS,
    skillRest: 0,
  },
  boss: {
    health: 900,
    speed: 1.6,
    damage: 24,
    reload: ticksOf(1.8),
    shellSpeed: 10.5,
    radius: 1.45,
    skillRest: 0,
  },
};

export const LEVEL_MAX = 3;
/** Từ bậc này bắn hai viên song song. */
export const TWIN_LEVEL = 2;
export const reloadOf = (kind: TankKind | FoeKind, level: number, isTurbo: boolean) =>
  Math.round(SPECS[kind].reload * (1 - level * 0.12) * (isTurbo ? 0.7 : 1));

export type Buttons = {
  /** Hướng chạy trên mặt sân, dài nhất là 1. */
  x: number;
  z: number;
  /** Hướng nòng, radian: 0 là +x, tăng dần về +z. */
  aim: number;
  fire: boolean;
  skill: boolean;
};
export type DriveMove = Buttons & { seq: number };

/** Phần của xe mà trình duyệt phải tự tính trước được khi vừa bấm nút. */
export type Tank = {
  kind: TankKind | FoeKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Hướng thân xe và hướng nòng. */
  hull: number;
  aim: number;
  /** Số nhịp còn phải chờ. */
  reload: number;
  skillRest: number;
  /** Số nhịp còn đang lao; hướng lao là hướng thân xe. */
  dash: number;
  /** Đang được tăng tốc. */
  isTurbo: boolean;
  level: number;
};

export const DASH_TICKS = 7;
const DASH_SPEED = 15.5;
const TURN = 8.5;
const GRIP = 11;
const ICE_GRIP = 1.7;
const TURBO = 1.35;

export function createTank(kind: Tank["kind"], { x, z }: Spot, facing: number, level = 0): Tank {
  return {
    kind,
    x,
    z,
    vx: 0,
    vz: 0,
    hull: facing,
    aim: facing,
    reload: 0,
    skillRest: 0,
    dash: 0,
    isTurbo: false,
    level,
  };
}

/** Trùm to hơn mọi ngõ trên sân, nên lúc chạy chỉ tính phần gầm; ăn đạn thì vẫn tính cả thân. */
export const girthOf = (kind: Tank["kind"]) => Math.min(0.95, SPECS[kind].radius);

/** Đẩy một hình tròn ra khỏi mọi ô chắn; góc tường thì trượt qua chứ không mắc lại. */
export function pushOut(ground: Ground, at: Spot, radius: number, bases: readonly Spot[]): Spot {
  let { x, z } = at;
  for (let pass = 0; pass < 3; pass++) {
    let isFree = true;
    x = clamp(x, radius, COLUMNS - radius);
    z = clamp(z, radius, ROWS - radius);
    for (let row = Math.floor(z - radius); row <= Math.floor(z + radius); row++)
      for (let column = Math.floor(x - radius); column <= Math.floor(x + radius); column++) {
        if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) continue;
        if (blockAt(ground, column, row) === null) continue;
        const [nx, nz] = [clamp(x, column, column + 1), clamp(z, row, row + 1)];
        let [dx, dz] = [x - nx, z - nz];
        let far = Math.hypot(dx, dz);
        if (far >= radius - 1e-6) continue;
        isFree = false;
        if (far < 1e-6) {
          // Tâm đã lọt vào trong ô: lùi về phía mép gần nhất.
          [dx, dz] = [x - column - 0.5, z - row - 0.5];
          if (Math.abs(dx) > Math.abs(dz)) x = column + 0.5 + Math.sign(dx || 1) * (0.5 + radius);
          else z = row + 0.5 + Math.sign(dz || 1) * (0.5 + radius);
          continue;
        }
        far = Math.max(far, 1e-6);
        x = nx + (dx / far) * radius;
        z = nz + (dz / far) * radius;
      }
    for (const base of bases) {
      const [dx, dz] = [x - base.x, z - base.z];
      const far = Math.hypot(dx, dz) || 1e-6;
      if (far >= radius + BASE_RADIUS) continue;
      isFree = false;
      x = base.x + (dx / far) * (radius + BASE_RADIUS);
      z = base.z + (dz / far) * (radius + BASE_RADIUS);
    }
    if (isFree) break;
  }
  return { x, z };
}

type Around = {
  ground: Ground;
  bases: readonly Spot[];
  others: readonly (Spot & { radius: number })[];
};
export type StepResult = { tank: Tank; shot: boolean; skill: boolean };

/** Một nhịp chạy của xe. Server và trình duyệt chạy chung hàm này nên bấm là thấy xe đi ngay. */
export function stepTank(
  tank: Tank,
  buttons: Buttons,
  { ground, bases, others }: Around,
): StepResult {
  const spec = SPECS[tank.kind];
  const push = Math.min(1, Math.hypot(buttons.x, buttons.z));
  const next = {
    ...tank,
    aim: round(wrapAngle(buttons.aim)),
    reload: Math.max(0, tank.reload - 1),
    skillRest: Math.max(0, tank.skillRest - 1),
    dash: Math.max(0, tank.dash - 1),
  };
  const isIcy = tileAt(ground.map, tank.x, tank.z) === "ice";

  const skill = buttons.skill && next.skillRest === 0 && spec.skillRest > 0;
  if (skill) {
    next.skillRest = spec.skillRest;
    if (tank.kind === "scout") {
      next.dash = DASH_TICKS;
      if (push > 0.2) next.hull = Math.atan2(buttons.z, buttons.x);
    }
  }
  const shot = buttons.fire && next.reload === 0 && !(skill && tank.kind === "heavy");
  if (shot) next.reload = reloadOf(tank.kind, tank.level, tank.isTurbo);

  if (next.dash > 0) {
    next.vx = Math.cos(next.hull) * DASH_SPEED;
    next.vz = Math.sin(next.hull) * DASH_SPEED;
  } else {
    let pace = 0;
    if (push > 0.05) {
      const wish = Math.atan2(buttons.z, buttons.x);
      // Xe lùi được, nên quay về phía đầu nào gần hơn.
      const off = wrapAngle(wish - next.hull);
      const turn = Math.abs(off) > Math.PI / 2 + 0.2 ? wrapAngle(off + Math.PI) : off;
      next.hull = wrapAngle(next.hull + clamp(turn, -TURN * STEP, TURN * STEP));
      const left = wrapAngle(wish - next.hull);
      pace =
        spec.speed * push * (tank.isTurbo ? TURBO : 1) * Math.max(0.35, Math.abs(Math.cos(left)));
    }
    const grip = 1 - Math.exp(-(isIcy ? ICE_GRIP : GRIP) * STEP);
    const size = Math.max(push, 1e-6);
    next.vx = tank.vx + ((push > 0.05 ? (buttons.x / size) * pace : 0) - tank.vx) * grip;
    next.vz = tank.vz + ((push > 0.05 ? (buttons.z / size) * pace : 0) - tank.vz) * grip;
  }

  const slices = next.dash > 0 ? 3 : 1;
  let at: Spot = tank;
  for (let slice = 0; slice < slices; slice++) {
    let [x, z] = [at.x + (next.vx * STEP) / slices, at.z + (next.vz * STEP) / slices];
    for (const other of others) {
      const need = spec.radius + other.radius;
      const [dx, dz] = [x - other.x, z - other.z];
      const far = Math.hypot(dx, dz) || 1e-6;
      const was = Math.hypot(at.x - other.x, at.z - other.z);
      // Lỡ chồng lên nhau rồi thì chỉ cấm tiến sâu thêm, còn đường ra vẫn mở.
      const gap = Math.min(need, Math.max(was, 0.05));
      if (far >= gap) continue;
      [x, z] = [other.x + (dx / far) * gap, other.z + (dz / far) * gap];
    }
    at = pushOut(ground, { x, z }, girthOf(tank.kind), bases);
  }
  // Vướng tường thì mất đà theo hướng đó, kẻo thả ra là vọt đi.
  const [realX, realZ] = [(at.x - tank.x) / STEP, (at.z - tank.z) / STEP];
  if (Math.abs(realX) < Math.abs(next.vx)) next.vx = realX;
  if (Math.abs(realZ) < Math.abs(next.vz)) next.vz = realZ;
  const isStuck = next.dash > 0 && Math.hypot(realX, realZ) < DASH_SPEED * 0.25;
  return {
    tank: {
      ...next,
      dash: isStuck ? 0 : next.dash,
      hull: round(next.hull),
      x: round(at.x),
      z: round(at.z),
      vx: round(next.vx),
      vz: round(next.vz),
    },
    shot,
    skill,
  };
}

export const MUZZLE = 1.15;
export const muzzleOf = ({ x, z, aim, kind }: Tank, side = 0): Spot => {
  const reach = MUZZLE * (kind === "boss" ? 1.8 : 1);
  return {
    x: x + Math.cos(aim) * reach - Math.sin(aim) * side,
    z: z + Math.sin(aim) * reach + Math.cos(aim) * side,
  };
};
