"use client";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ArrowDownToLine,
  RotateCw,
  RotateCcw,
  Shield,
  Repeat,
} from "lucide-react";

import { interval, type Frame, type Move } from "@/games/blocks/logic";
import type { BoardProps } from "../types";
import { Arena, animate, keyboard, useContest, type Field } from "../contest";
import { playSound } from "../../sound";
import { paint } from "./engine";
import "./style.css";
type Action = Move["action"];
const controls = {
  KeyC: "hold",
  ArrowLeft: "left",
  ArrowDown: "down",
  ArrowRight: "right",
  KeyZ: "back",
  ArrowUp: "turn",
  KeyX: "turn",
  Space: "drop",
  KeyE: "guard",
} as const;
function hud(f: Frame, i: number) {
  const p = f.players[i]!;
  return {
    energy: p.energy,
    pending: p.pending,
    grace: p.grace,
    combo: p.combo,
    swapped: p.swapped,
    lines: p.lines,
    level: (f.fast ? 11 : 17) - interval(f),
    seconds: Math.ceil((f.end - Math.max(f.time, 0)) / 20),
    index: p.index,
    rival: f.players[1 - i]!.index,
  };
}
function cue(a: Frame, b: Frame, i: number) {
  const p = a.players[i]!,
    q = b.players[i]!;
  if (p.shields !== q.shields) playSound("shield");
  else if (q.pending > p.pending) playSound("alarm");
  else if (p.flash !== q.flash) playSound(q.combo > 1 ? "coin" : "pickup");
  else if (p.landed !== q.landed) playSound("thud");
  else if (p.held !== q.held) playSound("whoosh");
  else if (p.r !== q.r) playSound("pop");
}
function mount({ canvas, get, send, seat, active }: Field<Frame, Move>) {
  const stop = animate(canvas, (c, s) => paint(c, s, get(), seat));
  const root = canvas.closest(".gc")!;
  let timer = 0,
    held: Action | null = null;
  const release = () => {
    clearTimeout(timer);
    held = null;
  };
  const press = (action: Action) => {
    release();
    held = action;
    send({ action });
    if (["left", "right", "down"].includes(action)) {
      const repeat = () => {
        send({ action });
        timer = window.setTimeout(repeat, action === "down" ? 52 : 78);
      };
      timer = window.setTimeout(repeat, 155);
    }
  };
  const keys = keyboard(active, Object.keys(controls), (code, down) => {
    const a = controls[code as keyof typeof controls];
    if (down) press(a);
    else if (a === held) release();
  });
  const buttons = root.querySelectorAll<HTMLButtonElement>("[data-block]");
  function onPress(e: PointerEvent) {
    const b = e.currentTarget as HTMLButtonElement;
    b.setPointerCapture(e.pointerId);
    press(b.dataset.block as Action);
  }
  buttons.forEach((b) => {
    b.addEventListener("pointerdown", onPress);
    b.addEventListener("lostpointercapture", release);
  });
  window.addEventListener("blur", release);
  return () => {
    stop();
    release();
    keys();
    window.removeEventListener("blur", release);
    buttons.forEach((b) => {
      b.removeEventListener("pointerdown", onPress);
      b.removeEventListener("lostpointercapture", release);
    });
  };
}
const buttons = [
  ["hold", Repeat, "C"],
  ["left", ArrowLeft, "←"],
  ["down", ArrowDown, "↓"],
  ["right", ArrowRight, "→"],
  ["back", RotateCcw, "Z"],
  ["turn", RotateCw, "↑"],
  ["drop", ArrowDownToLine, "Space"],
  ["guard", Shield, "E"],
] as const;
export function BlocksBoard(props: BoardProps<Frame, Move>) {
  const t = useTranslations("games.blocks"),
    { h, canvas, active, scores, places, count } = useContest(props, hud, mount, cue);

  return (
    <Arena
      scores={scores}
      places={places}
      count={count}
      snapshot={props.snapshot}
      you={props.you}
      seconds={h.seconds}
    >
      <div className="gc-field" data-index={h.index} data-rival={h.rival} data-swapped={h.swapped}>
        <canvas
          ref={canvas}
          data-hold={t("hold")}
          data-next={t("next")}
          data-rival={t("rival")}
          data-lines={t("lines")}
        />
      </div>
      <div className="gx-meta">
        <b>
          {t("lines")} {h.lines}
        </b>
        <span>Lv {h.level}</span>
        {h.combo > 1 && (
          <span>
            {t("combo")} ×{h.combo}
          </span>
        )}
        {h.pending > 0 && (
          <strong>
            {t("incoming")} +{h.pending} · {h.grace}↓
          </strong>
        )}
        <span>
          <Shield />
          {h.energy}/6
        </span>
      </div>
      {props.you !== null && (
        <footer>
          {buttons.map(([act, Icon, key]) => (
            <button
              key={act}
              data-block={act}
              className={act === "drop" ? "gc-main" : ""}
              disabled={
                !active ||
                (act === "hold" && h.swapped) ||
                (act === "guard" && (h.energy < 3 || !h.pending))
              }
              aria-label={t(act)}
              title={t(act) + " · " + key}
              onClick={(e) => {
                if (e.detail === 0) props.onMove({ action: act });
              }}
            >
              <Icon />
              <span>{t(act)}</span>
              <kbd>{key}</kbd>
            </button>
          ))}
        </footer>
      )}
    </Arena>
  );
}
