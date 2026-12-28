import type { Buttons } from "@/games/football/match";
import { StickInput } from "../stick-input";

/** Gom phím và nút cảm ứng thành một lệnh mỗi nhịp. */
export class FootballInput extends StickInput<"pass" | "shoot" | "sprint"> {
  constructor() {
    super({
      KeyJ: "pass",
      KeyZ: "pass",
      KeyK: "shoot",
      KeyX: "shoot",
      Space: "shoot",
      KeyL: "sprint",
      KeyC: "sprint",
      ShiftLeft: "sprint",
      ShiftRight: "sprint",
    });
  }

  take(forward: { x: number; z: number }): Buttons {
    const { x, z, has } = this.read(forward);
    return { x, z, sprint: has("sprint"), pass: has("pass"), shoot: has("shoot") };
  }
}
