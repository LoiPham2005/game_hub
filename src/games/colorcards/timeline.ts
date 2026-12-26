import { colorOf } from "./cards";
import type { ColorEvent } from "./logic";
import type { ColorView } from "./game";

/** Khoảng cách giữa hai lá bay liền nhau khi bốc nhiều lá. */
export const DRAW_GAP_MS = 130;

const DURATION: Record<Exclude<ColorEvent["type"], "draw">, number> = {
  deal: 2000,
  play: 460,
  color: 700,
  shout: 850,
  caught: 1700,
  stack: 750,
  skip: 850,
  reverse: 850,
  swap: 1600,
  rotate: 1600,
  reshuffle: 900,
  win: 2200,
  exhausted: 1800,
};

/** Thời gian chiếu một việc. Server chờ đúng quãng này mới tính giờ lượt sau. */
export const eventMs = (event: ColorEvent): number =>
  event.type === "draw"
    ? (event.forced ? 650 : 330) + DRAW_GAP_MS * Math.min(event.count, 10)
    : DURATION[event.type];

export const eventsMs = (events: readonly ColorEvent[]): number =>
  events.reduce((sum, event) => sum + eventMs(event), 0);

/** Phần của bàn đổi dần theo từng việc được chiếu. */
export type Scene = Pick<
  ColorView,
  "hand" | "handCounts" | "pileCount" | "recent" | "color" | "direction" | "pending" | "turn"
>;

export const sceneOf = (view: ColorView): Scene => ({
  hand: view.hand,
  handCounts: view.handCounts,
  pileCount: view.pileCount,
  recent: view.recent,
  color: view.color,
  direction: view.direction,
  pending: view.pending,
  turn: view.turn,
});

/** Số lá vừa đánh còn thấy trên bàn. */
export const RECENT = 6;

/**
 * Khung cảnh sau khi một việc xảy ra. Mỗi nước chỉ thêm bài vào tay một người nhiều nhất một lần,
 * nên việc nào thêm bài cho mình thì lấy luôn tay bài cuối cùng (`after`).
 */
export function replay(scene: Scene, event: ColorEvent, you: number | null, after: Scene): Scene {
  const next: Scene = { ...scene, handCounts: event.counts, pileCount: event.pileCount };
  switch (event.type) {
    case "deal":
      return after;
    case "play":
      next.recent = [...scene.recent, event.card].slice(-RECENT);
      next.color = colorOf(event.card) ?? scene.color;
      if (event.seat === you) next.hand = scene.hand.filter((card) => card !== event.card);
      break;
    case "color":
      next.color = event.color;
      break;
    case "draw":
      next.pending = 0;
      if (event.seat === you) next.hand = after.hand;
      break;
    case "caught":
      if (event.seat === you) next.hand = after.hand;
      break;
    case "stack":
      next.pending = event.total;
      break;
    case "reverse":
      next.direction = scene.direction === 1 ? -1 : 1;
      break;
    case "swap":
      if (event.seat === you || event.target === you) next.hand = after.hand;
      break;
    case "rotate":
      next.hand = after.hand;
      break;
  }
  return next;
}
