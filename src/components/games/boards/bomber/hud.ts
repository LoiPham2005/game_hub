import type { BomberView } from "@/games/bomber/game";
import { TICK_MS, rainTick } from "@/games/bomber/logic";

export type Hud = {
  /** 3, 2, 1, rồi 0 là "chạy"; `null` khi không đếm. */
  count: number | null;
  banner: "shrink" | "rain" | null;
  /** Giây còn lại trước khi sân thu hẹp. */
  seconds: number;
  over: boolean;
  players: {
    alive: boolean;
    bombs: number;
    fire: number;
    speed: number;
    kick: boolean;
    shield: boolean;
  }[];
};

const BANNER_TICKS = 60;

export function hudOf(view: BomberView): Hud {
  const { tick, shrinkAt, overAt, players } = view;
  const isShowing = (since: number) =>
    overAt === null && tick >= since && tick < since + BANNER_TICKS;
  return {
    count: tick < -60 || tick >= 16 ? null : Math.max(0, Math.ceil(-tick / 20)),
    banner: isShowing(rainTick(view)) ? "rain" : isShowing(shrinkAt - 20) ? "shrink" : null,
    seconds: Math.max(0, Math.ceil(((shrinkAt - Math.max(0, tick)) * TICK_MS) / 1000)),
    over: overAt !== null,
    players: players.map(({ alive, bombs, fire, speed, kick, shield }) => ({
      alive,
      bombs,
      fire,
      speed,
      kick,
      shield,
    })),
  };
}
