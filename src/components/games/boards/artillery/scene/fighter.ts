import { muzzle, toRadians } from "@/games/artillery/physics";
import { disc, drawGlow, line, oval, shape, type Ctx } from "./paint";

export type FighterLook = {
  x: number;
  y: number;
  tilt: number;
  angle: number;
  color: string;
  face: CanvasImageSource | null;
  /** 1 ngay lúc bắn rồi giảm về 0. */
  recoil: number;
  /** 1 lúc vừa trúng đạn rồi giảm về 0. */
  hurt: number;
  /** Quãng đường đã lăn, để quay bánh xe. */
  rolled: number;
  hasRage: boolean;
  /** Vẽ to hơn một chút khi máy quay ở xa. */
  scale: number;
  isFlying: boolean;
};

const OUTLINE = "#241a2e";

/** Khẩu pháo nhỏ có nhân vật ngồi trên. Gốc toạ độ là chỗ bánh xe chạm đất. */
export function drawFighter(ctx: Ctx, look: FighterLook, seconds: number): void {
  const { x, y, tilt, angle, color, face, recoil, hurt, rolled, hasRage, scale, isFlying } = look;
  const side = Math.cos(toRadians(angle)) >= 0 ? 1 : -1;
  if (!isFlying) oval(ctx, x, y + 1, 27 * scale, 5 * scale, "rgb(10 6 20 / 0.32)");
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (hasRage) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55 + Math.sin(seconds * 7) * 0.15;
    drawGlow(ctx, 0, -24, 54, "#ff9a2e");
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  if (hurt > 0) ctx.translate(Math.sin(hurt * 46) * hurt * 5, 0);
  ctx.rotate(tilt);
  const squash = Math.sin(recoil * Math.PI) * 0.12;
  ctx.scale(1 + squash, 1 - squash);

  // Đầu nhân vật, nhún nhẹ khi đứng yên.
  const bob = Math.sin(seconds * 2.6 + x) * 0.9;
  ctx.save();
  ctx.translate(-side * 7, -43 + bob);
  ctx.rotate(side * recoil * -0.24);
  disc(ctx, 0, 0, 21.5, OUTLINE);
  disc(ctx, 0, 0, 19.8, "#ffffff");
  if (face) {
    if (side < 0) ctx.scale(-1, 1);
    ctx.drawImage(face, -18.4, -18.4, 36.8, 36.8);
  }
  ctx.restore();

  drawBarrel(ctx, angle, recoil, color, tilt);

  // Thân xe.
  ctx.fillStyle = OUTLINE;
  roundBox(ctx, -25, -26, 50, 19, 8);
  ctx.fillStyle = color;
  roundBox(ctx, -23, -24, 46, 15, 6);
  ctx.fillStyle = "rgb(255 255 255 / 0.35)";
  roundBox(ctx, -19, -22, 38, 4, 2);
  ctx.fillStyle = "rgb(0 0 0 / 0.22)";
  roundBox(ctx, -23, -13, 46, 4, 2);
  disc(ctx, 0, -16.5, 5.4, OUTLINE);
  disc(ctx, 0, -16.5, 3.8, "#ffd75a");

  for (const wheel of [-14, 14]) {
    disc(ctx, wheel, -8.5, 9.5, OUTLINE);
    disc(ctx, wheel, -8.5, 6.6, "#b98650");
    ctx.save();
    ctx.translate(wheel, -8.5);
    ctx.rotate(rolled / 9);
    line(ctx, [-6, 0, 6, 0], 2, "#6d4726");
    line(ctx, [0, -6, 0, 6], 2, "#6d4726");
    ctx.restore();
    disc(ctx, wheel, -8.5, 2.2, "#ffd75a");
  }
  if (hurt > 0.45) {
    ctx.globalAlpha = (hurt - 0.45) * 1.5;
    ctx.globalCompositeOperation = "lighter";
    drawGlow(ctx, 0, -24, 46, "#ffffff");
  }
  ctx.restore();
}

function drawBarrel(ctx: Ctx, angle: number, recoil: number, color: string, tilt: number): void {
  const pivot = muzzle({ x: 0, y: 0 }, angle, 0);
  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  // Nòng chỉ đúng góc bắn dù xe đang đứng nghiêng.
  ctx.rotate(-toRadians(angle) - tilt);
  ctx.translate(-recoil * 11, 0);
  shape(ctx, [-8, -8.5, 28, -7, 28, 7, -8, 8.5], OUTLINE);
  shape(ctx, [-6, -6.5, 27, -5, 27, 5, -6, 6.5], "#4a5068");
  shape(ctx, [-5, -5.4, 27, -4, 27, -1, -5, -1.6], "#8f97b5");
  ctx.fillStyle = OUTLINE;
  roundBox(ctx, 24, -9.5, 12, 19, 3);
  ctx.fillStyle = color;
  roundBox(ctx, 25.5, -8, 9, 16, 2);
  disc(ctx, 0, 0, 9.5, OUTLINE);
  disc(ctx, 0, 0, 7.6, "#5b627e");
  disc(ctx, 0, 0, 3, "#ffd75a");
  ctx.restore();
}

function roundBox(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}
