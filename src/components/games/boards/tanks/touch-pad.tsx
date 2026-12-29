"use client";

import { useTranslations } from "next-intl";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { TouchStick } from "../touch-stick";
import type { TanksInput } from "./controls";

const REACH = 46;
/** Nhả nhanh mà gần như không kéo thì coi là chạm nhẹ. */
const TAP_MS = 220;

/** Cần trái để chạy; cần phải kéo hướng nào thì ngắm và bắn hướng đó, chạm nhẹ thì tự ngắm. */
export function TouchPad({ input, skill }: { input: TanksInput; skill: ReactNode }) {
  const t = useTranslations("games.tanks");
  const base = useRef<HTMLSpanElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; at: number; far: number } | null>(null);

  const follow = (event: PointerEvent) => {
    const from = drag.current;
    if (from?.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    const far = Math.hypot(dx, dy);
    from.far = Math.max(from.far, far);
    const pull = Math.min(1, far / REACH);
    // Màn hình đi xuống là +z của sân, nên góc dùng thẳng được.
    input.aimTouch(Math.atan2(dy, dx), pull);
    const size = far || 1;
    knob.current!.style.transform = `translate(${(dx / size) * pull * REACH}px, ${(dy / size) * pull * REACH}px)`;
  };
  const release = (event: PointerEvent) => {
    const from = drag.current;
    if (from?.id !== event.pointerId) return;
    drag.current = null;
    input.endAim();
    if (event.type === "pointerup" && from.far < 12 && performance.now() - from.at < TAP_MS)
      input.tap();
    knob.current!.style.transform = base.current!.style.transform = "";
  };

  return (
    <div className="tk-touch" onContextMenu={(event) => event.preventDefault()}>
      <div onPointerDownCapture={() => input.useFinger()}>
        <TouchStick input={input} label={t("stick")} />
      </div>
      <div
        className="tk-aim"
        role="img"
        aria-label={t("aimStick")}
        onPointerDown={(event) => {
          if (drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const { clientX: x, clientY: y, pointerId: id } = event;
          drag.current = { id, x, y, at: performance.now(), far: 0 };
          const box = event.currentTarget.getBoundingClientRect();
          const rest = base.current!;
          const dx = x - box.left - (rest.offsetLeft + rest.offsetWidth / 2);
          const dy = y - box.top - (rest.offsetTop + rest.offsetHeight / 2);
          rest.style.transform = `translate(${dx}px, ${dy}px)`;
          input.useFinger();
        }}
        onPointerMove={follow}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span ref={base}>
          <span ref={knob} />
        </span>
      </div>
      <button
        type="button"
        className="tk-skill-button"
        aria-label={t("buttons.skill")}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          input.useFinger();
          input.hold("skill", true);
          navigator.vibrate?.(8);
        }}
        onPointerUp={() => input.hold("skill", false)}
        onPointerCancel={() => input.hold("skill", false)}
      >
        {skill}
      </button>
    </div>
  );
}
