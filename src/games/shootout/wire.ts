import { createFighter, type Fighter } from "./fighter";
import { GUN_IDS } from "./guns";
import type { ShootoutState, Soldier } from "./match";

/**
 * Khung hình gửi 20 lần mỗi giây nên phải nhẹ: mỗi người là một dãy số theo thứ tự cố định, không kèm
 * tên trường.
 */
const BODY = [
  ...["x", "y", "z", "vx", "vy", "vz", "yaw", "pitch", "coyote", "roll", "rollRest"],
  ...["rollX", "rollZ", "ammo", "cooldown", "reload", "heat", "grenades", "throwing"],
] as readonly (keyof Fighter)[] as readonly NumberKey<Fighter>[];
const FLAGS = ["isGrounded", "isAiming", "isSprinting", "wasFiring"] as const;
const STATS = [
  ...["health", "armor", "shieldUntil", "powerUntil", "hurtAt", "score", "kills", "deaths"],
  ...["streak", "bestStreak", "chain", "killedAt"],
] as readonly (keyof Soldier)[] as readonly NumberKey<Soldier>[];
type NumberKey<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];

const short = (value: number) => Math.round(value * 1_000) / 1_000;

function pack({ body, ...soldier }: Soldier): number[] {
  const { extra } = body;
  const flags = FLAGS.reduce((sum, flag, bit) => sum + (body[flag] ? 2 ** bit : 0), 0);
  return [
    ...BODY.map((key) => short(body[key])),
    flags,
    GUN_IDS.indexOf(body.gun),
    extra ? GUN_IDS.indexOf(extra.gun) : 0,
    extra?.ammo ?? 0,
    extra?.reserve ?? 0,
    ...STATS.map((key) => short({ ...soldier, body }[key])),
    soldier.backAt ?? -1,
    soldier.nemesis ?? -1,
  ];
}

function unpack(numbers: readonly number[]): Soldier {
  let at = 0;
  const next = () => numbers[at++]!;
  const body = createFighter(0, 0, 0, 0);
  for (const key of BODY) body[key] = next();
  const flags = next();
  FLAGS.forEach((flag, bit) => (body[flag] = Math.floor(flags / 2 ** bit) % 2 === 1));
  body.gun = GUN_IDS[next()]!;
  const extra = GUN_IDS[next()]!;
  const [ammo, reserve] = [next(), next()];
  body.extra = extra === "rifle" ? null : { gun: extra, ammo, reserve };
  const stats = Object.fromEntries(STATS.map((key) => [key, next()])) as Record<
    NumberKey<Soldier>,
    number
  >;
  const [backAt, nemesis] = [next(), next()];
  return {
    ...stats,
    body,
    backAt: backAt < 0 ? null : backAt,
    nemesis: nemesis < 0 ? null : nemesis,
  };
}

type Hidden = "history" | "seats" | "nextEventId" | "nextShellId";
export type ShootoutView = Omit<ShootoutState, Hidden> & { acks: number[] };
export type ShootoutFrame = Omit<ShootoutView, "soldiers"> & { soldiers: number[][] };

export function packShootout({
  history: _history,
  seats,
  nextEventId: _nextEventId,
  nextShellId: _nextShellId,
  soldiers,
  ...rest
}: ShootoutState): ShootoutFrame {
  return { ...rest, acks: seats.map(({ ack }) => ack), soldiers: soldiers.map(pack) };
}

export const readShootout = (frame: ShootoutFrame): ShootoutView => ({
  ...frame,
  soldiers: frame.soldiers.map(unpack),
});
