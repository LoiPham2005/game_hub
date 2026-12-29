import type { Rng } from "../types";
import {
  BODY_HEIGHT,
  HEAD_AT,
  HEAD_RADIUS,
  RADIUS,
  ROLL_HEIGHT,
  shoulderOf,
  spreadOf,
  type Fighter,
} from "./fighter";
import { BLASTS, GRENADE_FUSE, GRENADE_SPEED, GUNS, ROCKET_SPEED, type BlastKind } from "./guns";
import { ARENAS, barrelBlock, type MapId } from "./maps";
import type { Shell, ShootoutState } from "./match";
import {
  STEP,
  add,
  canSee,
  directionOf,
  distance,
  rayBlock,
  raycast,
  round,
  type Block,
  type Point,
} from "./world";

const BODY_RADIUS = 0.42;
const SHELL_REACH = 0.12;
const GRENADE_GRAVITY = 17;

/** Vật cản cố định của bản đồ cộng với những thùng xăng còn nguyên. */
export function solidsOf(map: MapId, barrels: readonly { backAt: number }[]): Block[] {
  const { blocks, barrels: spots } = ARENAS[map];
  return [...blocks, ...spots.filter((_, i) => barrels[i]!.backAt === 0).map(barrelBlock)];
}

/** Tia trúng người: `null` là trượt. Đầu nhỏ hơn thân nhưng trúng thì đau hơn. */
export function rayBody(
  from: Point,
  along: Point,
  [x, y, z, isLow]: readonly [number, number, number, boolean],
): { far: number; isHead: boolean } | null {
  const height = isLow ? ROLL_HEIGHT : BODY_HEIGHT;
  const [dx, dz] = [from.x - x, from.z - z];
  let body: number | null = null;
  const flat = along.x * along.x + along.z * along.z;
  if (flat > 1e-9) {
    const half = dx * along.x + dz * along.z;
    const inside = half * half - flat * (dx * dx + dz * dz - BODY_RADIUS * BODY_RADIUS);
    if (inside >= 0) {
      const root = Math.sqrt(inside);
      let [enter, leave] = [(-half - root) / flat, (-half + root) / flat];
      if (Math.abs(along.y) > 1e-9) {
        const [a, b] = [(y - from.y) / along.y, (y + height - from.y) / along.y];
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      } else if (from.y < y || from.y > y + height) leave = -1;
      if (leave >= Math.max(0, enter)) body = Math.max(0, enter);
    }
  }
  if (!isLow) {
    const [ox, oy, oz] = [dx, from.y - (y + HEAD_AT), dz];
    const near = ox * along.x + oy * along.y + oz * along.z;
    const inside = near * near - (ox * ox + oy * oy + oz * oz - HEAD_RADIUS * HEAD_RADIUS);
    if (inside >= 0) {
      const far = -near - Math.sqrt(inside);
      if (far >= 0 && (body === null || far < body + 0.1)) return { far, isHead: true };
    }
  }
  return body === null ? null : { far: body, isHead: false };
}

/** Lệch tia đi trong một hình nón. */
function scatter(yaw: number, pitch: number, spread: number, rng: Rng): Point {
  const angle = rng() * Math.PI * 2;
  const off = Math.sqrt(rng()) * spread;
  return directionOf(
    yaw + (Math.cos(angle) * off) / Math.max(0.3, Math.cos(pitch)),
    pitch + Math.sin(angle) * off,
  );
}

export type Impact =
  | { on: "sky" | "wall"; at: Point }
  | { on: "barrel"; at: Point; barrel: number; damage: number }
  | { on: "body"; at: Point; seat: number; damage: number; isHead: boolean };

/** Bắn một phát; `spots` là vị trí mọi người lúc người bắn nhìn thấy họ. */
export function traceShot(
  fighter: Fighter,
  spots: readonly (readonly [number, number, number, boolean] | null)[],
  map: MapId,
  barrels: readonly { backAt: number }[],
  rng: Rng,
): { from: Point; impacts: Impact[] } {
  const { blocks, barrels: barrelSpots } = ARENAS[map];
  const gun = GUNS[fighter.gun];
  const from = shoulderOf(fighter, blocks);
  const spread = spreadOf(fighter);
  const impacts = Array.from({ length: gun.pellets }, (): Impact => {
    const along = scatter(fighter.yaw, fighter.pitch, spread, rng);
    let far = raycast(blocks, from, along, gun.reach);
    let impact: Impact = { on: far >= gun.reach ? "sky" : "wall", at: from };
    barrelSpots.forEach((spot, barrel) => {
      if (barrels[barrel]!.backAt !== 0) return;
      const hit = rayBlock(from, along, barrelBlock(spot));
      if (hit === null || hit >= far) return;
      far = hit;
      impact = { on: "barrel", at: from, barrel, damage: gun.damage };
    });
    spots.forEach((spot, seat) => {
      const hit = spot && rayBody(from, along, spot);
      if (!hit || hit.far >= far) return;
      far = hit.far;
      const fade = Math.max(0, far - gun.sure) / Math.max(1, gun.reach - gun.sure);
      const damage = gun.damage * (1 - fade / 2) * (hit.isHead ? gun.headshot : 1);
      impact = { on: "body", at: from, seat, damage, isHead: hit.isHead };
    });
    return { ...impact, at: add(from, along, far) };
  });
  return { from, impacts };
}

/** Sát thương nổ lên một người đứng ở `spot`; vật cản che kín thì không sao. */
export function blastDamage(
  kind: BlastKind,
  at: Point,
  spot: Point,
  blocks: readonly Block[],
): number {
  const { damage, radius } = BLASTS[kind];
  const chest = { ...spot, y: spot.y + 0.9 };
  const far = distance(at, chest);
  if (far >= radius) return 0;
  const from = { ...at, y: at.y + 0.15 };
  const isOpen = canSee(blocks, from, chest) || canSee(blocks, from, { ...spot, y: spot.y + 1.6 });
  return isOpen ? damage * (1 - Math.max(0, far - 1) / (radius - 1) / 1.25) : 0;
}

export function launch(state: ShootoutState, seat: number, kind: Shell["kind"]): Shell {
  const { body } = state.soldiers[seat]!;
  const { blocks } = ARENAS[state.map];
  const isGrenade = kind === "grenade";
  const speed = isGrenade ? GRENADE_SPEED : ROCKET_SPEED;
  const from = shoulderOf(body, blocks);
  // Lựu đạn ném hơi vồng lên để dễ qua đầu vật cản.
  const along = directionOf(body.yaw, body.pitch + (isGrenade ? 0.2 : 0));
  const out = add(from, along, Math.min(0.5, raycast(blocks, from, along, 0.6) - 0.1));
  return {
    id: state.nextShellId,
    kind,
    seat,
    ...out,
    vx: along.x * speed + (isGrenade ? body.vx * 0.5 : 0),
    vy: along.y * speed + (isGrenade ? 1.5 : 0),
    vz: along.z * speed + (isGrenade ? body.vz * 0.5 : 0),
    until: state.tick + (isGrenade ? GRENADE_FUSE : 80),
  };
}

/** Một nhịp bay. Trình duyệt chạy cùng hàm này để vẽ mượt giữa hai khung hình. */
export function stepShell(
  shell: Shell,
  blocks: readonly Block[],
): { shell: Shell; isHit: boolean; bounced: boolean } {
  const isGrenade = shell.kind === "grenade";
  const vy = shell.vy - (isGrenade ? GRENADE_GRAVITY * STEP : 0);
  const speed = Math.hypot(shell.vx, vy, shell.vz);
  if (speed < 0.05) return { shell, isHit: false, bounced: false };
  const along = { x: shell.vx / speed, y: vy / speed, z: shell.vz / speed };
  const reach = speed * STEP;
  const far = raycast(blocks, shell, along, reach + SHELL_REACH);
  const isHit = far < reach + SHELL_REACH;
  const at = add(shell, along, isHit ? Math.max(0, far - SHELL_REACH) : reach);
  const moved = { ...shell, x: round(at.x), y: round(at.y), z: round(at.z), vy };
  if (!isHit || !isGrenade) return { shell: moved, isHit, bounced: false };

  // Nảy theo mặt vừa chạm: dò xem mặt nào chắn đường.
  const blocked = (axis: "x" | "y" | "z") => {
    const sign = Math.sign(along[axis]);
    if (sign === 0) return false;
    const probe = { x: 0, y: 0, z: 0, [axis]: sign };
    return raycast(blocks, moved, probe, SHELL_REACH * 2.4) < SHELL_REACH * 2.3;
  };
  const isFloor = vy < 0 && blocked("y");
  const [flipX, flipZ] = [blocked("x"), blocked("z")];
  const drag = isFloor ? 0.62 : 0.8;
  const bounceY = isFloor ? (vy < -1.6 ? -vy * 0.42 : 0) : vy;
  return {
    shell: {
      ...moved,
      vx: shell.vx * drag * (flipX ? -0.55 : 1),
      vy: isFloor || flipX || flipZ ? bounceY : -vy * 0.4,
      vz: shell.vz * drag * (flipZ ? -0.55 : 1),
    },
    isHit,
    bounced: speed > 2.5,
  };
}

/** Đạn phóng lựu đụng người. */
export const shellTouches = (shell: Point, spot: Point) =>
  Math.hypot(shell.x - spot.x, shell.z - spot.z) < RADIUS + 0.35 &&
  shell.y > spot.y - 0.1 &&
  shell.y < spot.y + 1.95;
