import { HEIGHT } from "@/games/artillery/maps";
import type { Camera } from "../camera";
import { fade, type Ctx } from "./paint";
import type { Theme } from "./themes";

const surface = (x: number, seconds: number, phase: number) =>
  Math.sin(x / 58 + seconds * 1.5 + phase) * 4 + Math.sin(x / 23 - seconds * 2.1 + phase * 2) * 1.8;

/** Mặt nước hai lớp: lớp sau vẽ trước đất, lớp trước phủ mờ lên mọi thứ đã chìm. */
export function drawWater(
  ctx: Ctx,
  camera: Camera,
  theme: Theme,
  level: number,
  seconds: number,
  isFront: boolean,
): void {
  const [left] = camera.toWorld(-10, 0);
  const [right, bottom] = camera.toWorld(camera.width + 10, camera.height + 10);
  const base = isFront ? level : level - 9;
  if (bottom < base - 10) return;
  const phase = isFront ? 0 : 2.4;
  const step = 14;
  const start = Math.floor(left / step) * step;

  const trace = (shift: number) => {
    ctx.beginPath();
    for (let x = start; x <= right + step; x += step) {
      ctx.lineTo(x, base + shift + surface(x, seconds, phase));
    }
  };
  ctx.globalAlpha = isFront ? 1 : 0.65;
  trace(0);
  ctx.lineTo(right + step, Math.max(bottom, HEIGHT));
  ctx.lineTo(start, Math.max(bottom, HEIGHT));
  ctx.closePath();
  ctx.fillStyle = fade(ctx, [0, base], [0, Math.max(HEIGHT + 60, base + 120)], theme.water);
  ctx.fill();
  ctx.strokeStyle = theme.foam;
  ctx.lineWidth = isFront ? 3.5 : 2;
  ctx.globalAlpha = isFront ? 0.9 : 0.4;
  trace(0);
  ctx.stroke();
  if (isFront) {
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([42, 60]);
    for (const depth of [15, 32]) {
      ctx.lineDashOffset = seconds * (depth % 2 ? 16 : -12);
      trace(depth);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}
