import type { CallWord } from "@/games/claypot/logic";

export type SteerAction = "left" | "right" | "forward" | "back";
export type Steer = { turn: -1 | 0 | 1; walk: -1 | 0 | 1 };

const STEER_KEYS: Record<string, SteerAction> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "forward",
  KeyW: "forward",
  ArrowDown: "back",
  KeyS: "back",
};
const CALL_KEYS: Record<string, CallWord> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "forward",
  ArrowDown: "back",
  KeyX: "stop",
  Space: "hit",
};

const isTyping = ({ target, ctrlKey, metaKey, altKey }: KeyboardEvent) =>
  ctrlKey ||
  metaKey ||
  altKey ||
  (target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)));

/** Gom phím và nút đang giữ thành một lệnh; chỉ gửi khi có gì đổi. */
export class Steering {
  private readonly held = new Set<SteerAction>();
  private sent = "0,0";

  constructor(
    private readonly onSteer: (steer: Steer) => void,
    private readonly onSwing: () => void,
  ) {}

  hold(action: SteerAction, isHeld: boolean): void {
    if (isHeld) this.held.add(action);
    else this.held.delete(action);
    const axis = (plus: SteerAction, minus: SteerAction) =>
      (Number(this.held.has(plus)) - Number(this.held.has(minus))) as -1 | 0 | 1;
    const steer: Steer = { turn: axis("right", "left"), walk: axis("forward", "back") };
    const key = `${steer.turn},${steer.walk}`;
    if (key === this.sent) return;
    this.sent = key;
    this.onSteer(steer);
  }

  release = (): void => {
    for (const action of [...this.held]) this.hold(action, false);
  };

  swing(): void {
    this.release();
    this.onSwing();
  }

  listen(): () => void {
    const press = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      const action = STEER_KEYS[event.code];
      if (!action && event.code !== "Space") return;
      event.preventDefault();
      if (event.repeat) return;
      if (action) this.hold(action, true);
      else this.swing();
    };
    const lift = ({ code }: KeyboardEvent) => {
      const action = STEER_KEYS[code];
      if (action) this.hold(action, false);
    };
    // Rời cửa sổ giữa chừng thì không nhận được lúc nhả phím.
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", this.release);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", this.release);
      this.release();
    };
  }
}

export function listenCalls(onCall: (word: CallWord) => void): () => void {
  const press = (event: KeyboardEvent) => {
    const word = CALL_KEYS[event.code];
    if (!word || isTyping(event)) return;
    event.preventDefault();
    if (!event.repeat) onCall(word);
  };
  window.addEventListener("keydown", press);
  return () => window.removeEventListener("keydown", press);
}
