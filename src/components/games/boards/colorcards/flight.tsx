"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { CardBack } from "./card-face";

/** Chỗ có tên trên bàn: `deck`, `pile`, `hand`, `seat-0`… */
export function spotRect(stage: HTMLElement | null, spot: string): DOMRect | null {
  return stage?.querySelector(`[data-spot="${spot}"]`)?.getBoundingClientRect() ?? null;
}

const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Cho một phần tử bay từ `from` về đúng chỗ nó đang đứng. */
export function flyIn(
  element: HTMLElement,
  from: DOMRect,
  { delay = 0, duration = 380, turn = 0, flip = false } = {},
): void {
  if (isCalm()) return;
  const to = element.getBoundingClientRect();
  if (to.width === 0) return;
  // Phần tử cha có thể đang xoay, bù lại để hướng bay vẫn thẳng.
  const rest = getComputedStyle(element).transform;
  const settled = rest === "none" ? "" : rest;
  const dx = from.left + from.width / 2 - to.left - to.width / 2;
  const dy = from.top + from.height / 2 - to.top - to.height / 2;
  const scale = Math.max(0.35, Math.min(1.2, from.width / to.width));
  const back = flip ? " rotateY(180deg)" : "";
  element.animate(
    [
      {
        transform: `translate(${dx}px, ${dy}px) ${settled} rotate(${turn}deg) scale(${scale})${back}`,
      },
      {
        offset: 0.6,
        transform: `translate(${dx * 0.22}px, ${dy * 0.22 - 18}px) ${settled} rotate(${turn * 0.3}deg) scale(1.12)${flip ? " rotateY(50deg)" : ""}`,
      },
      {
        transform: `translate(0, 0) ${settled} rotate(0deg) scale(1)${flip ? " rotateY(0deg)" : ""}`,
      },
    ],
    { duration, delay, easing: "cubic-bezier(.3,.7,.35,1)", fill: "backwards" },
  );
}

export type Flight = { from: string; to: string; delay: number };

/** Lá úp bay giữa hai chỗ: bốc bài, đổi bài, chuyền bài của người khác. */
export function FlyingBack({
  stage,
  from,
  to,
  delay,
}: Flight & { stage: RefObject<HTMLDivElement | null> }) {
  const card = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const [box, start, end] = [
      stage.current?.getBoundingClientRect(),
      spotRect(stage.current, from),
      spotRect(stage.current, to),
    ];
    const element = card.current!;
    if (!box || !start || !end || isCalm()) return;
    const at = (rect: DOMRect, scale: number, turn: number) =>
      `translate(${rect.left + rect.width / 2 - box.left}px, ${rect.top + rect.height / 2 - box.top}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`;
    const flight = element.animate(
      [
        { opacity: 1, transform: at(start, 1, 0) },
        { opacity: 1, offset: 0.85, transform: at(end, 0.6, 200) },
        { opacity: 0, transform: at(end, 0.4, 220) },
      ],
      { duration: 460, delay, easing: "cubic-bezier(.4,.1,.3,1)" },
    );
    return () => flight.cancel();
  }, [stage, from, to, delay]);
  return (
    <span ref={card} className="cc-card cc-flying" aria-hidden="true">
      <CardBack />
    </span>
  );
}
