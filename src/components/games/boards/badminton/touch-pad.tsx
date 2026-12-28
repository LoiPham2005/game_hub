"use client";

import { useTranslations } from "next-intl";
import { SHOTS } from "@/games/badminton/rally";
import { TouchStick } from "../touch-stick";
import type { BadmintonInput } from "./controls";

/** Nửa trái là cần chạy, bên phải ba nút đánh; lúc cầm cầu thì ba nút là ba kiểu giao. */
export function TouchPad({
  input,
  isServing,
  isHot,
}: {
  input: BadmintonInput;
  isServing: boolean;
  /** Đủ nội lực: nút đập sáng rực. */
  isHot: boolean;
}) {
  const t = useTranslations("games.badminton");
  return (
    <div className="bd-touch" onContextMenu={(event) => event.preventDefault()}>
      <TouchStick input={input} label={t("stick")} />
      {SHOTS.map((shot) => (
        <button
          key={shot}
          type="button"
          data-button={shot}
          data-hot={shot === "smash" && isHot && !isServing}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            input.hold(shot, true);
            navigator.vibrate?.(10);
          }}
          onPointerUp={() => input.hold(shot, false)}
          onPointerCancel={() => input.hold(shot, false)}
          onLostPointerCapture={() => input.hold(shot, false)}
        >
          {t(`${isServing ? "serves" : "shots"}.${shot}`)}
        </button>
      ))}
    </div>
  );
}
