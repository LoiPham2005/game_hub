import { CELLS, COLS } from "@/games/bomber/arenas";
import type { BomberView } from "@/games/bomber/game";
import {
  ITEM_KINDS,
  SKY,
  TICK_MS,
  UNIT,
  blastCells,
  type Blast,
  type Bomb,
  type ItemKind,
} from "@/games/bomber/logic";

type Point = { x: number; y: number };

/** Chuyện vừa xảy ra giữa hai khung hình, để phát hiệu ứng và tiếng đúng một lần. */
export type BomberEvent =
  | { type: "blast"; blast: Blast }
  | { type: "crate"; cell: number }
  | { type: "fall"; cell: number }
  | { type: "plant"; bomb: Bomb }
  | { type: "kick"; bomb: Bomb }
  | { type: "pickup"; seat: number; kind: ItemKind }
  | { type: "shield"; seat: number }
  | { type: "death"; seat: number };

export function eventsBetween(before: BomberView, after: BomberView): BomberEvent[] {
  const events: BomberEvent[] = [];
  const known = new Set(before.blasts.map(({ id }) => id));
  const blasts = after.blasts.filter(({ id }) => !known.has(id));
  for (const blast of blasts) events.push({ type: "blast", blast });

  const burned = new Set(blasts.flatMap(blastCells));
  for (let cell = 0; cell < CELLS; cell++) {
    if (before.grid[cell] === after.grid[cell]) continue;
    if (after.grid[cell] === "#") events.push({ type: "fall", cell });
    else if (burned.has(cell)) events.push({ type: "crate", cell });
  }

  const bombs = new Map(before.bombs.map((bomb) => [bomb.id, bomb]));
  for (const bomb of after.bombs) {
    const old = bombs.get(bomb.id);
    if (!old) events.push({ type: "plant", bomb });
    else if (old.slide === null && bomb.slide !== null) events.push({ type: "kick", bomb });
  }

  after.players.forEach((player, seat) => {
    const old = before.players[seat];
    if (!old) return;
    for (const kind of ITEM_KINDS) {
      if (Number(player[kind]) > Number(old[kind])) events.push({ type: "pickup", seat, kind });
    }
    if (old.shield && !player.shield && player.alive) events.push({ type: "shield", seat });
    if (old.alive && !player.alive) events.push({ type: "death", seat });
  });
  return events;
}

/** Vẽ người khác trễ chừng này để luôn có hai khung hình mà nối cho mượt. */
const DELAY_TICKS = 2;
const KEEP_FRAMES = 12;

/** Các khung hình gần đây, để tính người khác và bom đang trượt ở đâu giữa hai khung. */
export class Timeline {
  private frames: BomberView[] = [];
  /** Lúc nhịp 0 diễn ra, theo đồng hồ của máy này. */
  private origin = 0;

  get latest(): BomberView | null {
    return this.frames.at(-1) ?? null;
  }

  clear(): void {
    this.frames = [];
  }

  push(view: BomberView, now: number): void {
    const origin = now - view.tick * TICK_MS;
    // Khung tới sớm hơn dự tính thì theo ngay; tới trễ là do mạng nên chỉ nhích dần.
    this.origin =
      this.frames.length === 0
        ? origin
        : Math.min(origin, this.origin + (origin - this.origin) / 20);
    if (this.latest?.tick === view.tick) this.frames.pop();
    this.frames.push(view);
    if (this.frames.length > KEEP_FRAMES) this.frames.shift();
  }

  /** Nhịp hiện tại có phần lẻ, không vượt quá khung mới nhất một nhịp. */
  tickAt(now: number): number {
    const latest = this.latest?.tick ?? 0;
    return Math.min(latest + 1, Math.max(latest - 4, (now - this.origin) / TICK_MS));
  }

  player(seat: number, now: number): Point & { moving: boolean } {
    const [a, b, alpha] = this.around(now);
    const [from, to] = [a.players[seat]!, b.players[seat]!];
    return { ...mix(from, to, alpha), moving: to.moving || from.moving };
  }

  bomb(bomb: Bomb, now: number): Point {
    if (bomb.owner === SKY) return bomb;
    const [a, b, alpha] = this.around(now);
    const from = a.bombs.find(({ id }) => id === bomb.id);
    const to = b.bombs.find(({ id }) => id === bomb.id);
    return from && to ? mix(from, to, alpha) : (to ?? from ?? bomb);
  }

  private around(now: number): [BomberView, BomberView, number] {
    const tick = this.tickAt(now) - DELAY_TICKS;
    const next = this.frames.findIndex((frame) => frame.tick >= tick);
    if (next < 0) return [this.latest!, this.latest!, 0];
    const [a, b] = [this.frames[Math.max(0, next - 1)]!, this.frames[next]!];
    return [a, b, a === b ? 0 : (tick - a.tick) / (b.tick - a.tick)];
  }
}

function mix(from: Point, to: Point, alpha: number): Point {
  // Xa hơn một ô trong một nhịp là nhảy chỗ (ván mới), đừng kéo lê qua sân.
  if (Math.hypot(to.x - from.x, to.y - from.y) > UNIT) return { x: to.x, y: to.y };
  return { x: from.x + (to.x - from.x) * alpha, y: from.y + (to.y - from.y) * alpha };
}

export const pointOf = (cell: number): Point => ({
  x: (cell % COLS) * UNIT,
  y: Math.floor(cell / COLS) * UNIT,
});
