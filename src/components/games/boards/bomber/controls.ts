import type { Dir } from "@/games/bomber/logic";

const KEYS: Record<string, Dir> = {
  ArrowUp: 0,
  ArrowRight: 1,
  ArrowDown: 2,
  ArrowLeft: 3,
  KeyW: 0,
  KeyD: 1,
  KeyS: 2,
  KeyA: 3,
};

/** Gom phím, cần điều khiển và nút bom thành một lệnh mỗi nhịp. */
export class BomberInput {
  /** Các hướng đang giữ, bấm sau đứng cuối và được theo. */
  private held: string[] = [];
  private stick: Dir | null = null;
  private bomb = false;
  /** Hướng vừa chạm rất nhanh, nhả ra trước khi kịp tới nhịp. */
  private tapped: Dir | null = null;

  take(): { dir: Dir | null; bomb: boolean } {
    const key = this.held.at(-1);
    const dir = this.stick ?? (key === undefined ? null : KEYS[key]!) ?? this.tapped;
    const command = { dir, bomb: this.bomb };
    this.bomb = false;
    this.tapped = null;
    return command;
  }

  setStick(dir: Dir | null): void {
    this.stick = dir;
  }

  plant(): void {
    this.bomb = true;
  }

  release(): void {
    this.held = [];
    this.stick = null;
    this.bomb = false;
    this.tapped = null;
  }

  /** Nghe bàn phím khi `isPlaying`; trả hàm gỡ. */
  listen(isPlaying: () => boolean): () => void {
    const down = (event: KeyboardEvent) => {
      if (!isPlaying() || event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
      const dir = KEYS[event.code];
      if (dir === undefined && event.code !== "Space") return;
      // Không cho trang cuộn, và phím cách không bấm nhầm nút đang được chọn.
      event.preventDefault();
      if (event.repeat) return;
      if (dir === undefined) {
        this.plant();
        return;
      }
      this.held = [...this.held.filter((code) => code !== event.code), event.code];
      this.tapped = dir;
    };
    const up = (event: KeyboardEvent) => {
      this.held = this.held.filter((code) => code !== event.code);
      if (event.code === "Space" && isPlaying() && !isTyping(event)) event.preventDefault();
    };
    const release = () => this.release();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }
}

function isTyping({ target }: KeyboardEvent): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("input, textarea, select, [contenteditable], dialog") !== null
  );
}

const DEAD_ZONE = 9;
/** Đang đi hướng nào thì ưu tiên hướng đó một chút, để tay hơi lệch không bị giật qua lại. */
const STICKY = 1.35;

export function stickDirection(dx: number, dy: number, current: Dir | null): Dir | null {
  if (Math.hypot(dx, dy) < DEAD_ZONE) return null;
  const isHorizontal = current === 1 || current === 3;
  const isVertical = current === 0 || current === 2;
  const wide = Math.abs(dx) * (isHorizontal ? STICKY : 1);
  const tall = Math.abs(dy) * (isVertical ? STICKY : 1);
  if (wide > tall) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}
