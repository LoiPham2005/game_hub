import type { Crate, ShellKind } from "@/games/artillery/battle";
import { disc, drawGlow, line, oval, shape, type Ctx } from "./paint";

const INK = "#241a2e";

/** Viên đạn đang bay, đầu hướng theo `heading` (radian). */
export function drawShell(
  ctx: Ctx,
  kind: ShellKind,
  x: number,
  y: number,
  heading: number,
  seconds: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  switch (kind) {
    case "shell":
    case "triple": {
      const size = kind === "shell" ? 1 : 0.72;
      ctx.rotate(heading);
      ctx.scale(size, size);
      drawGlow(ctx, -10, 0, 17, "#ff9a2e");
      disc(ctx, 0, 0, 9.5, INK);
      disc(ctx, 0, 0, 7.6, kind === "shell" ? "#4a5068" : "#e8323f");
      disc(ctx, 1.5, -3, 2.5, "rgb(255 255 255 / 0.75)");
      break;
    }
    case "bouncer":
      ctx.rotate(seconds * 9);
      disc(ctx, 0, 0, 11.5, INK);
      disc(ctx, 0, 0, 9.8, "#ff5fa2");
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-9, 0, 9, -1, 1);
      ctx.moveTo(4, -8);
      ctx.arc(9, 0, 9, Math.PI + 1, Math.PI - 1, true);
      ctx.stroke();
      break;
    case "drill": {
      ctx.rotate(heading);
      shape(ctx, [-13, -9, 3, -9, 18, 0, 3, 9, -13, 9], INK);
      shape(ctx, [-11, -7, 0, -7, 0, 7, -11, 7], "#ff9a2e");
      shape(ctx, [1, -7, 15, 0, 1, 7], "#d5dbea");
      const spin = (seconds * 5) % 1;
      for (let ridge = 0; ridge < 3; ridge++) {
        const at = ((ridge + spin) / 3) * 12;
        line(ctx, [2 + at, -6.4 * (1 - at / 14), 2 + at - 2, 6.4 * (1 - at / 14)], 1.6, "#77809c");
      }
      break;
    }
    case "kite": {
      ctx.rotate(heading);
      shape(ctx, [17, 0, 0, -13, -13, 0, 0, 13], INK);
      shape(ctx, [14, 0, 0, -10.5, 0, 10.5], "#ffd23c");
      shape(ctx, [-10.5, 0, 0, -10.5, 0, 10.5], "#e8323f");
      const wave = (at: number) => Math.sin(seconds * 14 + at) * 4;
      line(ctx, [-12, 0, -21, wave(1), -30, wave(2.4), -39, wave(3.8)], 2.5, "#ffffff");
      break;
    }
    case "storm":
      drawGlow(ctx, 0, 0, 34, "#ffb52e");
      ctx.rotate(seconds * 7);
      star(ctx, 14, INK);
      star(ctx, 11.5, "#ffe27a");
      break;
    case "meteor":
      ctx.rotate(heading);
      ctx.globalCompositeOperation = "lighter";
      for (let tail = 0; tail < 6; tail++) {
        ctx.globalAlpha = 0.65 - tail * 0.1;
        drawGlow(ctx, -tail * 15, Math.sin(seconds * 30 + tail) * 3, 25 - tail * 2.6, "#ff7a1f");
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      disc(ctx, 0, 0, 10.5, "#5a2a1c");
      disc(ctx, 2, -1, 7.5, "#ff9a3c");
      disc(ctx, 4, -1, 4, "#fff0b0");
      break;
  }
  ctx.restore();
}

export function star(ctx: Ctx, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let point = 0; point < 10; point++) {
    const angle = (point / 10) * Math.PI * 2 - Math.PI / 2;
    const reach = point % 2 === 0 ? radius : radius * 0.48;
    ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  ctx.closePath();
  ctx.fill();
}

/** Thùng tiếp tế; `air` từ 1 về 0 là lúc còn đang thả dù. */
export function drawCrate(
  ctx: Ctx,
  { kind }: Crate,
  x: number,
  y: number,
  air: number,
  seconds: number,
  isClaimed: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (air > 0) ctx.rotate(Math.sin(seconds * 2.4) * 0.12);
  else oval(ctx, 0, 1, 19, 4, "rgb(10 6 20 / 0.3)");
  if (air > 0) {
    for (const cord of [-26, -10, 10, 26]) line(ctx, [cord * 0.5, -28, cord, -66], 1.4, "#fff6e0");
    ctx.fillStyle = kind === "heal" ? "#ff5a6e" : "#3f8cff";
    ctx.beginPath();
    ctx.arc(0, -64, 31, Math.PI, 0);
    ctx.quadraticCurveTo(23, -72, 15.5, -64);
    ctx.quadraticCurveTo(8, -72, 0, -64);
    ctx.quadraticCurveTo(-8, -72, -15.5, -64);
    ctx.quadraticCurveTo(-23, -72, -31, -64);
    ctx.fill();
    ctx.fillStyle = "rgb(255 255 255 / 0.6)";
    ctx.beginPath();
    ctx.ellipse(0, -68, 9, 27, 0, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.globalAlpha = isClaimed ? 0.95 : 0.4 + Math.sin(seconds * 3 + x) * 0.15;
    drawGlow(ctx, 0, -15, isClaimed ? 46 : 36, isClaimed ? "#7dff9a" : "#ffe27a");
    ctx.globalAlpha = 1;
  }
  shape(ctx, [-17, 0, 17, 0, 17, -30, -17, -30], INK);
  shape(ctx, [-15, -2, 15, -2, 15, -28, -15, -28], kind === "heal" ? "#fff3dc" : "#c88443");
  if (kind === "heal") {
    shape(ctx, [-4, -6, 4, -6, 4, -24, -4, -24], "#e8323f");
    shape(ctx, [-9, -11, 9, -11, 9, -19, -9, -19], "#e8323f");
  } else {
    line(ctx, [-13, -5, 13, -25], 3, "#8a5426");
    line(ctx, [-13, -25, 13, -5], 3, "#8a5426");
    ctx.translate(0, -15);
    star(ctx, 9.5, INK);
    star(ctx, 7.5, "#ffd23c");
  }
  ctx.restore();
}
