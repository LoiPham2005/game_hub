import type { SnakeView } from "@/games/snake/game";
import { TICK_MS, placesOf, shrinkStart } from "@/games/snake/logic";

export type Row = { seat: number; place: number; mass: number; isOut: boolean };
export type Hud = {
  /** 3, 2, 1, rồi 0 là "chạy"; `null` khi không đếm. */
  count: number | null;
  seconds: number;
  isShrinking: boolean;
  showsShrink: boolean;
  isOver: boolean;
  rows: Row[];
  me: {
    mass: number;
    kills: number;
    effects: number;
    /** Giây nữa thì sống lại; `null` là đang sống. */
    respawn: number | null;
    killer: number | null;
  } | null;
};

const TOP = 5;
const PER_SECOND = 1000 / TICK_MS;

export const orderOf = ({ snakes }: SnakeView): number[] => {
  const places = placesOf(snakes);
  return snakes.map((_, seat) => seat).sort((a, b) => places[a]! - places[b]! || a - b);
};

export function hudOf(view: SnakeView, you: number | null): Hud {
  const { tick, endAt, overAt, snakes, events } = view;
  const places = placesOf(snakes);
  const rows = orderOf(view).map((seat): Row => {
    const { mass, respawnAt } = snakes[seat]!;
    return { seat, place: places[seat]!, mass, isOut: respawnAt !== null };
  });
  const mine = you === null ? null : snakes[you]!;
  const death = events.findLast((event) => event.type === "death" && event.seat === you);
  const shrinkAt = shrinkStart(view);
  return {
    count: tick < -60 || tick >= 14 ? null : Math.max(0, Math.ceil(-tick / PER_SECOND)),
    seconds: Math.max(0, Math.ceil((endAt - Math.max(0, tick)) / PER_SECOND)),
    isShrinking: tick >= shrinkAt,
    showsShrink: overAt === null && tick >= shrinkAt && tick < shrinkAt + 50,
    isOver: overAt !== null,
    // Đủ năm người đầu, thêm mình nếu đang xếp dưới.
    rows: rows.filter(({ seat }, index) => index < TOP || seat === you),
    me: mine && {
      mass: mine.mass,
      kills: mine.kills,
      effects: mine.effects,
      respawn:
        mine.respawnAt === null
          ? null
          : Math.max(1, Math.ceil((mine.respawnAt - tick) / PER_SECOND)),
      killer: death?.type === "death" ? death.by : null,
    },
  };
}
