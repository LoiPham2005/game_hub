import { HEIGHT, WIDTH } from "@/games/artillery/maps";
import { clamp } from "./scene/paint";

/** Lia thêm ra ngoài mép sân chừng này. */
const SIDE = 170;
const BELOW = 58;
/** Chừa chỗ cho hàng nút dưới đáy màn hình, tính bằng px. */
const DECK = 84;
/** Khung hẹp xếp nút thành hai hàng, xem `artillery.css`. */
const TALL_DECK = 160;
const ABOVE = 900;

/** Máy quay: `x`, `y` là điểm sân nằm giữa khung, `zoom` là số px cho một đơn vị sân. */
export class Camera {
  width = 1;
  height = 1;
  x = WIDTH / 2;
  y = HEIGHT / 2;
  zoom = 0.6;
  /** Mực nước: nước dâng thì đáy khung nhìn cũng dâng theo, khỏi phí chỗ cho biển trống. */
  waterline = HEIGHT;
  private aim = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 0.6 };

  resize(width: number, height: number): void {
    [this.width, this.height] = [width, height];
  }

  /** Nhỏ nhất vẫn còn thấy rõ nhân vật; màn rộng thì thu tới khi vừa cả sân. */
  get minZoom(): number {
    return Math.max(0.36, Math.min(this.width / (WIDTH + 80), this.height / 900));
  }

  /** Mức phóng để nhìn gần một nhân vật. */
  get closeZoom(): number {
    return clamp(Math.max(this.width / 1150, this.height / 760), this.minZoom, 1.25);
  }

  lookAt(x: number, y: number, zoom = this.aim.zoom): void {
    this.aim = this.bound(x, y, zoom);
  }

  /** Đưa mọi điểm vào khung; không vừa thì ưu tiên giữ điểm đầu tiên. */
  frame(points: readonly { x: number; y: number }[], isPortrait = this.width < this.height): void {
    const xs = points.map(({ x }) => x);
    const ys = points.map(({ y }) => y);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    // Màn dọc hẹp: lùi xa hơn mức thường để còn thấy người mình đang nhắm.
    const farthest = isPortrait ? Math.min(this.minZoom, 0.225) : this.minZoom;
    const zoom = clamp(
      Math.min(
        this.width / (right - left + (isPortrait ? 170 : 340)),
        this.height / (bottom - top + 430),
      ),
      farthest,
      this.closeZoom,
    );
    const reach = this.width / zoom / 2 - (isPortrait ? 90 : 150);
    const first = points[0]!;
    this.lookAt(
      clamp((left + right) / 2, first.x - reach, first.x + reach),
      (top + bottom) / 2 - 70,
      zoom,
    );
  }

  pan(dx: number, dy: number): void {
    this.lookAt(this.aim.x - dx / this.zoom, this.aim.y - dy / this.zoom);
    [this.x, this.y] = [this.aim.x, this.aim.y];
  }

  /** Phóng to thu nhỏ quanh một điểm trên màn hình. */
  zoomAt(factor: number, sx: number, sy: number): void {
    const [wx, wy] = this.toWorld(sx, sy);
    const zoom = clamp(this.zoom * factor, Math.min(this.zoom, this.minZoom), 1.8);
    this.lookAt(wx - (sx - this.width / 2) / zoom, wy - (sy - this.height / 2) / zoom, zoom);
    this.jump();
  }

  jump(): void {
    Object.assign(this, this.aim);
  }

  update(seconds: number, speed: number): void {
    const part = 1 - Math.exp(-seconds * speed);
    this.zoom += (this.aim.zoom - this.zoom) * part;
    this.x += (this.aim.x - this.x) * part;
    this.y += (this.aim.y - this.y) * part;
  }

  toScreen(x: number, y: number): [number, number] {
    return [(x - this.x) * this.zoom + this.width / 2, (y - this.y) * this.zoom + this.height / 2];
  }

  toWorld(sx: number, sy: number): [number, number] {
    return [
      (sx - this.width / 2) / this.zoom + this.x,
      (sy - this.height / 2) / this.zoom + this.y,
    ];
  }

  private bound(x: number, y: number, zoom: number) {
    const [halfWidth, halfHeight] = [this.width / zoom / 2, this.height / zoom / 2];
    const deck = this.width < 736 && this.height > 432 ? TALL_DECK : DECK;
    const floor = Math.min(HEIGHT, this.waterline) + BELOW + deck / zoom;
    const sideRoom = WIDTH / 2 + SIDE - halfWidth;
    return {
      x: sideRoom <= 0 ? WIDTH / 2 : clamp(x, WIDTH / 2 - sideRoom, WIDTH / 2 + sideRoom),
      // Màn cao hơn cả sân thì dồn sân xuống dưới, phần thừa là trời.
      y: Math.min(floor - halfHeight, Math.max(halfHeight - ABOVE, y)),
      zoom,
    };
  }
}
