import { TRACK_MS, type Track } from "@/games/artillery/battle";

export type Spot = { x: number; y: number; heading: number };

export const endOf = ({ at, points }: Track): number => at + (points.length / 2 - 1) * TRACK_MS;

/** Vị trí trên một đường bay tại thời điểm `clock`; ngoài khoảng thì đứng ở đầu hoặc cuối đường. */
export function spotAt({ at, points }: Track, clock: number): Spot {
  const last = points.length / 2 - 1;
  const position = Math.max(0, Math.min(last, (clock - at) / TRACK_MS));
  const index = Math.min(Math.floor(position), Math.max(0, last - 1));
  const next = Math.min(last, index + 1);
  const part = position - index;
  const [x, y] = [points[index * 2]!, points[index * 2 + 1]!];
  const [dx, dy] = [points[next * 2]! - x, points[next * 2 + 1]! - y];
  return { x: x + dx * part, y: y + dy * part, heading: Math.atan2(dy, dx) };
}
