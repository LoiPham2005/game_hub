"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { Avatar } from "@/components/avatar";
import type { RacingMove, RacingView } from "@/games/racing/game";
import { LAPS, trackOf, type TrackId } from "@/games/racing/tracks";
import { cn } from "@/lib/cn";
import { drawFace } from "../avatar-face";
import { seatColor, seatName, type BoardProps } from "../types";
import { RacingInput } from "./controls";
import { RacingEngine, type Dials, type Report } from "./engine";
import { ITEM_ICONS, clockText, hudOf, type Hud } from "./hud";
import { TouchPad } from "./touch-pad";
import "./racing.css";

const REPORT_MS = 3_200;

const isCoarse = () => matchMedia("(pointer: coarse)").matches;
function watchPointer(onChange: () => void): () => void {
  const query = matchMedia("(pointer: coarse)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function RacingBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<RacingView, RacingMove>) {
  const t = useTranslations("games.racing");
  const stage = useRef<HTMLDivElement>(null);
  const faces = useRef<HTMLDivElement>(null);
  const dials = useRef<Dials>({
    speed: null,
    clock: null,
    charge: null,
    rush: null,
    wrongWay: null,
    dots: [],
    anchors: [],
  });
  const send = useRef(onMove);
  const [input] = useState(() => new RacingInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(view, you));
  const [reports, setReports] = useState<Report[]>([]);
  const [isBroken, setIsBroken] = useState(false);
  /** `null`: chưa chọn, điện thoại tự mở to khi vào đua. */
  const [wantsFull, setWantsFull] = useState<boolean | null>(null);
  const isPhone = useSyncExternalStore(watchPointer, isCoarse, () => false);

  const isPlaying = snapshot.status === "playing";
  const isFull = !isBroken && isPlaying && (wantsFull ?? (isPhone && you !== null));
  const seats = view.cars.map((_, seat) => seat);
  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const avatarOf = (seat: number) => snapshot.seats[seat]?.avatar ?? "rat";
  const names = seats.map(nameOf).join("\n");
  const avatars = seats.map(avatarOf).join(" ");
  const { track } = view;

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    const colors = names
      .split("\n")
      .map((_, seat) => root.getPropertyValue(`--seat-${seat}`).trim());
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let shown = "";
    let engine: RacingEngine;
    try {
      engine = new RacingEngine({
        stage: stage.current!,
        track,
        live,
        input,
        you,
        names: names.split("\n"),
        colors,
        dials: dials.current,
        onMove: (move) => send.current(move),
        // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
        onFrame: (frame) => {
          const next = hudOf(frame, you);
          const key = JSON.stringify(next);
          if (key === shown) return;
          shown = key;
          setHud(next);
        },
        onReport: (report) => {
          setReports((old) => [...old.slice(-2), report]);
          const timer = setTimeout(() => {
            timers.delete(timer);
            setReports((old) => old.filter(({ id }) => id !== report.id));
          }, REPORT_MS);
          timers.add(timer);
        },
      });
    } catch (error) {
      // Trình duyệt tắt WebGL hoặc máy quá cũ.
      console.error("Racing scene failed to start", error);
      const timer = setTimeout(() => setIsBroken(true));
      return () => clearTimeout(timer);
    }
    faces.current!.querySelectorAll("svg").forEach((svg, seat) => {
      void drawFace(svg).then((face) => engine.setFace(seat, face));
    });
    const unlisten = input.listen(() => engine.isPlaying);
    return () => {
      timers.forEach(clearTimeout);
      unlisten();
      input.release();
      engine.stop();
    };
  }, [live, input, you, names, avatars, track]);

  useEffect(() => {
    if (!isFull) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isFull]);

  const place = you === null ? null : hud.order.indexOf(you) + 1;
  const isDriving = you !== null && isPlaying && !hud.isDone && !hud.isOver;
  let headline: string | number | null = null;
  if (hud.isOver) headline = isPlaying ? t("win", { name: nameOf(hud.order[0]!) }) : null;
  else if (hud.count !== null) headline = hud.count || t("go");
  else if (hud.isLastLap) headline = t("lastLap");

  return (
    <section className={cn("rc-game", isFull && "rc-full")}>
      <div ref={faces} hidden>
        {seats.map((seat) => (
          <Avatar key={seat} id={avatarOf(seat)} />
        ))}
      </div>
      <div ref={stage} className="rc-stage" role="group" aria-label={t("board")}>
        {/* Khung 3D do RacingEngine tự đặt vào đây. */}
        <div
          ref={(element) => {
            dials.current.rush = element;
          }}
          className="rc-rush"
        />
        {seats.map((seat) => (
          <span
            key={seat}
            ref={(element) => {
              dials.current.anchors[seat] = element;
            }}
            className="rc-anchor"
            data-seat-anchor={seat}
          />
        ))}
        {isBroken && <p className="rc-broken">{t("noWebgl")}</p>}

        <div className="rc-left">
          <div className="rc-place">
            {place !== null && (
              <p className="rc-rank" data-place={place}>
                <span className="sr-only">{t("place")}</span>
                {place}
                <small>/{seats.length}</small>
              </p>
            )}
            <div>
              <p className="rc-lap">{t("lap", { lap: hud.lap, total: LAPS })}</p>
              <p
                ref={(element) => {
                  dials.current.clock = element;
                }}
                className="rc-clock"
                role="timer"
              />
            </div>
          </div>
          <Standings hud={hud} avatarOf={avatarOf} nameOf={nameOf} you={you} />
        </div>

        <div className="rc-right">
          <button
            type="button"
            className="rc-size"
            hidden={!isPlaying}
            aria-label={t(isFull ? "shrink" : "expand")}
            title={t(isFull ? "shrink" : "expand")}
            onClick={() => setWantsFull(!isFull)}
          >
            {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
          <MiniMap
            track={track}
            seats={seats}
            you={you}
            register={(seat, element) => {
              dials.current.dots[seat] = element;
            }}
          />
        </div>

        {isDriving && (
          <div className="rc-item" data-item={hud.item ?? ""}>
            <span key={hud.item} aria-hidden="true">
              {hud.item && ITEM_ICONS[hud.item]}
            </span>
            <p>{hud.item ? t(`items.${hud.item}`) : t("noItem")}</p>
          </div>
        )}

        {headline !== null && (
          <p
            key={headline}
            className={cn("rc-headline", hud.count !== null && "rc-count", hud.isOver && "rc-win")}
            data-count={hud.count ?? ""}
          >
            {headline}
          </p>
        )}
        <p
          ref={(element) => {
            dials.current.wrongWay = element;
          }}
          className="rc-wrong"
          hidden
        >
          {t("wrongWay")}
        </p>
        {hud.closing !== null && !hud.isDone && (
          <p className="rc-closing">{t("closing", { seconds: hud.closing })}</p>
        )}
        {hud.isDone && !hud.isOver && <p className="rc-closing">{t("waiting")}</p>}

        <ol className="rc-feed" aria-live="polite">
          {reports.map((report) => (
            <li key={report.id}>
              <Line report={report} nameOf={nameOf} you={you} />
            </li>
          ))}
        </ol>

        <div className="rc-speed">
          <div
            ref={(element) => {
              dials.current.charge = element;
            }}
            className="rc-charge"
          />
          <p>
            <span
              ref={(element) => {
                dials.current.speed = element;
              }}
            >
              0
            </span>
            <small>km/h</small>
          </p>
        </div>
        {isDriving && !isBroken && <TouchPad input={input} item={hud.item} />}
      </div>
      {isDriving && <p className="rc-keys">{t("keys")}</p>}
    </section>
  );
}

function Line({
  report,
  nameOf,
  you,
}: {
  report: Report;
  nameOf: (seat: number) => string;
  you: number | null;
}) {
  const t = useTranslations("games.racing");
  const name = nameOf(report.seat);
  if (report.type === "finish") return t("finished", { name });
  const { kind, by, blocked } = report.hit;
  const icon = { banana: "🍌", rocket: "🚀", storm: "⚡" }[kind];
  if (blocked) return `🛡️ ${t("blocked", { name })}`;
  if (by === null || by === report.seat) return `${icon} ${t("ownHit", { name })}`;
  return `${icon} ${report.seat === you ? t("hitYou", { by: nameOf(by) }) : t("youHit", { name })}`;
}

function Standings({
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
  return (
    <ol className="rc-standings">
      {hud.order.map((seat, index) => (
        <li
          key={seat}
          data-you={seat === you}
          style={{ "--seat": seatColor(seat), "--row": index } as CSSProperties}
        >
          <b>{index + 1}</b>
          <Avatar id={avatarOf(seat)} className="size-6" />
          <span className="truncate">{nameOf(seat)}</span>
          {hud.times[seat] != null && <time>{clockText(hud.times[seat])}</time>}
        </li>
      ))}
    </ol>
  );
}

/** Bản đồ nhỏ nhìn từ trên xuống; chấm xe do engine dời thẳng, không qua React. */
function MiniMap({
  track,
  seats,
  you,
  register,
}: {
  track: TrackId;
  seats: number[];
  you: number | null;
  register: (seat: number, element: SVGElement | null) => void;
}) {
  const { path, box, start } = useMemo(() => {
    const { x, z, count, tx, tz } = trackOf(track);
    const [xs, zs] = [Array.from(x, (value) => -value), Array.from(z, (value) => -value)];
    const pad = 22;
    const [left, top] = [Math.min(...xs) - pad, Math.min(...zs) - pad];
    const size = [Math.max(...xs) + pad - left, Math.max(...zs) + pad - top];
    let line = "";
    for (let i = 0; i < count; i += 4) {
      line += `${i ? "L" : "M"}${xs[i]!.toFixed(1)} ${zs[i]!.toFixed(1)}`;
    }
    const across = [tz[0]! * 13, -tx[0]! * 13];
    return {
      path: `${line}Z`,
      box: [left, top, ...size].map(Math.round).join(" "),
      start: `M${xs[0]! - across[0]!} ${zs[0]! - across[1]!}L${xs[0]! + across[0]!} ${zs[0]! + across[1]!}`,
    };
  }, [track]);
  // Xe mình vẽ sau cùng để không bị ai che.
  const layered = [...seats].sort((a, b) => Number(a === you) - Number(b === you));
  return (
    <svg className="rc-map" viewBox={box} aria-hidden="true">
      <path d={path} className="rc-map-edge" />
      <path d={path} className="rc-map-road" />
      <path d={start} className="rc-map-start" />
      {layered.map((seat) => (
        <g key={seat} ref={(element) => register(seat, element)}>
          <circle r={seat === you ? 12 : 8.5} fill={seatColor(seat)} data-you={seat === you} />
        </g>
      ))}
    </svg>
  );
}
