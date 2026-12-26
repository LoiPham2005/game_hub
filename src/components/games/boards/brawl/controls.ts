import type { Button, Control } from "@/games/brawl/fighter";

type Side = "left" | "right" | "up" | "down";
const SIDES: Record<string, Side> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
};
const PRESSES: Record<string, Button> = {
  KeyJ: "punch",
  KeyZ: "punch",
  KeyK: "kick",
  KeyX: "kick",
  KeyL: "special",
  KeyC: "special",
};
const BLOCKS: ReadonlySet<string> = new Set(["Space", "KeyI", "KeyV"]);
/** Lâu không động tới gì thì coi như đã bỏ máy: thôi gửi lệnh để máy cầm hộ. */
const ABSENT_MS = 8_000;
/** Bấm hai lần liền cùng một phía là lướt. */
const DOUBLE_TAP_MS = 240;

/** Gom bàn phím và nút trên màn cảm ứng thành một lệnh mỗi nhịp. */
export class BrawlInput {
  private readonly keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private isBlockHeld = false;
  private pressed: Button | null = null;
  private dash: -1 | 0 | 1 = 0;
  /** Bấm rồi thả giữa hai nhịp vẫn phải nhảy. */
  private jumped = false;
  private lastX = 0;
  private lastTap = { x: 0, at: 0 };
  private touchedAt = 0;

  /** Lệnh của nhịp này; `null` là người chơi không ở đây. */
  take(): Control | null {
    const [x, y] = this.direction();
    const isUp = y < 0 || this.jumped;
    const block = this.isBlockHeld || [...this.keys].some((code) => BLOCKS.has(code));
    const { pressed: press, dash } = this;
    if (x !== 0 || y !== 0 || isUp || block || press) this.touch();
    this.pressed = null;
    this.dash = 0;
    this.jumped = false;
    if (performance.now() - this.touchedAt > ABSENT_MS) return null;
    return { x, up: isUp, down: y > 0, block, press, dash };
  }

  private direction(): [-1 | 0 | 1, number] {
    const has = (side: Side) => Number([...this.keys].some((code) => SIDES[code] === side));
    const x = Math.sign(has("right") - has("left") + this.stick.x);
    return [x as -1 | 0 | 1, Math.sign(has("down") - has("up") + this.stick.y)];
  }

  touch(): void {
    this.touchedAt = performance.now();
  }

  push(button: Button): void {
    this.pressed = button;
    this.touch();
  }

  holdBlock(isHeld: boolean): void {
    this.isBlockHeld = isHeld;
    this.touch();
  }

  /** Cần điều khiển trên màn cảm ứng: -1, 0, 1 mỗi trục. */
  setStick(x: number, y: number): void {
    if (y < 0 && this.stick.y >= 0) this.jumped = true;
    this.stick = { x, y };
    this.watchDash();
    this.touch();
  }

  release(): void {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.isBlockHeld = false;
    this.lastX = 0;
  }

  private watchDash(): void {
    const [x] = this.direction();
    if (x === this.lastX) return;
    this.lastX = x;
    if (x === 0) return;
    const now = performance.now();
    if (this.lastTap.x === x && now - this.lastTap.at < DOUBLE_TAP_MS) {
      this.dash = x;
      this.lastTap = { x: 0, at: 0 };
    } else this.lastTap = { x, at: now };
  }

  /** Nghe bàn phím khi `isPlaying`; trả hàm gỡ. */
  listen(isPlaying: () => boolean): () => void {
    const off = new AbortController();
    const { signal } = off;
    window.addEventListener(
      "keydown",
      (event) => {
        const { code } = event;
        if (!isPlaying() || event.ctrlKey || event.metaKey || event.altKey || isTyping(event))
          return;
        const press = PRESSES[code];
        if (!press && !SIDES[code] && !BLOCKS.has(code)) return;
        // Không cho trang cuộn, và phím cách không bấm nhầm nút đang được chọn.
        event.preventDefault();
        if (event.repeat) return;
        if (press) return this.push(press);
        this.keys.add(code);
        if (SIDES[code] === "up") this.jumped = true;
        this.watchDash();
        this.touch();
      },
      { signal },
    );
    window.addEventListener(
      "keyup",
      (event) => {
        if (event.code === "Space" && isPlaying() && !isTyping(event)) event.preventDefault();
        if (this.keys.delete(event.code)) this.watchDash();
      },
      { signal },
    );
    window.addEventListener("blur", () => this.release(), { signal });
    return () => off.abort();
  }
}

function isTyping({ target }: KeyboardEvent): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("input, textarea, select, [contenteditable], dialog") !== null
  );
}
