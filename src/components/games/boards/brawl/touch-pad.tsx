"use client";

import { useTranslations } from "next-intl";
import { useRef, type PointerEvent } from "react";
import { ENERGY_MAX, SPECIAL_COST, type Button } from "@/games/brawl/fighter";
import type { BrawlInput } from "./controls";

const REACH = 46;
const DEAD_X = 15;
const DEAD_Y = 27;

/** Bên trái: cần đi, nhảy, ngồi. Bên phải: bốn nút đòn. */
export function TouchPad({ input, energy }: { input: BrawlInput; energy: number }) {
  const t = useTranslations("games.brawl");
  const base = useRef<HTMLSpanElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  const follow = (event: PointerEvent) => {
    const held = drag.current;
    if (held?.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
    const far = Math.max(1, Math.hypot(dx, dy));
    const pull = Math.min(1, REACH / far);
    knob.current!.style.transform = `translate(${dx * pull}px, ${dy * pull}px)`;
    input.setStick(
      Math.abs(dx) > DEAD_X ? Math.sign(dx) : 0,
      // Kéo ngang là chính thì không nhảy nhầm.
      Math.abs(dy) > Math.max(DEAD_Y, Math.abs(dx) * 0.55) ? Math.sign(dy) : 0,
    );
  };
  const release = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    input.setStick(0, 0);
    knob.current!.style.transform = "";
    base.current!.style.transform = "";
  };
  const press = (button: Button) => () => {
    input.push(button);
    navigator.vibrate?.(10);
  };

  return (
    <div className="bw-touch" onContextMenu={(event) => event.preventDefault()}>
      <div
        className="bw-zone"
        role="img"
        aria-label={t("stick")}
        onPointerDown={(event) => {
          if (drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          // Cần nhảy tới đúng chỗ ngón tay vừa đặt.
          const box = event.currentTarget.getBoundingClientRect();
          const rest = base.current!;
          const x = event.clientX - box.left - (rest.offsetLeft + rest.offsetWidth / 2);
          const y = event.clientY - box.top - (rest.offsetTop + rest.offsetHeight / 2);
          rest.style.transform = `translate(${x}px, ${y}px)`;
        }}
        onPointerMove={follow}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span ref={base} className="bw-stick">
          <span ref={knob} />
        </span>
      </div>
      <div className="bw-pad">
        <button
          type="button"
          className="bw-special"
          data-ready={energy >= SPECIAL_COST}
          data-super={energy >= ENERGY_MAX}
          onPointerDown={press("special")}
        >
          {t(energy >= ENERGY_MAX ? "super" : "special")}
        </button>
        <button type="button" className="bw-kick" onPointerDown={press("kick")}>
          {t("kick")}
        </button>
        <button
          type="button"
          className="bw-block"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            input.holdBlock(true);
          }}
          onPointerUp={() => input.holdBlock(false)}
          onPointerCancel={() => input.holdBlock(false)}
          onLostPointerCapture={() => input.holdBlock(false)}
        >
          {t("block")}
        </button>
        <button type="button" className="bw-punch" onPointerDown={press("punch")}>
          {t("punch")}
        </button>
      </div>
    </div>
  );
}
