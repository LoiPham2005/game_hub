import type { Hit, RacingView } from "@/games/racing/logic";
import type { ItemKind } from "@/games/racing/physics";
import { LAPS } from "@/games/racing/tracks";

/** Chuyện vừa xảy ra giữa hai khung hình, để phát hiệu ứng và tiếng đúng một lần. */
export type RacingEvent =
  | { type: "box"; index: number }
  | { type: "item"; seat: number }
  | { type: "use"; seat: number; item: ItemKind }
  | { type: "hit"; seat: number; hit: Hit }
  | { type: "lap"; seat: number; isLast: boolean }
  | { type: "finish"; seat: number };

export function eventsBetween(before: RacingView, after: RacingView): RacingEvent[] {
  const events: RacingEvent[] = [];
  after.boxes.forEach((readyAt, index) => {
    if (readyAt > before.boxes[index]!) events.push({ type: "box", index });
  });
  after.cars.forEach((car, seat) => {
    const old = before.cars[seat];
    if (!old) return;
    if (car.item !== null && old.item === null) events.push({ type: "item", seat });
    if (car.item === null && old.item !== null && car.finishedAt === null) {
      events.push({ type: "use", seat, item: old.item });
    }
    if (car.hit && car.hit.at !== old.hit?.at) events.push({ type: "hit", seat, hit: car.hit });
    if (car.finishedAt !== null && old.finishedAt === null) events.push({ type: "finish", seat });
    else if (car.laps > old.laps) {
      events.push({ type: "lap", seat, isLast: car.laps === LAPS - 1 });
    }
  });
  return events;
}
