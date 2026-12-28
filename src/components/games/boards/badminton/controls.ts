import type { Button, Buttons } from "@/games/badminton/rally";
import { StickInput } from "../stick-input";

/** Gom phím và nút cảm ứng thành một lệnh mỗi nhịp. */
export class BadmintonInput extends StickInput<Button> {
  constructor() {
    super({
      KeyJ: "smash",
      KeyZ: "smash",
      Space: "smash",
      KeyK: "clear",
      KeyX: "clear",
      KeyL: "drop",
      KeyC: "drop",
    });
  }

  take(forward: { x: number; z: number }): Buttons {
    const { x, z, wasPressed } = this.read(forward);
    const shot = (["smash", "drop", "clear"] as const).find(wasPressed) ?? null;
    return { x, z, shot };
  }
}
