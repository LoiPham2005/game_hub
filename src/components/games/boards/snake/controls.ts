import type { Steer } from "@/games/snake/body";

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};
/** Lâu không động tới gì thì coi như đã bỏ máy: thôi gửi lệnh để máy cầm hộ. */
const ABSENT_MS = 8_000;
/** Ngón tay phải kéo xa ngần này px mới tính là đổi hướng. */
const DEAD_ZONE = 9;
/** Kéo xa hơn thì tâm cần lái đi theo ngón tay, nên quay đầu lúc nào cũng nhanh. */
const STICK_REACH = 52;
const DOUBLE_TAP_MS = 280;

export type Stick = { x: number; y: number; toX: number; toY: number };

/** Gom chuột, phím và ngón tay thành một hướng nhắm cùng nút tăng tốc. */
export class SnakeInput {
  /** Cần lái nổi đang hiện trên màn cảm ứng. */
  stick: Stick | null = null;
  private aim: number | null = null;
  private readonly keys = new Set<string>();
  private isSpace = false;
  private isMouseDown = false;
  private isButton = false;
  private isDoubleTap = false;
  private finger: number | null = null;
  private second: number | null = null;
  private lastTap = 0;
  private touchedAt = 0;

  /** Lệnh của nhịp này; `null` là người chơi không ở đây. */
  take(): Steer | null {
    if (this.keys.size > 0 || this.finger !== null || this.isBoosting) this.touch();
    if (this.aim === null || performance.now() - this.touchedAt > ABSENT_MS) return null;
    return { aim: Math.round(this.aim * 1000) / 1000, boost: this.isBoosting };
  }

  get isBoosting(): boolean {
    return (
      this.isSpace || this.isMouseDown || this.isButton || this.isDoubleTap || this.second !== null
    );
  }

  touch(): void {
    this.touchedAt = performance.now();
  }

  /** Sống lại ở chỗ khác: quên hướng cũ, đi theo hướng rắn đang quay mặt. */
  face(heading: number): void {
    this.aim = heading;
    this.touch();
  }

  holdButton(isHeld: boolean): void {
    this.isButton = isHeld;
    this.touch();
  }

  release(): void {
    this.keys.clear();
    this.isSpace = this.isMouseDown = this.isButton = this.isDoubleTap = false;
    this.finger = this.second = null;
    this.stick = null;
  }

  private point(dx: number, dy: number): void {
    this.aim = Math.atan2(dy, dx);
    this.touch();
  }

  private followKeys(): void {
    let [dx, dy] = [0, 0];
    for (const code of this.keys) {
      dx += ARROWS[code]![0];
      dy += ARROWS[code]![1];
    }
    if (dx !== 0 || dy !== 0) this.point(dx, dy);
  }

  /** Nghe chuột, ngón tay trên `stage` và bàn phím khi `isPlaying`; trả hàm gỡ. */
  listen(
    stage: HTMLElement,
    isPlaying: () => boolean,
    headAt: () => { x: number; y: number },
  ): () => void {
    const off = new AbortController();
    const { signal } = off;
    const isControl = ({ target }: Event) =>
      target instanceof Element && target.closest("button") !== null;
    const place = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const followMouse = (event: PointerEvent) => {
      const [{ x, y }, head] = [place(event), headAt()];
      if (Math.hypot(x - head.x, y - head.y) > 14) this.point(x - head.x, y - head.y);
    };

    stage.addEventListener(
      "pointerdown",
      (event) => {
        if (!isPlaying() || isControl(event)) return;
        this.touch();
        if (event.pointerType === "mouse") {
          if (event.button !== 0) return;
          stage.setPointerCapture(event.pointerId);
          followMouse(event);
          this.isMouseDown = true;
          return;
        }
        stage.setPointerCapture(event.pointerId);
        if (this.finger !== null) {
          this.second ??= event.pointerId;
          return;
        }
        this.finger = event.pointerId;
        const { x, y } = place(event);
        this.stick = { x, y, toX: x, toY: y };
        this.isDoubleTap = event.timeStamp - this.lastTap < DOUBLE_TAP_MS;
        this.lastTap = event.timeStamp;
      },
      { signal },
    );
    stage.addEventListener(
      "pointermove",
      (event) => {
        if (!isPlaying()) return;
        if (event.pointerType === "mouse") {
          if (!isControl(event)) followMouse(event);
          return;
        }
        const { stick } = this;
        if (event.pointerId !== this.finger || !stick) return;
        const { x, y } = place(event);
        const [dx, dy] = [x - stick.x, y - stick.y];
        const far = Math.hypot(dx, dy);
        if (far > DEAD_ZONE) this.point(dx, dy);
        const drag = Math.max(0, 1 - STICK_REACH / Math.max(1, far));
        this.stick = { x: stick.x + dx * drag, y: stick.y + dy * drag, toX: x, toY: y };
      },
      { signal },
    );
    const lift = (event: PointerEvent) => {
      if (event.pointerType === "mouse") this.isMouseDown = false;
      if (event.pointerId === this.second) this.second = null;
      if (event.pointerId !== this.finger) return;
      this.finger = null;
      this.stick = null;
      this.isDoubleTap = false;
    };
    stage.addEventListener("pointerup", lift, { signal });
    stage.addEventListener("pointercancel", lift, { signal });
    stage.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });

    window.addEventListener(
      "keydown",
      (event) => {
        if (!isPlaying() || event.ctrlKey || event.metaKey || event.altKey || isTyping(event))
          return;
        const isSpace = event.code === "Space";
        if (!isSpace && !ARROWS[event.code]) return;
        // Không cho trang cuộn, và phím cách không bấm nhầm nút đang được chọn.
        event.preventDefault();
        if (event.repeat) return;
        this.touch();
        if (isSpace) this.isSpace = true;
        else {
          this.keys.add(event.code);
          this.followKeys();
        }
      },
      { signal },
    );
    window.addEventListener(
      "keyup",
      (event) => {
        if (event.code === "Space") {
          this.isSpace = false;
          if (isPlaying() && !isTyping(event)) event.preventDefault();
        }
        if (this.keys.delete(event.code)) this.followKeys();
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
