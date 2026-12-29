import { round } from "../shootout/world";
import { blockAt, stopsShell, type Ground, type Spot, type Tile } from "./field";
import type { Shell, ShellKind } from "./battle";
import { FOE_KINDS, LEVEL_MAX, SPECS, STEP, TWIN_LEVEL, ticksOf, type Tank } from "./tank";

/** Bán kính viên đạn khi xét trúng xe. */
export const SHELL_RADIUS = 0.16;
const SLICE = 0.28;
export const SHELL_LIFE = ticksOf(2.4);

/**
 * Những viên đạn bay ra trong một phát. Đạn xuất phát từ giữa xe chứ không từ đầu nòng: nòng thò qua
 * tường thì đạn vẫn nổ ở mặt tường bên này.
 */
export function launch(tank: Tank, kind: ShellKind): Omit<Shell, "id" | "by" | "until">[] {
  const { kind: model, aim, level } = tank;
  const { damage, shellSpeed } = SPECS[model];
  const isEnemy = (FOE_KINDS as readonly string[]).includes(model);
  const isTwin = kind === "shell" && !isEnemy && level >= TWIN_LEVEL;
  const speed = shellSpeed * (kind === "heavy" ? 0.95 : 1);
  const bounces = kind === "heavy" || isEnemy ? 0 : level >= LEVEL_MAX ? 2 : 1;
  const power = damage * (level >= LEVEL_MAX ? 1.2 : 1) * (isTwin ? 0.65 : 1);
  // Trùm bắn xoè ba viên.
  const lanes =
    model === "boss"
      ? [-0.24, 0, 0.24].map((turn) => ({ turn, side: 0 }))
      : (isTwin ? [-0.28, 0.28] : [0]).map((side) => ({ turn: 0, side }));
  return lanes.map(({ turn, side }) => ({
    kind,
    x: round(tank.x - Math.sin(aim) * side),
    z: round(tank.z + Math.cos(aim) * side),
    vx: round(Math.cos(aim + turn) * speed),
    vz: round(Math.sin(aim + turn) * speed),
    damage: power,
    bounces,
  }));
}

type Flying = Pick<Shell, "x" | "z" | "vx" | "vz" | "bounces">;
export type Flight<T> = { shell: T; path: Spot[]; bounced: boolean; hit: Tile | null; at: Spot };

/**
 * Bay một nhịp. `path` là các điểm đã đi qua để xét trúng xe, `hit` là thứ đã chặn viên đạn lại.
 * Trúng thép mà còn lượt nảy thì bật ra như bi chạm thành.
 */
export function flyShell<T extends Flying>(ground: Ground, shell: T): Flight<T> {
  let { x, z, vx, vz, bounces } = shell;
  const speed = Math.hypot(vx, vz);
  const slices = Math.ceil((speed * STEP) / SLICE);
  const path: Spot[] = [];
  let bounced = false;
  for (let slice = 0; slice < slices; slice++) {
    const [nextX, nextZ] = [x + (vx * STEP) / slices, z + (vz * STEP) / slices];
    const tile = blockAt(ground, Math.floor(nextX), Math.floor(nextZ));
    if (stopsShell(tile)) {
      const at = { x: round(nextX), z: round(nextZ) };
      if (tile !== "steel" || bounces <= 0)
        return {
          shell: { ...shell, x: round(x), z: round(z), vx, vz },
          path,
          bounced,
          hit: tile,
          at,
        };
      const hitsX = stopsShell(blockAt(ground, Math.floor(nextX), Math.floor(z)));
      const hitsZ = stopsShell(blockAt(ground, Math.floor(x), Math.floor(nextZ)));
      if (hitsX || !hitsZ) vx = -vx;
      if (hitsZ || !hitsX) vz = -vz;
      bounces--;
      bounced = true;
      continue;
    }
    [x, z] = [nextX, nextZ];
    path.push({ x, z });
  }
  const at = { x: round(x), z: round(z) };
  return { shell: { ...shell, ...at, vx, vz, bounces }, path, bounced, hit: null, at };
}
