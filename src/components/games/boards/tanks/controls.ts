import type { Buttons } from "@/games/tanks/tank";
import { StickInput } from "../stick-input";

export type Button = "fire" | "skill";
/** Không đụng tới chuột chừng này lâu mà bấm phím bắn thì máy tự ngắm hộ. */
const MOUSE_FRESH_MS = 2_500;
/** Kéo cần ngắm quá nửa thì nổ súng. */
const FIRE_AT = 0.45;

/** Phím, chuột và cần cảm ứng gom thành một lệnh mỗi nhịp. */
export class TanksInput extends StickInput<Button> {
  /** Chỗ con trỏ trong khung, tính theo -1..1 như toạ độ màn hình 3D. */
  pointer: { x: number; y: number } | null = null;
  /** Hướng cần ngắm cảm ứng, `null` là không kéo. */
  aimStick: number | null = null;
  isTouch = false;
  private pointedAt = -MOUSE_FRESH_MS;
  private isTapped = false;

  constructor() {
    super({
      Space: "fire",
      KeyJ: "fire",
      Enter: "fire",
      ShiftLeft: "skill",
      ShiftRight: "skill",
      KeyE: "skill",
      KeyK: "skill",
      KeyQ: "skill",
    });
  }

  /** Đang chỉ bằng chuột; không thì phải tự tìm mục tiêu. */
  get usesPointer(): boolean {
    return (
      !this.isTouch && this.pointer !== null && performance.now() - this.pointedAt < MOUSE_FRESH_MS
    );
  }

  /** Ngón tay chạm vào cần hay nút: thôi nghe theo chuột. */
  useFinger(): void {
    this.isTouch = true;
    this.touch();
  }
  aimTouch(angle: number, pull: number): void {
    this.isTouch = true;
    this.aimStick = pull > 0.15 ? angle : null;
    this.hold("fire", pull > FIRE_AT);
  }
  /** Chạm nhẹ rồi nhả là bắn một phát vào xe gần nhất. */
  tap(): void {
    this.isTouch = true;
    this.isTapped = true;
    this.touch();
  }
  endAim(): void {
    this.aimStick = null;
    this.hold("fire", false);
  }

  /** `aim` là hướng nòng lúc này. */
  take(aim: number): Buttons {
    // Máy quay luôn nhìn về phía bắc: đẩy lên là chạy về -z.
    const { x, z, has } = this.read({ x: 0, z: -1 });
    const fire = has("fire") || this.isTapped;
    this.isTapped = false;
    return { x, z, aim, fire, skill: has("skill") };
  }

  override release(): void {
    super.release();
    this.aimStick = null;
  }

  listenMouse(stage: HTMLElement, isPlaying: () => boolean): () => void {
    let isMouse = true;
    const point = (event: PointerEvent) => {
      isMouse = event.pointerType === "mouse";
      if (isMouse) this.isTouch = false;
    };
    const follow = (event: MouseEvent) => {
      if (!isMouse || this.isTouch) return;
      const box = stage.getBoundingClientRect();
      this.pointer = {
        x: ((event.clientX - box.left) / box.width) * 2 - 1,
        y: 1 - ((event.clientY - box.top) / box.height) * 2,
      };
      this.pointedAt = performance.now();
    };
    // Dùng `mousedown` chứ không dùng `pointerdown`: đang giữ nút trái mà bấm thêm nút phải thì
    // `pointerdown` không báo.
    const down = (event: MouseEvent) => {
      if (!isMouse || !isPlaying()) return;
      if ((event.target as HTMLElement).closest("button, input, label")) return;
      event.preventDefault();
      follow(event);
      if (event.button === 0) this.hold("fire", true);
      if (event.button === 2) this.hold("skill", true);
    };
    const up = (event: MouseEvent) => {
      if (!isMouse) return;
      if (event.button === 0) this.hold("fire", false);
      if (event.button === 2) this.hold("skill", false);
    };
    const menu = (event: Event) => event.preventDefault();
    window.addEventListener("pointerdown", point, true);
    window.addEventListener("mousemove", follow);
    window.addEventListener("mouseup", up);
    stage.addEventListener("mousedown", down);
    stage.addEventListener("contextmenu", menu);
    return () => {
      window.removeEventListener("pointerdown", point, true);
      window.removeEventListener("mousemove", follow);
      window.removeEventListener("mouseup", up);
      stage.removeEventListener("mousedown", down);
      stage.removeEventListener("contextmenu", menu);
    };
  }

  /** Giữ nút bắn lâu thì hướng chuột cũ vẫn còn hiệu lực. */
  keepPointer(): void {
    if (this.usesPointer) this.pointedAt = performance.now();
  }
}
