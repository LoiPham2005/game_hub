"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type PointerEvent } from "react";
import type { ItemKind } from "@/games/racing/physics";
import type { RacingInput } from "./controls";
import { ITEM_ICONS } from "./hud";

/** Kéo ngang chừng này điểm ảnh là bẻ hết lái. */
const REACH = 52;

/** Nửa trái màn hình để bẻ lái, bên phải là các nút. Xe tự lên ga nên không có nút ga. */
export function TouchPad({ input, item }: { input: RacingInput; item: ItemKind | null }) {
  const t = useTranslations("games.racing");
  const knob = useRef<HTMLSpanElement>(null);
  const base = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number } | null>(null);

  useEffect(() => {
    if (!matchMedia("(pointer: coarse)").matches) return;
    input.setTouch(true);
    return () => input.setTouch(false);
  }, [input]);

  const follow = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return;
    const pull = Math.max(-1, Math.min(1, (event.clientX - drag.current.x) / REACH));
    // Bẻ nhẹ thì lái rất nhẹ, dễ giữ xe thẳng.
    input.setWheel(Math.sign(pull) * Math.abs(pull) ** 1.4);
    knob.current!.style.transform = `translateX(${pull * REACH}px)`;
  };
  const release = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    input.setWheel(0);
    knob.current!.style.transform = "";
    base.current!.style.transform = "";
  };
  const holdProps = (action: "drift" | "brake") => ({
    onPointerDown: (event: PointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      input.hold(action, true);
      navigator.vibrate?.(10);
    },
    onPointerUp: () => input.hold(action, false),
    onPointerCancel: () => input.hold(action, false),
    onLostPointerCapture: () => input.hold(action, false),
  });

  return (
    <div className="rc-touch" onContextMenu={(event) => event.preventDefault()}>
      <div
        className="rc-wheel"
        role="img"
        aria-label={t("steer")}
        onPointerDown={(event) => {
          if (drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX };
          // Cần lái nhảy tới đúng chỗ ngón tay vừa đặt.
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
        <span ref={base} className="rc-stick">
          <span ref={knob} />
        </span>
      </div>
      <button type="button" className="rc-brake" {...holdProps("brake")}>
        {t("brake")}
      </button>
      <button
        type="button"
        className="rc-use"
        data-ready={item !== null}
        aria-label={item ? t("useItem", { item: t(`items.${item}`) }) : t("noItem")}
        onPointerDown={() => {
          input.use();
          navigator.vibrate?.(14);
        }}
      >
        <span aria-hidden="true">{item ? ITEM_ICONS[item] : "·"}</span>
      </button>
      <button type="button" className="rc-drift" {...holdProps("drift")}>
        {t("drift")}
      </button>
    </div>
  );
}
