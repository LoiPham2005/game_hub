"use client";

import { useTranslations } from "next-intl";
import { useRef, type PointerEvent } from "react";
import type { Dir } from "@/games/bomber/logic";
import { stickDirection, type BomberInput } from "./controls";

const REACH = 40;

/** Cần điều khiển và nút bom cho màn cảm ứng. Máy tính không thấy phần này. */
export function TouchPad({ input }: { input: BomberInput }) {
  const t = useTranslations("games.bomber");
  const knob = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dir: Dir | null } | null>(null);

  const follow = (event: PointerEvent) => {
    const current = drag.current;
    if (current?.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - current.x, event.clientY - current.y];
    current.dir = stickDirection(dx, dy, current.dir);
    input.setStick(current.dir);
    const pull = Math.min(1, REACH / Math.max(1, Math.hypot(dx, dy)));
    knob.current!.style.transform = `translate(${dx * pull}px, ${dy * pull}px)`;
  };
  const release = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    input.setStick(null);
    knob.current!.style.transform = "";
  };

  return (
    <div className="bm-pad">
      <div
        className="bm-stick"
        role="img"
        aria-label={t("stick")}
        onPointerDown={(event) => {
          if (drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const box = event.currentTarget.getBoundingClientRect();
          drag.current = {
            id: event.pointerId,
            x: box.left + box.width / 2,
            y: box.top + box.height / 2,
            dir: null,
          };
          follow(event);
        }}
        onPointerMove={follow}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span ref={knob} />
      </div>
      <button
        type="button"
        className="bm-bomb"
        aria-label={t("bomb")}
        onPointerDown={() => {
          input.plant();
          navigator.vibrate?.(12);
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span aria-hidden="true">💣</span>
      </button>
    </div>
  );
}
