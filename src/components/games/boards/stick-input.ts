type Direction = "up" | "down" | "left" | "right";
const ARROWS: Record<string, Direction> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};
/** Lâu không ai chạm vào máy thì thôi gửi lệnh, để phòng biết người chơi đi vắng. */
const ABSENT_MS = 9_000;
const tidy = (value: number) => Math.round(value * 100) / 100;

/** Cần gạt tám hướng và các nút, từ bàn phím lẫn màn cảm ứng. Hướng tính theo màn hình. */
export class StickInput<Button extends string> {
  /** Đang giữ, và vừa bấm kể từ lần đọc trước. */
  private readonly held = new Set<Direction | Button>();
  private readonly pressed = new Set<Direction | Button>();
  private readonly keys: Record<string, Direction | Button>;
  private stick = { x: 0, y: 0 };
  private touchedAt = performance.now();

  constructor(buttons: Record<string, Button>) {
    this.keys = { ...ARROWS, ...buttons };
  }

  /** Có người đang cầm máy. */
  get isPresent(): boolean {
    return performance.now() - this.touchedAt < ABSENT_MS;
  }

  /**
   * Đọc lệnh của một nhịp rồi xoá những nút vừa bấm. `forward` là hướng nhìn của máy quay trên mặt
   * sân: đẩy cần lên là chạy về phía đó.
   */
  protected read(forward: { x: number; z: number }) {
    const held = new Set(this.held);
    const pressed = new Set(this.pressed);
    this.pressed.clear();
    const has = (action: Direction | Button) => held.has(action) || pressed.has(action);
    let x = Number(has("right")) - Number(has("left"));
    let y = Number(has("up")) - Number(has("down"));
    if (x === 0 && y === 0) ({ x, y } = this.stick);
    if (x !== 0 || y !== 0 || held.size > 0) this.touch();
    const size = Math.max(1, Math.hypot(x, y));
    const [right, up] = [x / size, y / size];
    return {
      x: tidy(forward.x * up - forward.z * right),
      z: tidy(forward.z * up + forward.x * right),
      has: (button: Button) => has(button),
      wasPressed: (button: Button) => pressed.has(button),
    };
  }

  touch(): void {
    this.touchedAt = performance.now();
  }

  /** Lúc không ai phải bấm gì thì không tính vào giờ đi vắng. */
  rest(milliseconds: number): void {
    this.touchedAt += milliseconds;
  }

  setStick(x: number, y: number): void {
    this.stick = { x, y };
    this.touch();
  }

  hold(button: Button, isHeld: boolean): void {
    if (isHeld) {
      this.held.add(button);
      this.pressed.add(button);
    } else this.held.delete(button);
    this.touch();
  }

  release(): void {
    this.held.clear();
    this.pressed.clear();
    this.stick = { x: 0, y: 0 };
  }

  /** Nghe bàn phím khi `isPlaying`; trả hàm gỡ. */
  listen(isPlaying: () => boolean): () => void {
    const down = (event: KeyboardEvent) => {
      if (!isPlaying() || event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
      const action = this.keys[event.code];
      if (!action) return;
      event.preventDefault();
      if (event.repeat) return;
      this.held.add(action);
      this.pressed.add(action);
      this.touch();
    };
    const up = (event: KeyboardEvent) => {
      const action = this.keys[event.code];
      if (!action) return;
      this.held.delete(action);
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
