"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import type { BomberMove, BomberView } from "@/games/bomber/game";
import { cn } from "@/lib/cn";
import { seatColor, seatName, type BoardProps } from "../types";
import { BomberInput } from "./controls";
import { BomberEngine, type Death } from "./engine";
import { hudOf, type Hud } from "./hud";
import { TouchPad } from "./touch-pad";
import "./bomber.css";

const FACE_SIZE = 128;

export function BomberBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<BomberView, BomberMove>) {
  const t = useTranslations("games.bomber");
  const canvas = useRef<HTMLCanvasElement>(null);
  const faces = useRef<HTMLDivElement>(null);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const send = useRef(onMove);
  const [input] = useState(() => new BomberInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(view));
  const [deaths, setDeaths] = useState<Death[]>([]);

  const isPlaying = snapshot.status === "playing";
  const seats = view.players.map((_, seat) => seat);
  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const avatarOf = (seat: number) => snapshot.seats[seat]?.avatar ?? "rat";
  const names = seats.map(nameOf).join("\n");
  const avatars = seats.map(avatarOf).join(" ");

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    const engine = new BomberEngine({
      canvas: canvas.current!,
      live,
      input,
      you,
      names: names.split("\n"),
      colors: names.split("\n").map((_, seat) => root.getPropertyValue(`--seat-${seat}`).trim()),
      itemLabels: {
        bombs: t("items.bombs"),
        fire: t("items.fire"),
        speed: t("items.speed"),
        kick: t("items.kick"),
        shield: t("items.shield"),
      },
      anchors: anchors.current,
      onMove: (move) => send.current(move),
      // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
      onFrame: (frame) => {
        const next = hudOf(frame);
        const key = JSON.stringify(next);
        if (key === shown) return;
        shown = key;
        setHud(next);
        if (frame.tick < 0) setDeaths((old) => (old.length === 0 ? old : []));
      },
      onDeath: (death) => setDeaths((old) => [...old.slice(-2), death]),
    });
    faces.current!.querySelectorAll("svg").forEach((svg, seat) => {
      void drawFace(svg).then((face) => engine.setFace(seat, face));
    });
    const unlisten = input.listen(() => engine.isPlaying);
    return () => {
      unlisten();
      input.release();
      engine.stop();
    };
  }, [live, input, you, names, avatars, t]);

  // Điện thoại màn ngắn: kéo sân lên để thấy cả nút điều khiển.
  useEffect(() => {
    if (isPlaying && you !== null && matchMedia("(pointer: coarse)").matches) {
      canvas.current!.closest(".bm-game")!.scrollIntoView({ block: "start" });
    }
  }, [isPlaying, you]);

  const me = you === null ? null : hud.players[you];
  const winner = hud.over ? hud.players.findIndex(({ alive }) => alive) : -1;
  // Ván khép lại rồi thì khung kết quả phía trên đã báo ai thắng, khỏi che sân.
  let headline: string | number | null = hud.banner && t(hud.banner);
  if (hud.over) {
    const result = winner >= 0 ? t("win", { name: nameOf(winner) }) : t("draw");
    headline = isPlaying ? result : null;
  } else if (hud.count !== null) {
    headline = hud.count || t("go");
  }

  return (
    <section className="bm-game">
      <div ref={faces} hidden>
        {seats.map((seat) => (
          <Avatar key={seat} id={avatarOf(seat)} />
        ))}
      </div>
      <PlayerCards hud={hud} avatarOf={avatarOf} nameOf={nameOf} you={you} />
      <div className="bm-stage">
        <canvas ref={canvas} role="img" aria-label={t("board")} />
        {seats.map((seat) => (
          <span
            key={seat}
            ref={(element) => {
              anchors.current[seat] = element;
            }}
            className="bm-anchor"
            data-seat-anchor={seat}
          />
        ))}
        {headline !== null && (
          <p
            key={headline}
            className={cn(
              "bm-headline",
              hud.count !== null && !hud.over && "bm-count",
              hud.over ? "bm-result" : hud.banner && "bm-warning",
            )}
          >
            {headline}
          </p>
        )}
        <ol className="bm-feed" aria-live="polite">
          {deaths.map(({ id, victim, killer, fromSky }) => (
            <li key={id}>
              {killer === null
                ? t(fromSky ? "sky" : "crushed", { victim: nameOf(victim) })
                : killer === victim
                  ? t("self", { victim: nameOf(victim) })
                  : t("killed", { killer: nameOf(killer), victim: nameOf(victim) })}
            </li>
          ))}
        </ol>
      </div>
      {me?.alive && !hud.over && (
        <>
          <TouchPad input={input} />
          <p className="bm-keys">{t("keys")}</p>
        </>
      )}
      {me && !me.alive && !hud.over && <p className="bm-ghost">{t("ghost")}</p>}
    </section>
  );
}

function PlayerCards({
  hud,
  avatarOf,
  nameOf,
  you,
}: {
  hud: Hud;
  avatarOf: (seat: number) => Parameters<typeof Avatar>[0]["id"];
  nameOf: (seat: number) => string;
  you: number | null;
}) {
  const t = useTranslations("games.bomber");
  const clock = `${Math.floor(hud.seconds / 60)}:${String(hud.seconds % 60).padStart(2, "0")}`;
  return (
    <div className="bm-hud">
      <ul>
        {hud.players.map(({ alive, bombs, fire, speed, kick, shield }, seat) => (
          <li
            key={seat}
            data-alive={alive}
            data-you={seat === you}
            style={{ "--seat": seatColor(seat) } as CSSProperties}
          >
            <Avatar id={avatarOf(seat)} className="size-8" />
            <div className="min-w-0">
              <p className="flex gap-1 text-sm leading-tight font-bold">
                <span className="truncate">{nameOf(seat)}</span>
                {alive && kick && <span title={t("items.kick")}>🦵</span>}
                {alive && shield && <span title={t("items.shield")}>🛡️</span>}
              </p>
              {alive ? (
                <p className="bm-stats">
                  <span className="sr-only">{t("stats", { bombs, fire, speed })}</span>
                  <span aria-hidden="true">💣{bombs}</span>
                  <span aria-hidden="true">🔥{fire}</span>
                  <span aria-hidden="true">👟{speed + 1}</span>
                </p>
              ) : (
                <p className="bm-stats">{t("out")}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="bm-clock" data-late={hud.seconds <= 10} role="timer">
        {hud.seconds > 0 ? clock : "⚠️"}
      </p>
    </div>
  );
}

/** Chuyển hình đại diện SVG thành ảnh tròn để vẽ lên canvas. */
async function drawFace(svg: SVGSVGElement): Promise<HTMLCanvasElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(FACE_SIZE));
  copy.setAttribute("height", String(FACE_SIZE));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const face = document.createElement("canvas");
  face.width = face.height = FACE_SIZE;
  const ctx = face.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(FACE_SIZE / 2, FACE_SIZE / 2, FACE_SIZE / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = svg.style.backgroundColor;
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  ctx.drawImage(image, 0, 0, FACE_SIZE, FACE_SIZE);
  return face;
}
