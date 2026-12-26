"use client";

import { Check, Link2, Shuffle, Trash2, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { playSound, setMuted, useMuted } from "@/components/games/sound";
import { WinConfetti } from "@/components/games/win-confetti";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import {
  ENTRY_MAX,
  TITLE_MAX,
  colorOf,
  decodeWheel,
  encodeWheel,
  entriesOf,
  fairIndex,
  shuffled,
  without,
  type Wheel,
} from "./wheel";
import { startSpin } from "./spin";
import { slicePath } from "./wheel-art";
import "./wheel.css";

const STORE_KEY = "lucky_wheel";
const HASH = "#w=";
const PRESETS = ["food", "pay", "dare", "yesNo", "numbers"] as const;
const RADIUS = 200;
const BULBS = 24;
/** Vuốt nhanh hơn ngần này (độ mỗi ms) thì tính là quay. */
const FLICK_SPEED = 0.18;

type Saved = Wheel & { removes: boolean };
type Win = { index: number; label: string };

/** Link chia sẻ được ưu tiên hơn danh sách đã lưu trên máy. */
function load(fallback: Wheel): Saved {
  const shared = location.hash.startsWith(HASH) && decodeWheel(location.hash.slice(HASH.length));
  if (shared && shared.text) return { ...shared, removes: false };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as Partial<Saved> | null;
    if (typeof saved?.text === "string") {
      return { title: String(saved.title ?? ""), text: saved.text, removes: !!saved.removes };
    }
  } catch {
    // Kho lưu bị chặn hoặc hỏng thì dùng danh sách mẫu.
  }
  return { ...fallback, removes: false };
}

const angleAt = (element: Element, x: number, y: number) => {
  const box = element.getBoundingClientRect();
  return (Math.atan2(y - box.top - box.height / 2, x - box.left - box.width / 2) * 180) / Math.PI;
};

/** Chỉ chạy trong trình duyệt (xem `wheel-loader.tsx`) vì đọc ngay danh sách đã lưu. */
export function WheelGame() {
  const t = useTranslations("wheel");
  const isMuted = useMuted();
  const [saved, setSaved] = useState(() =>
    load({ title: t("presets.food.name"), text: t("presets.food.text") }),
  );
  const [isSpinning, setIsSpinning] = useState(false);
  const [win, setWin] = useState<Win | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [isCopied, setIsCopied] = useState(false);
  const wheel = useRef<SVGGElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const rotation = useRef(-8);
  const stop = useRef<() => void>(undefined);
  const drag = useRef<{
    id: number;
    angle: number;
    at: number;
    speed: number;
    moved: number;
  } | null>(null);

  const { title, text, removes } = saved;
  const entries = entriesOf(text);
  /** Các mục sẽ quay lần tới: mục vừa trúng có thể bị bỏ ra trước. */
  const pool = win && removes ? without(entries, win.index) : entries;
  const canSpin = !isSpinning && pool.length >= 2;

  const turnTo = useCallback((angle: number) => {
    rotation.current = angle;
    wheel.current?.setAttribute("transform", `rotate(${angle.toFixed(3)})`);
  }, []);

  useEffect(() => {
    if (location.hash.startsWith(HASH)) window.history.replaceState(null, "", location.pathname);
    return () => stop.current?.();
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(saved));
    } catch {
      // Chế độ ẩn danh của vài trình duyệt không cho lưu; vẫn quay được bình thường.
    }
  }, [saved]);

  function edit(change: Partial<Saved>): void {
    setSaved((old) => ({ ...old, ...change }));
    if ("text" in change) setWin(null);
  }

  function spin(direction: 1 | -1 = 1): void {
    if (!canSpin) return;
    const count = pool.length;
    if (count !== entries.length) edit({ text: pool.join("\n") });
    setWin(null);
    setIsSpinning(true);
    const index = fairIndex(count);
    const label = pool[index]!;
    stop.current = startSpin({
      from: rotation.current,
      index,
      count,
      direction,
      onFrame: (angle, bend) => {
        turnTo(angle);
        pointer.current?.setAttribute("transform", `translate(236 0) rotate(${bend.toFixed(2)})`);
      },
      onStop: () => {
        setIsSpinning(false);
        setWin({ index, label });
        setHistory((old) => [label, ...old].slice(0, 50));
        playSound("win");
        playSound("bell", 0.6);
        navigator.vibrate?.([40, 60, 90]);
      },
    });
  }

  function dragStart(event: PointerEvent<SVGSVGElement>): void {
    if (isSpinning || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const angle = angleAt(event.currentTarget, event.clientX, event.clientY);
    drag.current = { id: event.pointerId, angle, at: event.timeStamp, speed: 0, moved: 0 };
  }
  function dragMove(event: PointerEvent<SVGSVGElement>): void {
    const held = drag.current;
    if (held?.id !== event.pointerId) return;
    const angle = angleAt(event.currentTarget, event.clientX, event.clientY);
    const change = ((((angle - held.angle + 180) % 360) + 360) % 360) - 180;
    const time = Math.max(1, event.timeStamp - held.at);
    drag.current = {
      ...held,
      angle,
      at: event.timeStamp,
      speed: held.speed * 0.5 + (change / time) * 0.5,
      moved: held.moved + Math.abs(change),
    };
    turnTo(rotation.current + change);
  }
  function dragEnd(event: PointerEvent<SVGSVGElement>): void {
    const held = drag.current;
    drag.current = null;
    if (held?.id !== event.pointerId || event.type === "pointercancel") return;
    const isFlick = event.timeStamp - held.at < 90 && Math.abs(held.speed) > FLICK_SPEED;
    if (isFlick) spin(held.speed > 0 ? 1 : -1);
    else if (held.moved < 3) spin();
  }

  async function copyLink(): Promise<void> {
    const link = `${location.origin}${location.pathname}${HASH}${encodeWheel(saved)}`;
    await navigator.clipboard.writeText(link);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 1_800);
  }

  const MuteIcon = isMuted ? VolumeX : Volume2;
  return (
    <div className="lw-page">
      <section className="lw-stage" data-spinning={isSpinning} aria-label={t("title")}>
        <button
          type="button"
          className="lw-mute"
          aria-label={t(isMuted ? "unmute" : "mute")}
          title={t(isMuted ? "unmute" : "mute")}
          onClick={() => setMuted(!isMuted)}
        >
          <MuteIcon aria-hidden="true" />
        </button>
        <h2 className="lw-title">{title || t("title")}</h2>
        <div className="lw-frame">
          <svg
            viewBox="-250 -250 500 500"
            className="lw-wheel"
            role="img"
            aria-label={t("wheelLabel", { count: entries.length })}
            onPointerDown={dragStart}
            onPointerMove={dragMove}
            onPointerUp={dragEnd}
            onPointerCancel={dragEnd}
          >
            <circle cy="12" r="240" className="lw-shadow" />
            <circle r="240" className="lw-rim-edge" />
            <circle r="233" className="lw-rim" />
            <circle r={RADIUS} fill="#3b0d38" />
            <g ref={wheel} transform="rotate(-8)">
              <Slices entries={entries} winner={win?.index ?? null} />
            </g>
            <circle r={RADIUS} className="lw-inner" />
            {Array.from({ length: BULBS }, (_, i) => {
              const turn = (i / BULBS) * Math.PI * 2 + 0.13;
              return (
                <circle
                  key={i}
                  cx={(Math.cos(turn) * 217).toFixed(1)}
                  cy={(Math.sin(turn) * 217).toFixed(1)}
                  r="8"
                  className="lw-bulb"
                  data-odd={i % 2 === 1}
                />
              );
            })}
            <g ref={pointer} transform="translate(236 0)">
              <path d="M12-24Q14 0 12 24L-52 0Z" className="lw-pointer" />
              <circle cx="0" r="7" fill="#3b0d38" />
            </g>
          </svg>
          <button type="button" className="lw-spin" disabled={!canSpin} onClick={() => spin()}>
            {t("spin")}
          </button>
        </div>
        <div className="lw-result" role="status">
          {win ? (
            <div key={history.length} className="lw-win">
              <p>{win.label}</p>
              <div>
                <Button size="lg" disabled={!canSpin} onClick={() => spin()}>
                  {t("again")}
                </Button>
                {!removes && entries.length > 2 && (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => edit({ text: without(entries, win.index).join("\n") })}
                  >
                    {t("remove")}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <p className="lw-hint">
              {t(isSpinning ? "spinning" : pool.length < 2 ? "tooFew" : "hint")}
            </p>
          )}
        </div>
      </section>

      <div className="grid content-start gap-6">
        <section className="panel grid gap-4">
          <div>
            <h2 className="mb-2 text-xl">{t("presetsTitle")}</h2>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((key) => (
                <Button
                  key={key}
                  size="sm"
                  variant="secondary"
                  disabled={isSpinning}
                  onClick={() =>
                    edit({ title: t(`presets.${key}.name`), text: t(`presets.${key}.text`) })
                  }
                >
                  {t(`presets.${key}.name`)}
                </Button>
              ))}
            </div>
          </div>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t("name")}
            <Input
              value={title}
              maxLength={TITLE_MAX}
              className="text-base font-normal"
              placeholder={t("title")}
              onChange={(event) => edit({ title: event.target.value })}
            />
          </label>
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="wheel-entries" className="text-sm font-semibold">
                {t("entries")}
              </label>
              <span className="text-sm text-muted">
                {t("count", { count: entries.length, max: ENTRY_MAX })}
              </span>
            </div>
            <textarea
              id="wheel-entries"
              value={text}
              rows={9}
              readOnly={isSpinning}
              spellCheck={false}
              className="lw-entries"
              placeholder={t("placeholder")}
              onChange={(event) => edit({ text: event.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={isSpinning || entries.length < 2}
              onClick={() => edit({ text: shuffled(entries).join("\n") })}
            >
              <Shuffle className="mr-2 size-4" aria-hidden="true" />
              {t("shuffle")}
            </Button>
            <Button
              variant="outline"
              disabled={entries.length === 0}
              onClick={() => void copyLink()}
            >
              {isCopied ? (
                <Check className="mr-2 size-4" aria-hidden="true" />
              ) : (
                <Link2 className="mr-2 size-4" aria-hidden="true" />
              )}
              {t(isCopied ? "copied" : "copy")}
            </Button>
            <Button
              variant="ghost"
              disabled={isSpinning || text === ""}
              onClick={() => edit({ text: "", title: "" })}
            >
              <Trash2 className="mr-2 size-4" aria-hidden="true" />
              {t("clear")}
            </Button>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={removes}
              disabled={isSpinning}
              className="size-5 accent-brand"
              onChange={(event) => edit({ removes: event.target.checked })}
            />
            {t("removes")}
          </label>
        </section>
        {history.length > 0 && (
          <section className="panel">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-xl">{t("history")}</h2>
              <Button size="sm" variant="ghost" onClick={() => setHistory([])}>
                {t("clearHistory")}
              </Button>
            </div>
            <ol className="lw-history">
              {history.map((label, index) => (
                <li key={history.length - index}>
                  <b>{history.length - index}</b> {label}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
      <WinConfetti isWinner={win !== null} />
    </div>
  );
}

function Slices({ entries, winner }: { entries: string[]; winner: number | null }) {
  const count = entries.length;
  if (count === 0) return <circle r={RADIUS} fill="#8c4a84" />;
  const span = 360 / count;
  return entries.map((label, index) => {
    const { fill, ink } = colorOf(index, count);
    // Chữ vừa bề ngang ô lẫn quãng từ nút giữa ra tới rìa.
    const size = Math.min(
      30,
      (span * Math.PI * 1.7 * 0.62) | 0 || 3,
      210 / Math.max(5, label.length),
    );
    return (
      <g key={index} className={cn("lw-slice", winner !== null && index !== winner && "lw-dim")}>
        {count === 1 ? (
          <circle r={RADIUS} fill={fill} />
        ) : (
          <path d={slicePath(RADIUS, index * span, span)} fill={fill} />
        )}
        <text
          transform={`rotate(${((index + 0.5) * span).toFixed(3)})`}
          x={RADIUS - 14}
          dy="0.34em"
          textAnchor="end"
          fontSize={Math.max(5, size)}
          fill={ink}
        >
          {label}
        </text>
      </g>
    );
  });
}
