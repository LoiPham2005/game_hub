"use client";

import { useRef, type PointerEvent } from "react";
import type { StickInput } from "./stick-input";
import "./touch-stick.css";

/** Kéo xa chừng này điểm ảnh là chạy hết cỡ. */
const REACH = 46;

/** Cần gạt cảm ứng: đặt ngón tay ở đâu trong nửa trái màn hình thì cần nhảy tới đó. */
export function TouchStick<Button extends string>({
  input,
  label,
}: {
  input: StickInput<Button>;
  label: string;
}) {
  const base = useRef<HTMLSpanElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  const follow = (event: PointerEvent) => {
    const from = drag.current;
    if (from?.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    const far = Math.hypot(dx, dy);
    const pull = Math.min(1, far / REACH);
    const [x, y] = far < 6 ? [0, 0] : [(dx / far) * pull, (dy / far) * pull];
    input.setStick(x, -y);
    knob.current!.style.transform = `translate(${x * REACH}px, ${y * REACH}px)`;
  };
  const release = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    input.setStick(0, 0);
    knob.current!.style.transform = "";
    base.current!.style.transform = "";
  };

  return (
    <div
      className="touch-stick"
      role="img"
      aria-label={label}
      onPointerDown={(event) => {
        if (drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        const box = event.currentTarget.getBoundingClientRect();
        const rest = base.current!;
        const x = event.clientX - box.left - (rest.offsetLeft + rest.offsetWidth / 2);
        const y = event.clientY - box.top - (rest.offsetTop + rest.offsetHeight / 2);
        rest.style.transform = `translate(${x}px, ${y}px)`;
        input.touch();
      }}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span ref={base}>
        <span ref={knob} />
      </span>
    </div>
  );
}
