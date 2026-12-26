export type Ctx = CanvasRenderingContext2D;

export function createLayer(width: number, height: number, scale = 1): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  return [canvas, ctx];
}

export function disc(ctx: Ctx, x: number, y: number, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
  ctx.fill();
}

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function shape(ctx: Ctx, points: readonly number[], color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

export function line(ctx: Ctx, points: readonly number[], width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.stroke();
}

/** Nối các điểm bằng đường cong mượt; điểm đầu và cuối giữ nguyên. */
export function curveThrough(ctx: Ctx, points: readonly number[]): void {
  ctx.lineTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length - 2; i += 2) {
    const [x, y] = [points[i]!, points[i + 1]!];
    ctx.quadraticCurveTo(x, y, (x + points[i + 2]!) / 2, (y + points[i + 3]!) / 2);
  }
  ctx.lineTo(points.at(-2)!, points.at(-1)!);
}

export function fade(
  ctx: Ctx,
  from: [number, number],
  to: [number, number],
  stops: readonly string[],
): CanvasGradient {
  const gradient = ctx.createLinearGradient(...from, ...to);
  stops.forEach((color, index) => gradient.addColorStop(index / (stops.length - 1), color));
  return gradient;
}

const glows = new Map<string, HTMLCanvasElement>();
/** Quầng sáng mềm, vẽ sẵn một lần cho mỗi màu vì tạo gradient từng khung hình rất tốn. */
export function glow(color: string): HTMLCanvasElement {
  let canvas = glows.get(color);
  if (!canvas) {
    let ctx: Ctx;
    [canvas, ctx] = createLayer(64, 64);
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.35, `color-mix(in srgb, ${color} 55%, transparent)`);
    gradient.addColorStop(1, `color-mix(in srgb, ${color} 0%, transparent)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    glows.set(color, canvas);
  }
  return canvas;
}

export function drawGlow(ctx: Ctx, x: number, y: number, radius: number, color: string): void {
  ctx.drawImage(glow(color), x - radius, y - radius, radius * 2, radius * 2);
}

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
export const mix = (from: number, to: number, part: number) => from + (to - from) * part;
