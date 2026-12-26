"use client";

import { useEffect, useRef } from "react";
import { useCue } from "./boards/use-cue";

const COLORS = ["#f2b21a", "#e2382d", "#2458c5", "#1c8a4b", "#e0609a", "#fffdf4"];
const LIFE_MS = 3_600;

/** Pháo giấy bắn từ hai góc dưới lên khi người xem vừa thắng. Vào lại phòng đã xong thì không bắn. */
export function WinConfetti({ isWinner }: { isWinner: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useCue(String(isWinner), () => {
    cancelAnimationFrame(frame.current);
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const width = (canvas.width = canvas.clientWidth);
    const height = (canvas.height = canvas.clientHeight);
    if (!isWinner || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const papers = Array.from({ length: 150 }, (_, index) => {
      const side = index % 2;
      return {
        x: side * width,
        y: height,
        vx: (side ? -1 : 1) * Math.random() * width * 0.75,
        vy: -(0.7 + Math.random() * 0.8) * height,
        size: 6 + Math.random() * 7,
        turn: Math.random() * 6,
        spin: (Math.random() - 0.5) * 14,
        delay: Math.floor(index / 50) * 0.35,
        color: COLORS[index % COLORS.length]!,
      };
    });
    const started = performance.now();
    const paint = (now: number) => {
      context.clearRect(0, 0, width, height);
      if (now - started > LIFE_MS) return;
      for (const paper of papers) {
        const time = (now - started) / 1000 - paper.delay;
        if (time <= 0) continue;
        // Lực cản làm giấy bay chậm dần rồi rơi đều.
        const drag = (1 - Math.exp(-1.6 * time)) / 1.6;
        const angle = paper.turn + paper.spin * time;
        context.save();
        context.translate(
          paper.x + paper.vx * drag * 1.4,
          paper.y + paper.vy * drag * 1.7 + height * 0.16 * time * time,
        );
        context.rotate(angle);
        context.scale(1, Math.cos(angle * 1.7));
        context.fillStyle = paper.color;
        context.fillRect(-paper.size / 2, -paper.size / 3, paper.size, paper.size / 1.5);
        context.restore();
      }
      frame.current = requestAnimationFrame(paint);
    };
    frame.current = requestAnimationFrame(paint);
  });

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-40 size-full"
      aria-hidden="true"
    />
  );
}
