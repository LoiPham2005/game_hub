import {
  shape,
  spawn,
  width,
  ghost,
  WIDTH,
  HEIGHT,
  type Frame,
  type Piece,
  type Well,
} from "@/games/blocks/logic";
import type { Size } from "../contest";
import { ink } from "../paint";
const colors = [
  "#888ca9",
  "#45ffe6",
  "#ff9a51",
  "#6dcaff",
  "#ffe35a",
  "#db8bff",
  "#fd648f",
  "#77ef64",
  "#ff6858",
  "#9093ff",
];
function gem(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  kind: string,
  shadow = false,
) {
  const color = colors[Number(kind) || 0]!,
    { rect, path, oval } = ink(c);
  c.save();
  c.translate(x, y);
  c.scale(size / 32, size / 32);
  if (shadow) {
    c.globalAlpha = 0.25;
    rect(1, 1, 30, 30, 5, color);
    c.globalAlpha = 0.9;
    c.strokeStyle = color;
    c.lineWidth = 1.6;
    c.strokeRect(3, 3, 26, 26);
    c.restore();
    return;
  }
  rect(1, 1, 30, 30, 6, color);
  path("M2 6L8 11V22L25 22L30 6V26L26 31H6L2 26Z", "#160e5066");
  path("M2 6L6 2H26L30 6L24 10H8Z", "#ffffff93");
  path("M6 25L26 6L24 24Z", "#fff3");
  rect(6, 4, 8, 3, 1.5, "#fff9");
  if (kind === "#") {
    path("M8 11L16 8L24 12L24 21L16 25L8 21Z", "#3f4260");
    oval(16, 16, 3, 3, "#71768a");
  }
  c.restore();
}
function piece(
  c: CanvasRenderingContext2D,
  p: Piece,
  x: number,
  y: number,
  size: number,
  shadow = false,
) {
  for (const [a, b] of shape(p)) gem(c, x + a * size, y + b * size, size, p.kind, shadow);
}
function drawWell(
  c: CanvasRenderingContext2D,
  p: Well,
  unit: number,
  x: number,
  y: number,
  age: number,
  own: boolean,
  reduced: boolean,
) {
  const w = unit * WIDTH,
    h = unit * HEIGHT,
    { rect, fade, text, oval } = ink(c);
  c.save();
  c.translate(x, y);
  const border = p.pending ? "#ff755f" : own ? "#56f6ff" : "#ff9fca";
  rect(-5, -5, w + 10, h + 10, 10, border + "26");
  rect(-2, -2, w + 4, h + 4, 7, border);
  rect(0, 0, w, h, 6, fade(0, h, "#090f28", "#161935", "#28244f"));
  for (let i = 0; i < WIDTH; i++) rect(i * unit, 0, 1, h, 0, "#bfc0ff17");
  for (let i = 0; i < HEIGHT; i++) rect(0, i * unit, w, 1, 0, "#bfc0ff18");
  rect(0, unit * 3, w, 1, 0, "#ff72727a");
  p.rows.forEach((r, j) =>
    [...r].forEach((k, i) => {
      if (k !== ".") gem(c, i * unit, j * unit, unit, k);
    }),
  );
  if (!p.out) {
    piece(c, p, p.x * unit, ghost(p.rows, p) * unit, unit, true);
    piece(c, p, p.x * unit, p.y * unit, unit);
  }
  if (age < 15 && !reduced) {
    c.globalAlpha = 1 - age / 15;
    for (const row of p.cleared) {
      rect(0, row * unit, w, unit, 4, "#ffefac");
      for (let i = 0; i < 18; i++)
        oval(
          (w * i) / 18,
          row * unit + unit * (0.5 - Math.sin(i * 21) * age * 0.12),
          2.4,
          2.4,
          "#fff3c1",
        );
    }
    c.globalAlpha = 1;
    rect(w * 0.16, h * 0.41, w * 0.68, unit * 1.65, 8, "#180e39ed");
    text(
      "+" + p.cleared.length + "  ×" + p.combo,
      w * 0.5,
      h * 0.41 + unit * 0.82,
      unit * 0.85,
      "#ffde7d",
    );
  }
  if (p.pending) {
    for (let i = 0; i < p.pending; i++)
      rect(2, h - unit * (i + 1), unit * 0.27, unit - 2, 2, "#ff755f");
    rect(w * 0.17, unit * 0.36, w * 0.66, unit * 1.25, 6, "#87284e");
    text("▲ " + p.pending + " · " + p.grace + " ↓", w / 2, unit, Math.max(9, unit * 0.69));
  }
  c.restore();
}
export function paint(c: CanvasRenderingContext2D, s: Size, f: Frame, i: number) {
  const { w, h, reduced } = s,
    t = reduced ? 0 : s.now,
    own = f.players[i]!,
    other = f.players[1 - i]!;
  const { rect, fade, text, oval } = ink(c);
  rect(0, 0, w, h, 0, fade(0, h, "#151737", "#393176", "#603887"));
  for (let j = 0; j < 105; j++)
    oval(w * ((j * 0.6743) % 1), h * ((j * 0.8556) % 1), (j % 4) * 0.4, 0.9, "#ffffff91");
  c.save();
  c.translate(w * 0.84, h * 0.18);
  c.rotate(-0.4);
  oval(0, 0, h * 0.16, h * 0.16, "#ab74e7");
  oval(0, 0, h * 0.215, h * 0.023, "#f8cdfe88");
  oval(-h * 0.05, -h * 0.06, h * 0.038, h * 0.02, "#cc99ed");
  c.restore();
  for (let j = 0; j < 18; j++) {
    c.save();
    c.translate((j * w) / 17, h);
    c.rotate(Math.sin(j) * 0.25);
    rect(
      -w * 0.05,
      -h * (0.07 + 0.04 * Math.sin(j * 34 + t * 0.6)),
      w * 0.085,
      h * 0.23,
      9,
      "#160f38a8",
    );
    c.restore();
  }
  const compact = w / h < 1.08;
  const unit = Math.min((h - 28) / HEIGHT, (w - 40) / (compact ? 14.2 : 24.5)),
    rival = unit * (compact ? 0.48 : 1);
  const left = (w - unit * (compact ? 14.2 : 24.5)) / 2,
    top = (h - unit * HEIGHT) / 2;
  drawWell(c, own, unit, left, top, f.time - own.flash, true, reduced);
  const mid = left + unit * (compact ? 12 : 12.25),
    ty = compact ? top + unit * 8.85 : top;
  drawWell(
    c,
    other,
    rival,
    compact ? mid - (rival * WIDTH) / 2 : left + unit * 15.5,
    ty,
    f.time - other.flash,
    false,
    reduced,
  );
  const tags = c.canvas.dataset;
  const font = Math.min(14, Math.max(10, unit * 0.6));
  const preview = (k: string, x: number, y: number, u: number) => {
    if (!k) return;
    const p = spawn(k);
    piece(c, p, x - (width(p) * u) / 2, y, u);
  };
  rect(mid - unit * 2.25, top, unit * 4.5, unit * (compact ? 8.1 : 16.9), 10, "#0d102bdc");
  text(tags.hold!, mid, top + unit * 0.68, font, "#80ffe6");
  preview(own.held, mid, top + unit * 1.26, unit * 0.72);
  if (!own.held) text("—", mid, top + unit * 2.1, font, "#8d91c3");
  text(tags.next!, mid, top + unit * 4, font, "#ffdd8b");
  preview(own.next[0]!, mid, top + unit * 4.6, unit * 0.78);
  if (!compact) {
    preview(own.next[1]!, mid, top + unit * 7.15, unit * 0.63);
    preview(own.next[2]!, mid, top + unit * 9.35, unit * 0.63);
    text(tags.lines!, mid, top + unit * 12.55, font, "#d0cfff");
    text(String(own.lines), mid, top + unit * 13.7, font * 1.6);
    text(tags.rival!, mid, top + unit * 15, font, "#ffacd3");
    text(String(other.lines), mid, top + unit * 16, font * 1.3);
  } else text(tags.rival!, mid, top + unit * 7.42, font, "#ffacd3");
}
