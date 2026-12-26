import type { RaceInput } from "@/games/racing/physics";

type Action = "left" | "right" | "gas" | "brake" | "drift" | "use";
const KEYS: Record<string, Action> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "gas",
  KeyW: "gas",
  ArrowDown: "brake",
  KeyS: "brake",
  Space: "drift",
  KeyE: "use",
  KeyX: "use",
  Enter: "use",
};
/** Điện thoại tự lên ga; lâu không chạm màn hình thì coi như đã bỏ máy đó và thả ga. */
const ABSENT_MS = 10_000;

/** Gom phím và nút cảm ứng thành một lệnh mỗi nhịp. */
export class RacingInput {
  /** Đang dùng nút trên màn hình: xe tự lên ga. */
  private isTouch = false;
  private readonly held = new Set<Action>();
  private readonly pressed = new Set<Action>();
  private wheel = 0;
  private wantsUse = false;
  private touchedAt = 0;

  take(): RaceInput {
    const has = (action: Action) => this.held.has(action) || this.pressed.has(action);
    const keys = Number(has("right")) - Number(has("left"));
    if (this.wheel !== 0 || this.held.size > 0) this.touch();
    const isPresent = this.isTouch && performance.now() - this.touchedAt < ABSENT_MS;
    const input: RaceInput = {
      steer: keys || Math.round(this.wheel * 100) / 100,
      gas: has("brake") ? -1 : has("gas") || isPresent ? 1 : 0,
      drift: has("drift"),
      use: this.wantsUse,
    };
    this.wantsUse = false;
    this.pressed.clear();
    return input;
  }

  setTouch(isTouch: boolean): void {
    this.isTouch = isTouch;
    this.touch();
  }

  /** Có người đang cầm máy. */
  touch(): void {
    this.touchedAt = performance.now();
  }

  setWheel(value: number): void {
    this.wheel = Math.max(-1, Math.min(1, value));
    this.touch();
  }

  hold(action: "drift" | "brake", isHeld: boolean): void {
    if (isHeld) this.press(action);
    else this.held.delete(action);
    this.touch();
  }

  use(): void {
    this.wantsUse = true;
    this.touch();
  }

  release(): void {
    this.held.clear();
    this.pressed.clear();
    this.wheel = 0;
    this.wantsUse = false;
  }

  private press(action: Action): void {
    if (action === "use") {
      this.wantsUse = true;
      return;
    }
    this.held.add(action);
    this.pressed.add(action);
  }

  /** Nghe bàn phím khi `isPlaying`; trả hàm gỡ. */
  listen(isPlaying: () => boolean): () => void {
    const down = (event: KeyboardEvent) => {
      if (!isPlaying() || event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
      const action = KEYS[event.code];
      if (!action) return;
      // Không cho trang cuộn, và phím cách không bấm nhầm nút đang được chọn.
      event.preventDefault();
      if (!event.repeat) this.press(action);
    };
    const up = (event: KeyboardEvent) => {
      const action = KEYS[event.code];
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
