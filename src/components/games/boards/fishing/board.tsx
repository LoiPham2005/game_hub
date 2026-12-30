"use client";
import { useTranslations } from "next-intl";
import { Fish, Flame, Waves, Anchor } from "lucide-react";
import { species, type Frame, type Move } from "@/games/fishing/logic";
import { playSound } from "../../sound";
import type { BoardProps } from "../types";
import { Arena, animate, keyboard, useContest, type Field } from "../contest";
import { sea, depth, water } from "./sea";

function hud(f: Frame, i: number) {
  const p = f.players[i]!;
  return {
    seconds: Math.ceil((f.end - Math.max(0, f.time)) / 20),
    phase: p.phase,
    kg: p.weight,
    n: p.haul,
    name: species[p.fish]!,
    best: p.best,
    streak: p.streak,
    count: p.count,
    cool: Math.max(0, Math.ceil((p.cool - f.time) / 20)),
  };
}
function cue(a: Frame, b: Frame, i: number) {
  const p = a.players[i]!,
    q = b.players[i]!;
  if (p.phase !== q.phase && q.phase !== "ready")
    playSound(
      ({ wait: "splash", bite: "bell", reel: "rattle", caught: "coin", lost: "bubble" } as const)[
        q.phase
      ],
    );
  if (q.cool > p.cool) playSound("shield");
}
function mount({ canvas, get, seat, send, active }: Field<Frame, Move>) {
  let at = 0,
    last = -Infinity;
  const stop = animate(canvas, (c, s) => {
    const f = get();
    if (last !== f.time) {
      at = s.now;
      last = f.time;
    }
    sea(c, s, f, seat, (s.now - at) * 20);
  });
  const phase = () => get().players[seat]!.phase;
  const press = canvas.closest(".gc")!.querySelector<HTMLButtonElement>("[data-pull]");
  let held = false;
  const pull = () => {
      held = true;
      send({ pull: true });
    },
    release = () => {
      held = false;
    };
  const cast = (e: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect();
    const lane = Math.floor(((e.clientY - bounds.top) / bounds.height - water) / depth);
    if (phase() === "ready" && lane >= 0 && lane <= 4) send({ cast: lane });
    else if (phase() === "bite" || phase() === "reel") {
      canvas.setPointerCapture(e.pointerId);
      pull();
    }
  };
  const start = (e: PointerEvent) => {
    press!.setPointerCapture(e.pointerId);
    pull();
  };
  press?.addEventListener("pointerdown", start);
  press?.addEventListener("lostpointercapture", release);
  canvas.addEventListener("pointerdown", cast);
  canvas.addEventListener("lostpointercapture", release);
  window.addEventListener("blur", release);
  const keys = keyboard(
    active,
    ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "KeyE", "Space"],
    (k, d) => {
      if (k === "Space") {
        if (!d) release();
        else if (phase() !== "ready") pull();
      } else if (d) send(k === "KeyE" ? { calm: true } : { cast: Number(k.at(-1)) - 1 });
    },
  );
  const timer = setInterval(() => {
    if (held && phase() === "reel") send({ pull: true });
  }, 50);
  return () => {
    stop();
    keys();
    clearInterval(timer);
    window.removeEventListener("blur", release);
    canvas.removeEventListener("pointerdown", cast);
    canvas.removeEventListener("lostpointercapture", release);
    press?.removeEventListener("pointerdown", start);
    press?.removeEventListener("lostpointercapture", release);
  };
}
export function FishingBoard(props: BoardProps<Frame, Move>) {
  const t = useTranslations("games.fishing"),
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
      <div className="gc-field" data-phase={h.phase}>
        <canvas ref={canvas} aria-label={t("cast")} style={{ cursor: "crosshair" }} />
        <div
          className="gc-hint"
          style={{ color: h.phase === "bite" || h.phase === "caught" ? "#ffdf58" : "white" }}
        >
          {props.you === null
            ? t("watch")
            : h.phase === "caught"
              ? t("caught", { name: t(h.name), kg: h.kg, n: h.n })
              : t(h.phase)}
        </div>
      </div>
      <footer>
        <div className="gc-line">
          <Fish />
          {h.count}
          <Flame color="#ffad53" />
          {h.streak}
        </div>
        <span style={{ marginRight: "auto", fontSize: 12 }}>{h.best ? h.best + "kg" : ""}</span>
        {props.you !== null && (
          <>
            <button
              disabled={!active || h.phase !== "reel" || !!h.cool}
              onClick={() => props.onMove({ calm: true })}
            >
              <Waves />
              {h.cool ? h.cool + "s" : t("calm")}
              <kbd>E</kbd>
            </button>
            <button
              className="gc-main"
              data-pull
              disabled={!active || !["wait", "bite", "reel"].includes(h.phase)}
            >
              <Anchor />
              {t(h.phase === "reel" ? "pull" : "hook")}
              <kbd>Space</kbd>
            </button>
          </>
        )}
      </footer>
    </Arena>
  );
}
