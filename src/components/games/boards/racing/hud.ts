import { orderOf, type RacingView } from "@/games/racing/logic";
import type { ItemKind } from "@/games/racing/physics";
import { LAPS } from "@/games/racing/tracks";

export const ITEM_ICONS: Record<ItemKind, string> = {
  turbo: "🔥",
  banana: "🍌",
  rocket: "🚀",
  shield: "🛡️",
  storm: "⚡",
};

/** Phần chữ của màn chơi. Đổi vài lần mỗi giây là cùng nên để React vẽ; số chạy liên tục thì không. */
export type Hud = {
  /** 3, 2, 1, rồi 0 là "chạy"; `null` khi không đếm. */
  count: number | null;
  /** Ghế theo thứ tự dẫn đầu. */
  order: number[];
  lap: number;
  isLastLap: boolean;
  item: ItemKind | null;
  isShielded: boolean;
  /** Giây còn lại để về đích, sau khi có người về nhất. */
  closing: number | null;
  /** Thời gian về đích của từng ghế, tính bằng giây. */
  times: (number | null)[];
  isDone: boolean;
  isOver: boolean;
};

export function hudOf(view: RacingView, seat: number | null): Hud {
  const { tick, cars, deadline, overAt, places } = view;
  const me = seat === null ? null : cars[seat]!;
  const order = places ? cars.map((_, i) => places.indexOf(i + 1)) : orderOf(cars);
  const focus = me ?? cars[order[0]!]!;
  const isOver = overAt !== null;
  return {
    count: tick < -60 || tick >= 18 ? null : Math.max(0, Math.ceil(-tick / 20)),
    order,
    lap: Math.min(LAPS, focus.laps + 1),
    isLastLap: focus.laps === LAPS - 1 && tick - focus.lapSince < 45,
    item: me?.item ?? null,
    isShielded: (me?.shield ?? 0) > 0,
    closing: deadline === null || isOver ? null : Math.max(0, Math.ceil((deadline - tick) / 20)),
    times: cars.map(({ finishedAt }) => (finishedAt === null ? null : finishedAt / 20)),
    isDone: me?.finishedAt != null,
    isOver,
  };
}

export function clockText(seconds: number, digits = 2): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${minutes}:${(safe % 60).toFixed(digits).padStart(digits ? digits + 3 : 2, "0")}`;
}
