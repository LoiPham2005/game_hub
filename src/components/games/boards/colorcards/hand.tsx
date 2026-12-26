"use client";

import { useLayoutEffect, useRef } from "react";
import { DRAW_GAP_MS } from "@/games/colorcards/timeline";
import { CardFace } from "./card-face";
import { flyIn } from "./flight";

export type HandLayout = {
  width: number;
  height: number;
  spots: { x: number; y: number; turn: number }[];
};

/** Xếp bài trên tay: hết chỗ thì chồng mép, chật quá nữa thì xuống hàng. */
export function layoutHand(count: number, room: number, cardWidth: number): HandLayout {
  const cardHeight = cardWidth * 1.5;
  // Phần lá còn hở phải đủ rộng để ngón tay bấm trúng.
  const minStrip = Math.max(30, cardWidth * 0.44);
  const perRow = Math.max(1, Math.floor((room - cardWidth) / minStrip) + 1);
  const rows = Math.min(3, Math.max(1, Math.ceil(count / perRow)));
  const rowGap = cardHeight * 0.52;
  const lift = cardWidth * 0.1;
  const spots: HandLayout["spots"] = [];
  let left = count;
  for (let row = 0; row < rows; row++) {
    const size = Math.ceil(left / (rows - row));
    left -= size;
    const strip = size > 1 ? Math.min(cardWidth * 0.86, (room - cardWidth) / (size - 1)) : 0;
    const start = (room - cardWidth - strip * (size - 1)) / 2;
    for (let i = 0; i < size; i++) {
      const middle = size > 1 ? (i / (size - 1)) * 2 - 1 : 0;
      const bend = rows === 1 ? Math.min(1, size / 7) : 0;
      spots.push({
        x: start + strip * i,
        y: row * rowGap + middle * middle * lift * bend,
        turn: middle * 5 * bend,
      });
    }
  }
  return { width: room, height: cardHeight + rowGap * (rows - 1) + lift, spots };
}

export function HandCard({
  card,
  label,
  spot,
  isPlayable,
  isDimmed,
  isFresh,
  shake,
  origin,
  orderOf,
  onPick,
}: {
  card: number;
  label: string;
  spot: HandLayout["spots"][number];
  isPlayable: boolean;
  isDimmed: boolean;
  /** Vừa bốc và còn đánh được. */
  isFresh: boolean;
  /** Đổi giá trị là rung một lần. */
  shake: number;
  /** Lá mới vào tay thì bay từ đâu tới; `null` là hiện luôn. */
  origin: () => DOMRect | null;
  /** Lá mới thứ mấy trong đợt này, để bay nối đuôi nhau. */
  orderOf: (card: number) => number;
  onPick: (card: number, rect: DOMRect) => void;
}) {
  const body = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const from = origin();
    if (from) flyIn(body.current!, from, { delay: orderOf(card) * DRAW_GAP_MS, turn: -20 });
    // Chỉ bay một lần lúc lá bài vừa vào tay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (shake === 0) return;
    body.current!.animate(
      [0, -7, 7, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 300 },
    );
  }, [shake]);

  return (
    <button
      type="button"
      className="cc-hand-card"
      aria-label={label}
      data-playable={isPlayable}
      data-dimmed={isDimmed}
      data-fresh={isFresh}
      style={{
        transform: `translate(${spot.x}px, ${spot.y}px) rotate(${spot.turn}deg)`,
      }}
      onClick={() => onPick(card, body.current!.getBoundingClientRect())}
    >
      <span ref={body} className="cc-card">
        <CardFace card={card} />
      </span>
    </button>
  );
}
