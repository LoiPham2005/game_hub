"use client";

import { useEffect, useRef } from "react";
import type { PrankEvent, Throwable } from "@/games/protocol";
import { FACE_EMOJI, THROWABLE_EMOJI } from "./prank-bar";
import { playSound } from "./sound";

type Point = { x: number; y: number };

const FLIGHT_MS = 700;

/** Vết dính, khung 200 × 200; phần chảy xuống vẽ sẵn trong hình. */
const SPLATS: Partial<Record<Throwable, string>> = {
  tomato: `<g fill="#d8261c"><circle cx="100" cy="88" r="50"/><circle cx="152" cy="74" r="17"/><circle cx="155" cy="109" r="12"/><circle cx="123" cy="128" r="19"/><circle cx="86" cy="144" r="11"/><circle cx="57" cy="117" r="16"/><circle cx="52" cy="86" r="20"/><circle cx="55" cy="50" r="12"/><circle cx="93" cy="40" r="17"/><circle cx="133" cy="43" r="11"/><circle cx="22" cy="52" r="7"/><circle cx="178" cy="42" r="8"/><circle cx="170" cy="132" r="6"/><rect x="62" y="110" width="15" height="58" rx="7.5"/><rect x="96" y="116" width="18" height="78" rx="9"/><rect x="130" y="104" width="13" height="52" rx="6.5"/></g><path d="M66 74c6-14 20-22 34-20" fill="none" stroke="#ff8a70" stroke-width="9" stroke-linecap="round"/><g fill="#ffd98a"><ellipse cx="88" cy="96" rx="4.500" ry="8" transform="rotate(20 88 96)"/><ellipse cx="116" cy="80" rx="4.500" ry="8" transform="rotate(-30 116 80)"/><ellipse cx="122" cy="106" rx="4.500" ry="8" transform="rotate(50 122 106)"/></g>`,
  egg: `<path fill="#fffdf4" stroke="#e6dfc4" stroke-width="3" d="M98 34c26-14 42 6 46 22 26 2 32 28 14 42 8 22-6 36-24 32-2 26-6 46-14 46s-10-20-12-40c-6 6-14 6-20 2-2 18-6 30-12 30s-10-16-8-36c-24 2-34-18-20-34-14-20 2-38 20-36 2-12 14-24 30-28z"/><circle cx="102" cy="90" r="29" fill="#ffb81f"/><path d="M84 80c4-8 12-12 20-11" fill="none" stroke="#fff3c4" stroke-width="7" stroke-linecap="round"/>`,
  banana: `<path fill="#f7ce33" stroke="#a9780f" stroke-width="4" stroke-linejoin="round" d="M92 54c4-10 14-10 18 0 4 16 12 24 34 32 22 8 34 26 30 46-14-16-34-20-52-22 4 22 0 44-20 62-16-16-22-38-18-62-18 0-40 8-56 24-6-22 8-42 30-48 20-6 30-16 34-32z"/><path fill="#6b4a12" d="M92 54c4-10 14-10 18 0l-3 8H95z"/><path d="M100 70v80M116 88c14 8 30 14 44 28M84 88c-14 6-32 12-44 26" fill="none" stroke="#fff0a8" stroke-width="5" stroke-linecap="round"/>`,
  poop: `<path fill="#7a4a26" d="M100 30c22 8 22 26 14 34 22 2 32 20 22 34 24 4 28 34 6 40-4 18-8 36-14 36s-8-14-10-28H92c-2 16-6 24-10 24s-8-12-10-26c-34 2-38-36-10-42-10-18 4-34 20-34 14-4 26-18 18-38z"/><g fill="#fff"><circle cx="84" cy="102" r="10"/><circle cx="116" cy="102" r="10"/></g><g fill="#1b1626"><circle cx="86" cy="104" r="5"/><circle cx="114" cy="104" r="5"/></g><path d="M84 122q16 14 32 0z" fill="#fff"/>`,
};

const visible = (rect: DOMRect) =>
  rect.width > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0;

/** Ảnh đại diện của ghế đang thấy trên màn hình; cuộn khuất hết thì lấy cái gần mép nhất. */
function anchorOf(seat: number): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-seat-anchor="${seat}"]`)];
  return all.find((element) => visible(element.getBoundingClientRect())) ?? all[0] ?? null;
}

function centerOf(element: Element | null, fallback: Point): Point {
  if (!element) return fallback;
  const { left, top, width, height } = element.getBoundingClientRect();
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 24), max - 24);
  return { x: clamp(left + width / 2, innerWidth), y: clamp(top + height / 2, innerHeight) };
}

/** Đặt một phần tử có tâm ở `point`, chạy hoạt cảnh rồi tự gỡ. */
function show(
  layer: HTMLElement,
  point: Point,
  size: number,
  content: string,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
): void {
  const element = document.createElement("div");
  Object.assign(element.style, {
    position: "absolute",
    left: `${point.x - size / 2}px`,
    top: `${point.y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    fontSize: `${size * 0.8}px`,
    lineHeight: `${size}px`,
    textAlign: "center",
  });
  // `content` chỉ là emoji hoặc hình có sẵn trong file này, không có chữ người dùng gõ.
  element.innerHTML = content;
  layer.append(element);
  const animation = element.animate(frames, { fill: "both", ...options });
  animation.onfinish = animation.oncancel = () => element.remove();
}

const svg = (body: string) => `<svg viewBox="0 0 200 200" width="100%" height="100%">${body}</svg>`;

/** Mấy mảnh nhỏ văng ra từ một điểm. */
function burst(layer: HTMLElement, from: Point, pieces: string[], rise = 0): void {
  pieces.forEach((piece, index) => {
    const angle = (index / pieces.length) * Math.PI * 2 + Math.random();
    const reach = 45 + Math.random() * 35;
    const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach - rise];
    show(
      layer,
      from,
      26,
      piece,
      [
        { transform: "scale(.3)", opacity: 1 },
        { transform: `translate(${x}px, ${y}px) rotate(${x * 3}deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${x * 1.2}px, ${y + 30}px)`, opacity: 0 },
      ],
      { duration: 900 + Math.random() * 400, easing: "ease-out" },
    );
  });
}

const REACTIONS: Record<Throwable, Keyframe[]> = {
  tomato: ["rotate(-14deg)", "rotate(12deg)", "rotate(-7deg)", "none"].map((transform) => ({
    transform,
  })),
  egg: ["translateY(8px)", "translateY(-5px)", "translateY(3px)", "none"].map((transform) => ({
    transform,
  })),
  // Trượt vỏ chuối: xoay một vòng rồi ngã.
  banana: [
    { transform: "none" },
    { transform: "translate(10px, -22px) rotate(200deg)" },
    { transform: "translate(4px, 8px) rotate(360deg) scaleY(.75)" },
    { transform: "rotate(360deg)" },
  ],
  poop: ["scale(1.15,.8)", "scale(.9,1.1)", "none"].map((transform) => ({ transform })),
  shoe: ["translateX(-14px) rotate(-20deg)", "translateX(10px) rotate(12deg)", "none"].map(
    (transform) => ({ transform }),
  ),
  rose: ["scale(1.25)", "scale(.95)", "scale(1.15)", "none"].map((transform) => ({ transform })),
};

function land(layer: HTMLElement, item: Throwable, seat: number, isYou: boolean): void {
  const target = anchorOf(seat);
  const point = centerOf(target, { x: innerWidth / 2, y: 80 });
  target?.animate(REACTIONS[item], { duration: item === "banana" ? 700 : 420 });
  playSound(item === "rose" ? "kiss" : item === "shoe" ? "thud" : "splat");

  if (item === "rose") return burst(layer, point, ["❤️", "🌹", "💗", "❤️", "💕", "💗"], 30);
  if (item === "shoe") return burst(layer, point, ["⭐", "💫", "⭐", "💥", "💫"]);

  const splat = svg(SPLATS[item]!);
  const stick: Keyframe[] = [
    { transform: "scale(.2)", opacity: 1 },
    { transform: "scale(1.2)", opacity: 1, offset: 0.06 },
    { transform: "none", opacity: 1, offset: 0.1 },
    { transform: "translateY(6px)", opacity: 1, offset: 0.7 },
    { transform: "translateY(26px) scaleY(1.15)", opacity: 0 },
  ];
  show(layer, point, 112, splat, stick, { duration: 2_300 });
  if (!isYou) return;
  // Bị ném thì dính cả lên màn hình của mình, lệch khỏi giữa để vẫn thấy bàn.
  const side = Math.random() < 0.5 ? 0.24 : 0.76;
  const spot = { x: innerWidth * side, y: innerHeight * (0.3 + Math.random() * 0.35) };
  const size = Math.min(innerWidth, innerHeight) * 0.42;
  show(layer, spot, size, splat, stick, { duration: 1_900 });
}

function playPrank(layer: HTMLElement, prank: PrankEvent, you: number | null): void {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const from = centerOf(anchorOf(prank.from), { x: innerWidth / 2, y: innerHeight - 60 });

  if (prank.type === "face") {
    playSound(prank.face === "tongue" ? "raspberry" : prank.face === "kiss" ? "kiss" : "pop");
    const face = FACE_EMOJI[prank.face];
    const wiggle: Keyframe[] = [
      { transform: "scale(0)", opacity: 1 },
      { transform: "scale(1.25) rotate(-14deg)", opacity: 1, offset: 0.14 },
      { transform: "scale(1) rotate(12deg)", offset: 0.3 },
      { transform: "scale(1.1) rotate(-12deg)", offset: 0.46 },
      { transform: "scale(1) rotate(10deg)", offset: 0.62 },
      { transform: "scale(1) translateY(-8px)", opacity: 1, offset: 0.8 },
      { transform: "scale(.7) translateY(-70px)", opacity: 0 },
    ];
    const frames = still ? [{ opacity: 1 }, { opacity: 1 }] : wiggle;
    return show(layer, from, 96, face, frames, { duration: 1_900, easing: "ease-in-out" });
  }

  const emoji = THROWABLE_EMOJI[prank.item];
  const to = centerOf(anchorOf(prank.to), { x: innerWidth / 2, y: 80 });
  if (still) {
    return show(layer, to, 60, emoji, [{ opacity: 1 }, { opacity: 1 }], { duration: 1_200 });
  }
  const arc = 70 + Math.abs(to.x - from.x) * 0.22;
  const frames = Array.from({ length: 13 }, (_, step): Keyframe => {
    const t = step / 12;
    const x = (to.x - from.x) * t;
    const y = (to.y - from.y) * t - arc * 4 * t * (1 - t);
    const scale = 0.7 + Math.sin(t * Math.PI) * 0.8;
    return { transform: `translate(${x}px, ${y}px) rotate(${t * 720}deg) scale(${scale})` };
  });
  playSound("whoosh");
  show(layer, from, 52, emoji, frames, { duration: FLIGHT_MS });
  setTimeout(() => {
    if (layer.isConnected) land(layer, prank.item, prank.to, prank.to === you);
  }, FLIGHT_MS);
}

/** Lớp phủ cả màn hình để đồ bay từ người này sang người kia; không nhận chuột. */
export function PrankLayer({ pranks, you }: { pranks: PrankEvent[]; you: number | null }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const lastId = useRef(0);
  useEffect(() => {
    for (const prank of pranks) {
      if (prank.id <= lastId.current) continue;
      lastId.current = prank.id;
      playPrank(layerRef.current!, prank, you);
    }
  }, [pranks, you]);
  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
    />
  );
}
