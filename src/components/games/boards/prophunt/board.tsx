"use client";

import {
  Clock3,
  AudioLines,
  EyeOff,
  Maximize2,
  Minimize2,
  ScanLine,
  Search,
  Shuffle,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { END, forms, PREP, W, type Frame, type Move } from "@/games/prophunt/logic";
import { playSound } from "../../sound";
import { MuteButton } from "../mute-button";
import { useFullStage } from "../use-full-stage";
import { seatName, type BoardProps } from "../types";
import { scene } from "./scene";
import "./style.css";

function hud(f: Frame, seat: number | null) {
  const p = f.me;
  const left = Math.max(0, Math.ceil(((f.time < PREP ? PREP : END) - f.time) / 10));
  const event =
    f.signals.find((e) => e.kind === "hit") ??
    f.signals.find((e) => e.seat === seat && ["cold", "hot", "scan"].includes(e.kind)) ??
    f.signals.find((e) => e.kind === "ping") ??
    f.signals.find((e) => e.at === p?.at || e.kind === "smoke");
  return {
    left,
    whistle: f.time >= PREP && left > 10 ? ((left - 11) % 20) + 1 : 0,
    prep: f.time < PREP,
    count: f.left,
    role: !p ? "watch" : p.out ? "caught" : p.hunter ? "seek" : "hide",
    form: p ? forms[p.form - 1] : null,
    main: Math.max(0, Math.ceil(((p?.ready ?? 0) - f.time) / 10)),
    skill: Math.max(0, Math.ceil(((p?.skill ?? 0) - f.time) / 10)),
    ghost: (p?.ghost ?? 0) > f.time,
    event,
    done: !!f.places,
  };
}
export function PropHuntBoard({ view, live, snapshot, you, onMove }: BoardProps<Frame, Move>) {
  const t = useTranslations("games.prophunt");
  const host = useRef<HTMLDivElement>(null),
    send = useRef(onMove);
  const [h, setHud] = useState(() => hud(view, you));
  const [failed, setFailed] = useState(false);
  const playing = snapshot.status === "playing";
  const [full, setFull] = useFullStage(playing && !failed, you !== null);
  useEffect(() => {
    send.current = onMove;
  }, [onMove]);
  useEffect(() => {
    const el = host.current!;
    const get = () => live.latest() as Frame;
    let engine: ReturnType<typeof scene>;
    try {
      engine = scene(el, get);
    } catch (error) {
      console.error("Prop Hunt WebGL", error);
      const id = setTimeout(() => setFailed(true));
      return () => clearTimeout(id);
    }
    let prev = hud(get(), you),
      dir = 0;
    const update = () => {
      const f = get(),
        next = hud(f, you);
      if (next.count < prev.count) playSound("capture");
      else if (!next.prep && prev.prep) playSound("go");
      else if (next.form !== prev.form) playSound("pop");
      else if (next.ghost && !prev.ghost) playSound("whoosh");
      else if (next.event?.until !== prev.event?.until && next.event)
        playSound(
          next.event.kind === "ping" ? "whistle" : next.event.kind === "miss" ? "thud" : "beep",
        );
      else if (next.left !== prev.left && next.left <= 3) playSound("beep");
      if (JSON.stringify(next) !== JSON.stringify(prev)) setHud(next);
      prev = next;
    };
    const sync = setTimeout(() => setHud(hud(get(), you)));
    const stop = live.subscribe(update);
    const keys: Record<string, number> = {
      KeyA: -1,
      ArrowLeft: -1,
      KeyD: 1,
      ArrowRight: 1,
      KeyW: -W,
      ArrowUp: -W,
      KeyS: W,
      ArrowDown: W,
    };
    const move = (m: Move) => {
      const f = get();
      if (playing && f.me && !f.me.out && !f.places) send.current(m);
    };
    const down = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,[contenteditable="true"]'))
      )
        return;
      if (!keys[e.code] && e.code !== "Space" && e.code !== "KeyE") return;
      if (!playing || you === null) return;
      e.preventDefault();
      if (e.repeat) return;
      if (keys[e.code]) {
        dir = keys[e.code]!;
        move({ dir: engine.direction(dir) });
      } else move({ action: e.code === "Space" ? "main" : "skill" });
    };
    const up = (e: KeyboardEvent) => {
      if (keys[e.code] === dir) dir = 0;
    };
    const blur = () => {
      dir = 0;
    };
    const tap = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect(),
        target = engine.pick(e.clientX - rect.left, e.clientY - rect.top);
      if (target >= 0) move({ target });
    };
    const interval = setInterval(() => {
      if (dir) move({ dir: engine.direction(dir) });
    }, 90);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    el.addEventListener("pointerdown", tap);
    return () => {
      clearTimeout(sync);
      clearInterval(interval);
      stop();
      engine.dispose();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      el.removeEventListener("pointerdown", tap);
    };
  }, [live, playing, you]);
  const seek = h.role === "seek",
    can = playing && !h.done && (seek || h.role === "hide"),
    blind = h.prep && h.role !== "hide";
  const role = seek
    ? t("seek")
    : h.role === "hide"
      ? t("hide")
      : h.role === "caught"
        ? t("caught")
        : t("watch");
  const message = h.done
    ? t(h.count ? "hideWin" : "seekWin")
    : blind
      ? t("hunt")
      : h.ghost
        ? t("invisible")
        : h.event
          ? t(h.event.kind, { name: seatName(snapshot, h.event.seat) })
          : h.prep
            ? t("prepare")
            : seek
              ? t("hunt")
              : can
                ? t("survive")
                : t("observe");
  return (
    <section
      className="ph-stage"
      data-full={full && !failed}
      data-role={h.role}
      data-form={h.form}
      data-prep={h.prep}
    >
      <div className="ph-top">
        <b>
          <Clock3 />
          {Math.floor(h.left / 60)}:{String(h.left % 60).padStart(2, "0")}
        </b>
        <span>{role}</span>
        {h.whistle > 0 && !h.done && (
          <b className="ph-whistle" title={t("ping")}>
            <AudioLines />
            {h.whistle}
          </b>
        )}
        <b>
          <Users />
          {h.count}
        </b>
        <MuteButton />
        {playing && !failed && (
          <button aria-label={t(full ? "shrink" : "expand")} onClick={() => setFull(!full)}>
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      </div>
      <div className="ph-map" ref={host} />
      {failed ? (
        <div className="ph-mask">{t("failed")}</div>
      ) : blind ? (
        <div className="ph-mask">
          <EyeOff />
          <strong>{h.left}</strong>
          {t("wait")}
        </div>
      ) : null}
      {h.done && playing && <div className="ph-result">{message}</div>}
      <div className="ph-bottom">
        <div aria-live="polite" className="ph-note">
          {message}
        </div>
        {can && !blind && (
          <div className="ph-actions">
            <button disabled={h.main > 0} onClick={() => onMove({ action: "main" })}>
              {seek ? <Search /> : <Shuffle />}
              {seek ? t("check") : t("change")} {h.main || <kbd>␣</kbd>}
            </button>
            <button disabled={h.prep || h.skill > 0} onClick={() => onMove({ action: "skill" })}>
              {seek ? <ScanLine /> : <EyeOff />}
              {seek ? t("radar") : t("clone")} {h.skill || <kbd>E</kbd>}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
