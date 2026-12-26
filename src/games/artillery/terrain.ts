import { HEIGHT, SAMPLE, WIDTH, type Layer } from "./maps";

/** Hố do đạn khoét: tâm và bán kính. */
export type Crater = [x: number, y: number, radius: number];

const CELL = 2;
const COLUMNS = WIDTH / CELL;
const ROWS = HEIGHT / CELL;

/** Đất dưới dạng lưới ô 2 đơn vị. Dựng lại được từ khối đất và danh sách hố, nên state chỉ cần giữ hai thứ đó. */
export class Terrain {
  /** Xếp theo cột, để dò xuống dưới chỉ là đi dọc mảng. */
  private readonly cells = new Uint8Array(COLUMNS * ROWS);

  constructor(layers: readonly Layer[], craters: readonly Crater[]) {
    for (const { from, top, bottom } of layers) {
      const start = (from * SAMPLE) / CELL;
      const end = Math.min(COLUMNS, start + ((top.length - 1) * SAMPLE) / CELL);
      for (let column = start; column < end; column++) {
        const at = ((column - start) * CELL + 1) / SAMPLE;
        const index = Math.floor(at);
        const part = at - index;
        const edge = (line: number[]) => line[index]! * (1 - part) + line[index + 1]! * part;
        const first = Math.max(0, Math.round(edge(top) / CELL));
        const last = Math.min(ROWS, Math.round(edge(bottom) / CELL));
        if (last > first) this.cells.fill(1, column * ROWS + first, column * ROWS + last);
      }
    }
    for (const crater of craters) this.carve(crater);
  }

  carve([x, y, radius]: Crater): void {
    const first = Math.max(0, Math.floor((x - radius) / CELL));
    const last = Math.min(COLUMNS - 1, Math.floor((x + radius) / CELL));
    for (let column = first; column <= last; column++) {
      const half = Math.sqrt(Math.max(0, radius ** 2 - (column * CELL + 1 - x) ** 2));
      const from = Math.max(0, Math.round((y - half) / CELL));
      const to = Math.min(ROWS, Math.round((y + half) / CELL));
      if (to > from) this.cells.fill(0, column * ROWS + from, column * ROWS + to);
    }
  }

  solid(x: number, y: number): boolean {
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return false;
    return this.cells[Math.floor(x / CELL) * ROWS + Math.floor(y / CELL)] === 1;
  }

  /** Mặt đất đầu tiên gặp khi rơi thẳng từ `y`; `null` là rơi tuột. */
  groundBelow(x: number, y: number): number | null {
    if (x < 0 || x >= WIDTH) return null;
    const base = Math.floor(x / CELL) * ROWS;
    for (let row = Math.max(0, Math.floor(y / CELL)); row < ROWS; row++) {
      if (this.cells[base + row] === 1) return row * CELL;
    }
    return null;
  }

  /** Hướng vuông góc với mặt đất tại chỗ chạm, chỉ ra phía trống. */
  normalAt(x: number, y: number): [number, number] {
    let [nx, ny] = [0, 0];
    for (let dx = -8; dx <= 8; dx += 2) {
      for (let dy = -8; dy <= 8; dy += 2) {
        if (dx * dx + dy * dy > 64 || this.solid(x + dx, y + dy)) continue;
        nx += dx;
        ny += dy;
      }
    }
    const length = Math.hypot(nx, ny);
    return length === 0 ? [0, -1] : [nx / length, ny / length];
  }
}
