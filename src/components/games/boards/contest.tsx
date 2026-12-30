"use client";
import { Crown, Maximize2, Minimize2, Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Contest } from "@/games/contest";
import { seatColor, seatName, type BoardProps } from "./types";
import { MuteButton } from "./mute-button";
import { useFullStage } from "./use-full-stage";
import { playSound } from "../sound";
import "./contest.css";

export type Field<F, M> = {
  canvas: HTMLCanvasElement;
  get: () => F;
  seat: number;
  send: (move: M) => void;
  active: boolean;
};
export function useContest<F extends Contest, M, H>(
  props: BoardProps<F, M>,
  summary: (f: F, i: number) => H,
  mount: (field: Field<F, M>) => () => void,
  cue: (a: F, b: F, i: number) => void,
) {
  const { you, live, snapshot, onMove, view } = props,
    seat = you ?? 0;
  const active = you !== null && snapshot.status === "playing";
  const canvas = useRef<HTMLCanvasElement>(null),
    sender = useRef(onMove);
  useEffect(() => {
    sender.current = onMove;
  }, [onMove]);
  const read = (f: F) => ({
    scores: f.players.map((p) => p.score),
    places: f.places,
    count: Math.max(0, Math.ceil(-f.time / 20)),
    h: summary(f, seat),
  });
  const [state, setState] = useState(() => read(view));
  useEffect(() => {
    const get = () => live.latest() as F;
    let last = get(),
      key = "";
    const update = () => {
      const f = get();
      if (f.time > last.time) {
        if (last.time < 0 && Math.ceil(-f.time / 20) !== Math.ceil(-last.time / 20))
          playSound(f.time >= 0 ? "go" : "beep");
        cue(last, f, seat);
      }
      last = f;
      const next = {
        scores: f.players.map((p) => p.score),
        places: f.places,
        count: Math.max(0, Math.ceil(-f.time / 20)),
        h: summary(f, seat),
      };
      const k = JSON.stringify(next);
      if (k !== key) {
        key = k;
        setState(next);
      }
    };
    const stop = live.subscribe(update),
      timer = setTimeout(update);
    const dispose = mount({
      canvas: canvas.current!,
      get,
      seat,
      active,
      send: (m) => {
        const f = get();
        if (active && !f.places && f.time >= 0) sender.current(m);
      },
    });
    return () => {
      stop();
      clearTimeout(timer);
      dispose();
    };
  }, [mount, summary, cue, live, seat, active]);
  const attach = useCallback((node: HTMLCanvasElement | null) => {
    canvas.current = node;
  }, []);
  return { ...state, canvas: attach, active: active && !state.places, seat, snapshot, you };
}
type ArenaProps = {
  snapshot: BoardProps<unknown, unknown>["snapshot"];
  you: number | null;
  scores: number[];
  count: number;
  places: number[] | null;
  seconds: number;
  children: ReactNode;
};
export function Arena({ snapshot, you, scores, count, places, seconds, children }: ArenaProps) {
  const t = useTranslations("games.contest"),
    playing = snapshot.status === "playing";
  const [full, setFull] = useFullStage(playing, you !== null);
  const top = Math.max(...scores);
  return (
    <section
      className={"gc gc-" + snapshot.gameId}
      data-full={full}
      data-ready={!count && !places}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header>
        <div className="gc-scores">
          {scores.map((score, i) => (
            <div data-seat-anchor={i} data-me={you === i} key={i}>
              <i style={{ background: seatColor(i) }} />
              {score > 0 && score === top && <Crown />}
              <span>{i === you ? t("you") : seatName(snapshot, i)}</span>
              <strong>{score}</strong>
            </div>
          ))}
        </div>
        <b data-urgent={seconds <= 10}>
          <Timer />
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </b>
        <MuteButton />
        {playing && (
          <button aria-label={t(full ? "small" : "full")} onClick={() => setFull(!full)}>
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      </header>
      {children}
      {(count > 0 || places) && (
        <div className="gc-curtain">
          <strong key={count}>
            {count ||
              (places?.every((x) => x === 1)
                ? t("draw")
                : you === null
                  ? t("end")
                  : t("place", { n: places?.[you] ?? 1 }))}
          </strong>
        </div>
      )}
    </section>
  );
}

export function keyboard(
  enabled: boolean,
  keys: string[],
  action: (key: string, down: boolean) => void,
) {
  if (!enabled) return () => {};
  const pressed = new Set<string>();
  const listen = (e: KeyboardEvent) => {
    if (!keys.includes(e.code) || e.ctrlKey || e.altKey || e.metaKey) return;
    if (
      e.target instanceof HTMLElement &&
      e.target.closest("input,textarea,select,[contenteditable],dialog") &&
      !pressed.has(e.code)
    )
      return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.type === "keydown") {
      pressed.add(e.code);
      action(e.code, true);
    } else if (pressed.delete(e.code)) action(e.code, false);
  };
  window.addEventListener("keydown", listen);
  window.addEventListener("keyup", listen);
  return () => {
    window.removeEventListener("keydown", listen);
    window.removeEventListener("keyup", listen);
  };
}

export type Size = { w: number; h: number; now: number; reduced: boolean };
export function animate(
  canvas: HTMLCanvasElement,
  paint: (c: CanvasRenderingContext2D, size: Size) => void,
) {
  const c = canvas.getContext("2d")!,
    reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let id = 0,
    w = 0,
    h = 0;
  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const ratio = Math.min(1.75, devicePixelRatio);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  const run = (now: number) => {
    if (w && h) {
      c.clearRect(0, 0, w, h);
      c.save();
      paint(c, { w, h, now: now * 0.001, reduced });
      c.restore();
    }
    id = requestAnimationFrame(run);
  };
  id = requestAnimationFrame(run);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(id);
  };
}
