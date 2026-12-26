"use client";

import { Maximize2, Minimize2, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import { BOOST_MIN_MASS } from "@/games/snake/body";
import type { SnakeMove, SnakeView } from "@/games/snake/game";
import { FEAST, GHOST, MAGNET } from "@/games/snake/wire";
import { cn } from "@/lib/cn";
import { seatColor, seatName, type BoardProps } from "../types";
import { useMedia } from "../use-media";
import { SnakeInput } from "./controls";
import { SnakeEngine, type Report } from "./engine";
import { hudOf, type Hud } from "./hud";
import { ITEM_LOOKS } from "./sprites";
import "./snake.css";

const REPORT_MS = 3_600;
const EFFECTS = [
  ["magnet", MAGNET],
  ["ghost", GHOST],
  ["feast", FEAST],
] as const;

export function SnakeBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<SnakeView, SnakeMove>) {
  const t = useTranslations("games.snake");
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const send = useRef(onMove);
  const [input] = useState(() => new SnakeInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(view, you));
  const [reports, setReports] = useState<Report[]>([]);
  /** `null`: chưa chọn, điện thoại tự mở to khi vào ván. */
  const [wantsFull, setWantsFull] = useState<boolean | null>(null);
  const isPhone = useMedia("(pointer: coarse)");

  const isPlaying = snapshot.status === "playing";
  const isFull = isPlaying && (wantsFull ?? (isPhone && you !== null));
  const seats = view.snakes.map((_, seat) => seat);
  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const names = seats.map(nameOf).join("\n");
  const { field } = view;

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let shown = "";
    const engine = new SnakeEngine({
      stage: stage.current!,
      canvas: canvas.current!,
      map: map.current!,
      live,
      input,
      you,
      names: names.split("\n"),
      colors: names.split("\n").map((_, seat) => root.getPropertyValue(`--seat-${seat}`).trim()),
      itemLabels: {
        magnet: t("items.magnet"),
        ghost: t("items.ghost"),
        feast: t("items.feast"),
        apple: t("items.apple"),
      },
      anchors: anchors.current,
      onMove: (move) => send.current(move),
      // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
      onFrame: (frame) => {
        const next = hudOf(frame, you);
        const key = JSON.stringify(next);
        if (key === shown) return;
        shown = key;
        setHud(next);
      },
      onDeath: (report) => {
        // Mình bị hạ thì giữa màn hình đã báo rồi.
        if (report.seat === you) return;
        setReports((old) => [...old.slice(-2), report]);
        const timer = setTimeout(() => {
          timers.delete(timer);
          setReports((old) => old.filter(({ id }) => id !== report.id));
        }, REPORT_MS);
        timers.add(timer);
      },
    });
    return () => {
      timers.forEach(clearTimeout);
      engine.stop();
    };
  }, [live, input, you, names, field, t]);

  useEffect(() => {
    if (!isFull) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isFull]);

  const { me } = hud;
  const isDead = me?.respawn != null && !hud.isOver;
  let headline: string | number | null = null;
  if (hud.isOver) headline = isPlaying ? t("win", { name: nameOf(hud.rows[0]!.seat) }) : null;
  else if (hud.count !== null) headline = hud.count || t("go");
  else if (hud.showsShrink && !isDead) headline = t("shrink");
  const clock = `${Math.floor(hud.seconds / 60)}:${String(hud.seconds % 60).padStart(2, "0")}`;

  return (
    <section className={cn("sn-game", isFull && "sn-full")}>
      <div
        ref={stage}
        className="sn-stage"
        data-field={field}
        data-playing={isPlaying && you !== null}
      >
        <canvas ref={canvas} className="sn-canvas" role="img" aria-label={t("board")} />
        {seats.map((seat) => (
          <span
            key={seat}
            ref={(element) => {
              anchors.current[seat] = element;
            }}
            className="sn-anchor"
            data-seat-anchor={seat}
          />
        ))}

        <div className="sn-left">
          <p className="sn-clock" data-late={hud.isShrinking} role="timer">
            {clock}
          </p>
          <ol className="sn-rows" aria-label={t("standings")}>
            {hud.rows.map(({ seat, place, mass, isOut }, index) => (
              <li
                key={seat}
                data-you={seat === you}
                data-out={isOut}
                style={{ "--seat": seatColor(seat), "--row": index } as CSSProperties}
              >
                <b>{place}</b>
                <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} className="size-5" />
                <span className="truncate">{nameOf(seat)}</span>
                <output>{mass}</output>
              </li>
            ))}
          </ol>
        </div>

        <div className="sn-right">
          <button
            type="button"
            className="sn-size"
            hidden={!isPlaying}
            aria-label={t(isFull ? "shrinkView" : "expandView")}
            title={t(isFull ? "shrinkView" : "expandView")}
            onClick={() => setWantsFull(!isFull)}
          >
            {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
          <canvas ref={map} className="sn-map" aria-hidden="true" />
        </div>

        <ol className="sn-feed" aria-live="polite">
          {reports.map(({ id, seat, by }) => (
            <li key={id} data-mine={by === you && you !== null}>
              {by === null
                ? t("hitFence", { name: nameOf(seat) })
                : t("killed", { name: nameOf(seat), by: nameOf(by) })}
            </li>
          ))}
        </ol>

        {headline !== null && (
          <p
            key={headline}
            className={cn(
              "sn-headline",
              hud.count !== null && "sn-count",
              hud.isOver ? "sn-win" : hud.showsShrink && "sn-warning",
            )}
          >
            {headline}
          </p>
        )}
        {isDead && (
          <div className="sn-dead">
            <p>{me.killer === null ? t("youHitFence") : t("youDied", { by: nameOf(me.killer) })}</p>
            <p>{t("respawn", { seconds: me.respawn! })}</p>
          </div>
        )}

        {me && !hud.isOver && (
          <div className="sn-me">
            <p>
              <span>{t("length")}</span> <b>{me.mass}</b>
              <span aria-label={t("kills", { count: me.kills })}> 💥 {me.kills}</span>
            </p>
            {EFFECTS.filter(([, bit]) => me.effects & bit).map(([kind]) => (
              <span key={kind} className="sn-effect" title={t(`items.${kind}`)}>
                {ITEM_LOOKS[kind].icon}
              </span>
            ))}
          </div>
        )}
        {me && isPlaying && !hud.isOver && (
          <button
            type="button"
            className="sn-boost"
            aria-label={t("boost")}
            aria-disabled={me.mass <= BOOST_MIN_MASS}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              input.holdButton(true);
              navigator.vibrate?.(10);
            }}
            onPointerUp={() => input.holdButton(false)}
            onPointerCancel={() => input.holdButton(false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            <Zap aria-hidden="true" />
          </button>
        )}
      </div>
      {me && isPlaying && <p className="sn-keys">{t("keys")}</p>}
    </section>
  );
}
