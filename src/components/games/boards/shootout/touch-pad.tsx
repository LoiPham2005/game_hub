"use client";

import { ArrowUpFromLine, Bomb, Crosshair, Redo2, RefreshCw, Repeat, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { TouchStick } from "../touch-stick";
import type { Button, ShootoutInput } from "./controls";

type Drag = { id: number; x: number; y: number };

/** Nửa trái là cần chạy, nửa phải vuốt để xoay; giữ nút bắn rồi vuốt thì vừa bắn vừa xoay. */
export function TouchPad({ input, hasOffer }: { input: ShootoutInput; hasOffer: boolean }) {
  const t = useTranslations("games.shootout");
  const drags = useRef(new Map<number, Drag>());

  const start = (event: PointerEvent) => {
    if (event.pointerType === "mouse") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    input.isTouch = true;
    drags.current.set(event.pointerId, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    });
  };
  const move = (event: PointerEvent) => {
    const last = drags.current.get(event.pointerId);
    if (!last) return;
    input.turn(event.clientX - last.x, event.clientY - last.y);
    [last.x, last.y] = [event.clientX, event.clientY];
  };
  const end = (event: PointerEvent) => void drags.current.delete(event.pointerId);

  const button = (name: Exclude<Button, "sprint" | "board">, icon: ReactNode, isToggle = false) => (
    <button
      type="button"
      data-button={name}
      aria-label={t(`buttons.${name}`)}
      onPointerDown={(event) => {
        start(event);
        if (isToggle) {
          const isOn = event.currentTarget.dataset.on !== "true";
          event.currentTarget.dataset.on = String(isOn);
          input.hold(name, isOn);
        } else input.hold(name, true);
        navigator.vibrate?.(8);
      }}
      onPointerMove={move}
      onPointerUp={(event) => {
        end(event);
        if (!isToggle) input.hold(name, false);
      }}
      onPointerCancel={(event) => {
        end(event);
        if (!isToggle) input.hold(name, false);
      }}
    >
      {icon}
    </button>
  );

  return (
    <div className="so-touch" onContextMenu={(event) => event.preventDefault()}>
      <div
        className="so-look"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <div onPointerDownCapture={() => (input.isTouch = true)}>
        <TouchStick input={input} label={t("stick")} />
      </div>
      {button("fire", <Crosshair />)}
      {button("aim", <Target />, true)}
      {button("jump", <ArrowUpFromLine />)}
      {button("roll", <Redo2 />)}
      {button("reload", <RefreshCw />)}
      {button("grenade", <Bomb />)}
      {button("swap", <Repeat />)}
      {hasOffer && button("take", <b>{t("buttons.take")}</b>)}
    </div>
  );
}
