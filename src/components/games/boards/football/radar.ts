import type { FootballView } from "@/games/football/game";
import { teamOf } from "@/games/football/match";
import { GOAL, HALF_LENGTH, HALF_WIDTH } from "@/games/football/pitch";

type Spot = { x: number; z: number };
type Radar = {
  view: FootballView;
  ball: Spot;
  spots: Spot[];
  attack: 1 | -1;
  isTall: boolean;
  mine: number | null;
};

/** Bản đồ nhỏ: cả sân nhìn từ trên xuống, xoay cùng chiều với máy quay. */
export function drawRadar(
  canvas: HTMLCanvasElement,
  { ball, spots, attack, isTall, mine }: Radar,
): void {
  const ratio = Math.min(2, devicePixelRatio);
  const [width, height] = [canvas.clientWidth * ratio, canvas.clientHeight * ratio];
  if (width === 0) return;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const long = isTall ? height : width;
  const scale = (long - 8 * ratio) / (HALF_LENGTH * 2);
  ctx.translate(width / 2, height / 2);
  if (isTall) ctx.rotate(-Math.PI / 2);
  ctx.scale(scale * attack, scale * attack);
  ctx.lineWidth = 0.3;
  ctx.strokeStyle = "rgb(255 255 255 / 0.55)";
  ctx.strokeRect(-HALF_LENGTH, -HALF_WIDTH, HALF_LENGTH * 2, HALF_WIDTH * 2);
  ctx.beginPath();
  ctx.moveTo(0, -HALF_WIDTH);
  ctx.lineTo(0, HALF_WIDTH);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  for (const side of [-1, 1])
    ctx.fillRect(side * HALF_LENGTH - 0.4, -GOAL.half, 0.8, GOAL.half * 2);
  const dot = (spot: Spot, color: string, radius: number) => {
    ctx.beginPath();
    ctx.arc(spot.x, spot.z, radius, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
  };
  spots.forEach((spot, index) => {
    if (index === mine) dot(spot, "#fff04a", 2.1);
    dot(spot, teamOf(index) === 0 ? "#ff4a3d" : "#4a9bff", 1.4);
  });
  dot(ball, "#10131c", 1.25);
  dot(ball, "#ffffff", 0.95);
}
