"use client";

import { useTranslations } from "next-intl";
import type { PointerEvent } from "react";
import { TouchStick } from "../touch-stick";
import type { FootballInput } from "./controls";
import type { Hud } from "./hud";

/** Nửa trái là cần chạy, bên phải ba nút. Tên nút đổi theo đội nào đang cầm bóng. */
export function TouchPad({ input, role }: { input: FootballInput; role: Hud["role"] }) {
  const t = useTranslations("games.football");
  const holdProps = (button: "pass" | "shoot" | "sprint") => ({
    type: "button" as const,
    "data-button": button,
    onPointerDown: (event: PointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      input.hold(button, true);
      navigator.vibrate?.(10);
    },
    onPointerUp: () => input.hold(button, false),
    onPointerCancel: () => input.hold(button, false),
    onLostPointerCapture: () => input.hold(button, false),
  });
  const isDefending = role === "defend";

  return (
    <div className="fb-touch" onContextMenu={(event) => event.preventDefault()}>
      <TouchStick input={input} label={t("stick")} />
      <button {...holdProps("sprint")}>{t("sprint")}</button>
      <button {...holdProps("pass")}>{t(isDefending ? "switch" : "pass")}</button>
      <button {...holdProps("shoot")}>{t(isDefending ? "slide" : "shoot")}</button>
    </div>
  );
}
