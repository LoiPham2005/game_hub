import { PITCH_MAX, type Buttons } from "@/games/shootout/fighter";
import { clamp, wrapAngle } from "@/games/shootout/world";
import { StickInput } from "../stick-input";

export type Button =
  "fire" | "aim" | "jump" | "roll" | "sprint" | "reload" | "grenade" | "swap" | "take" | "board";
const MOUSE_TURN = 0.0023;
const TOUCH_TURN = 0.0062;
/** Đẩy cần cảm ứng gần hết cỡ là tự chạy nhanh. */
const SPRINT_AT = 0.94;
const SPEED_KEY = "shootout-speed";
export const SPEEDS = { min: 0.3, max: 2.5, step: 0.1 } as const;

function savedSpeed(): number {
  try {
    return clamp(Number(localStorage.getItem(SPEED_KEY)) || 1, SPEEDS.min, SPEEDS.max);
  } catch {
    return 1;
  }
}

/** Phím, chuột và nút cảm ứng gom thành một lệnh mỗi nhịp, kèm hướng đang nhìn. */
export class ShootoutInput extends StickInput<Button> {
  yaw = 0;
  pitch = 0;
  /** Đang ngắm thì xoay chậm lại đúng bằng độ phóng to. */
  zoom = 1;
  isTouch = false;
  private speedValue = typeof window === "undefined" ? 1 : savedSpeed();

  constructor() {
    super({
      Space: "jump",
      ShiftLeft: "sprint",
      ShiftRight: "sprint",
      KeyC: "roll",
      KeyR: "reload",
      KeyG: "grenade",
      KeyQ: "swap",
      KeyE: "take",
      KeyF: "take",
      KeyJ: "fire",
      KeyK: "aim",
      Tab: "board",
    });
  }

  get speed(): number {
    return this.speedValue;
  }
  setSpeed(value: number): void {
    this.speedValue = value;
    try {
      localStorage.setItem(SPEED_KEY, String(value));
    } catch {
      // Chế độ ẩn danh không cho lưu: chỉ nhớ tới lúc đóng trang.
    }
  }

  /** Kéo chuột hoặc ngón tay chừng này điểm ảnh. */
  turn(dx: number, dy: number): void {
    const pace = ((this.isTouch ? TOUCH_TURN : MOUSE_TURN) * this.speedValue) / this.zoom;
    this.look(this.yaw - dx * pace, this.pitch - dy * pace);
    this.touch();
  }

  look(yaw: number, pitch: number): void {
    this.yaw = wrapAngle(yaw);
    this.pitch = clamp(pitch, -PITCH_MAX, PITCH_MAX);
  }

  take(): Buttons {
    const { x, z, has, wasPressed } = this.read({ x: 0, z: -1 });
    return {
      x,
      y: -z,
      yaw: this.yaw,
      pitch: this.pitch,
      fire: has("fire"),
      aim: has("aim"),
      jump: has("jump"),
      roll: wasPressed("roll"),
      sprint: has("sprint") || (this.isTouch && Math.hypot(x, z) > SPRINT_AT),
      reload: wasPressed("reload"),
      grenade: wasPressed("grenade"),
      swap: wasPressed("swap"),
      take: wasPressed("take"),
    };
  }

  /**
   * Chuột trên máy tính: bấm vào khung thì giữ con trỏ, từ đó rê chuột là xoay. Trình duyệt không cho
   * giữ con trỏ thì rê trong khung vẫn xoay được.
   */
  listenMouse(
    stage: HTMLElement,
    isPlaying: () => boolean,
    onLock: (isLocked: boolean) => void,
  ): () => void {
    let isRefused = false;
    const isLocked = () => document.pointerLockElement === stage;
    const refuse = () => {
      isRefused = true;
      onLock(true);
    };
    // Chạm tay cũng sinh ra `mousedown` giả, nên phải nhớ lần bấm vừa rồi là bằng gì.
    let isMouse = false;
    const point = (event: PointerEvent) => {
      isMouse = event.pointerType === "mouse";
    };
    // Dùng `mousedown` chứ không dùng `pointerdown`: đang giữ nút phải mà bấm thêm nút trái thì
    // `pointerdown` không báo, thành ra vừa ngắm vừa bắn không được.
    const down = (event: MouseEvent) => {
      if (!isMouse || !isPlaying()) return;
      if ((event.target as HTMLElement).closest("button, input, label, details")) return;
      event.preventDefault();
      this.isTouch = false;
      if (!isLocked() && !isRefused) {
        // Trình duyệt cũ không trả về lời hứa, mới thì từ chối bằng lỗi.
        const asked = stage.requestPointerLock() as Promise<void> | undefined;
        asked?.catch((error: Error) => {
          // Vừa nhả ra xong bấm lại ngay thì bị từ chối tạm thời, lần sau vẫn được.
          if (error.name !== "SecurityError") refuse();
        });
        return;
      }
      if (event.button === 0) this.hold("fire", true);
      if (event.button === 2) this.hold("aim", true);
    };
    const up = (event: MouseEvent) => {
      if (!isMouse) return;
      if (event.button === 0) this.hold("fire", false);
      if (event.button === 2) this.hold("aim", false);
    };
    const move = (event: MouseEvent) => {
      const isFree = isRefused && stage.contains(event.target as Node);
      if (!this.isTouch && isPlaying() && (isLocked() || isFree))
        this.turn(event.movementX, event.movementY);
    };
    const wheel = (event: WheelEvent) => {
      if (!isPlaying() || !isLocked()) return;
      event.preventDefault();
      if (Math.abs(event.deltaY) > 4) this.hold("swap", true);
      this.hold("swap", false);
    };
    const change = () => {
      if (!isLocked()) this.release();
      onLock(isLocked() || isRefused);
    };
    const menu = (event: Event) => event.preventDefault();
    window.addEventListener("pointerdown", point, true);
    stage.addEventListener("mousedown", down);
    stage.addEventListener("contextmenu", menu);
    stage.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("mouseup", up);
    window.addEventListener("mousemove", move);
    document.addEventListener("pointerlockchange", change);
    document.addEventListener("pointerlockerror", refuse);
    return () => {
      window.removeEventListener("pointerdown", point, true);
      stage.removeEventListener("mousedown", down);
      stage.removeEventListener("contextmenu", menu);
      stage.removeEventListener("wheel", wheel);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("mousemove", move);
      document.removeEventListener("pointerlockchange", change);
      document.removeEventListener("pointerlockerror", refuse);
      if (isLocked()) document.exitPointerLock();
    };
  }
}
