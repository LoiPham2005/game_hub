import { band, fishAt, lanes, value, type Frame } from "@/games/fishing/logic";
import { ink } from "../paint";
import type { Size } from "../contest";

const colors = ["#ff722e", "#37c4ff", "#edbb29", "#ff5557", "#6576fc", "#ffc400"];
export const water = 0.277,
  depth = 0.133;
const sin = Math.sin;
function fish(c: CanvasRenderingContext2D, k: number, t: number) {
  const { oval, path, fade } = ink(c),
    tone = colors[k]!,
    gold = k === 5;
  c.save();
  if (gold) {
    c.shadowColor = "#ffd12a";
    c.shadowBlur = 16;
  }
  c.scale(k === 2 ? 0.77 : 1, k === 4 ? 0.72 : k === 2 || gold ? 1.25 : 1);
  const edge = gold ? "#ff8727" : "#063456";
  c.save();
  c.translate(-27, 0);
  c.scale(0.85 + 0.16 * sin(t * 6), 1);
  path("M3 0 Q-10 -18 -27 -17 Q-18 0 -27 17 Q-9 17 3 0", tone, edge, 2);
  path("M-8 0 L-23 -12 L-18 0 L-23 12Z", "#fff8");
  c.restore();
  c.shadowBlur = 0;
  path("M-14 -12 Q-15 -31 14 -23 L21 -10 M-15 11 Q-12 29 7 15", tone, edge, 2);
  if (k === 2 || gold)
    for (let j = 0; j < 12; j++) {
      c.save();
      c.scale(1.54, 1);
      c.rotate((j * Math.PI) / 6);
      path("M-5 -14L0 -25L5 -14Z", tone);
      c.restore();
    }
  if (k === 4) path("M19 -6L62 -9L25 4Z", "#d5eeff", edge, 2);
  const body = "M-35 0 C-15 -26 27 -28 34 -2 C33 22 -7 27 -35 0";
  path(body, fade(-18, 36, gold ? "#fff690" : tone, tone, gold ? "#ff8e26" : "#ecfafc"), edge, 2);
  c.save();
  c.clip(new Path2D(body));
  if (k === 0 || k === 3) {
    for (const x of [-16, 4]) {
      c.save();
      c.translate(x, 0);
      path(
        "M-5 -24 Q-16 0 -2 22 L6 22 Q-3 0 6 -24Z",
        "#fff6e6",
        k === 0 ? "#82382d" : "#ffc598",
        2,
      );
      c.restore();
    }
  } else
    for (let j = 0; j < 5; j++)
      oval(j * 7 - 19, -8 + (j % 2) * 5, 2.2, k === 4 ? 8 : 2.5, "#132e694f", 0.45);
  path("M-34 -1 Q0 19 36 1 L32 22 H-29Z", "#fffc");
  path("M-19 -10 Q0 -21 23 -12 Q4 -15 -19 -10", "#fffa");
  c.restore();
  c.save();
  c.rotate(sin(t * 5) * 0.14);
  path("M2 2 Q-9 -1 -16 5 Q-10 19 4 6", tone, edge, 1.5);
  c.restore();
  oval(19, -4, 7.2, 8, "#fff");
  oval(21, -4, 5.3, 6, "#102745");
  oval(22, -6, 2, 2, "white");
  oval(15, 6, 4, 2, "#ff9195");
  path("M24 5 Q27 9 31 4", "", "#522f4a", 1.8);
  c.restore();
}
function boat(c: CanvasRenderingContext2D, t: number) {
  const { oval, rect, path, fade } = ink(c);
  oval(0, 2, 118, 9, "#083d6666");
  oval(0, 3, 98, 4, "#fff9");
  path("M-66 -17 L-57 -91 H-51 L-52 -17Z", "#704739");
  path("M-52 -89 Q-83 -97 -96 -77 Q-72 -83 -53 -64Z", "#fa5251");
  oval(-55, -92, 5, 5, "#ffdf76");
  rect(-40, -48, 47, 30, 9, "#146479");
  path("M-20 -58 Q-18 -98 4 -75 Q33 -99 36 -56Z", "#ff9f44", "#623248", 3);
  oval(7, -50, 33, 27, "#623248");
  oval(7, -50, 31, 25, "#ffad49");
  oval(10, -43, 25, 16, "#fff1d5");
  for (const x of [-4, 21]) {
    oval(x, -52, 4.5, 6, "#38253a");
    oval(x + 1, -54, 1.5, 1.5, "white");
    oval(x, -43, 5, 2.6, "#ff8d74");
  }
  path("M6 -46L13 -46L10 -42Z M3 -42 Q5 -38 10 -42 Q14 -38 17 -42", "", "#542732", 2);
  oval(4, -71, 43, 7, "#a34b31");
  path("M-35 -71 Q2 -120 43 -71Z", fade(-96, 24, "#fff29e", "#ef9f33"), "#974327", 2);
  path("M-21 -84 Q4 -77 30 -84 L35 -78 Q0 -70 -26 -78Z", "#de4840");
  oval(4, -72, 44, 4, "#ffd766");
  path("M-12 -31L23 -30L6 -13Z", "#ec474a");
  oval(28, -32, 9, 8, "#fff3da");
  path("M-100 -28L100 -28L78 -1H-72Z", fade(-28, 28, "#ed7242", "#a43439"), "#623248", 3);
  rect(-104, -31, 208, 8, 4, "#ffca66");
  for (const x of [-57, -26, 5, 36, 67]) {
    oval(x, -14, 5, 5, "#ffde91");
    oval(x, -14, 3, 3, "#5e3444");
  }
  c.rotate(0.012 * sin(t * 3));
  path("M22 -30 Q65 -98 132 -72", "", "#573439", 5);
  path("M22 -32 Q65 -100 132 -74", "", "#ffd083", 2);
}
function coast(c: CanvasRenderingContext2D, w: number, h: number, night: boolean) {
  const { oval, rect, path, fade } = ink(c);
  rect(
    0,
    0,
    w,
    h,
    0,
    night
      ? fade(0, h, "#202459", "#8d68bc", "#fed9be")
      : fade(0, h, "#55c3f8", "#ffe9b4", "#ffb26d"),
  );
  oval(w * 0.76, h * 0.53, h * 0.3, h * 0.3, "#fff6be43");
  oval(w * 0.76, h * 0.53, h * 0.21, h * 0.21, "#fffad4");
  for (let i = 0; i < 30; i++)
    oval(
      w * ((i * 0.317) % 1),
      h * (0.1 + 0.7 * ((i * 0.73) % 1)),
      night ? 1 : 10 + (i % 4) * 9,
      night ? 1 : 4,
      "#ffffff60",
    );
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 16; i++) {
      const x = w * (i / 13 - 0.1),
        height =
          (h * (0.1 + (0.3 + 0.18 * sin(i * 7 + row)) * Math.abs(x / w - 0.5) * 2.4)) /
          (1 + row * 0.7);
      c.save();
      c.translate(x, h + 4);
      c.scale(w / 990, height / 100);
      path(
        "M-130 0 Q-84 -16 -47 -67 Q-10 -124 27 -80 L106 0Z",
        (night ? ["#8067a6", "#534f92", "#164d6b"] : ["#89bdc3", "#418f99", "#096777"])[row]!,
      );
      c.restore();
    }
}
export function sea(
  c: CanvasRenderingContext2D,
  { w, h, now, reduced }: Size,
  f: Frame,
  seat: number,
  elapsed: number,
) {
  const t = reduced ? 0 : now,
    p = f.players[seat]!,
    line = h * water,
    night = f.reef;
  const { oval, rect, path, fade, text } = ink(c);
  coast(c, w, line, night);
  rect(
    0,
    line,
    w,
    h - line,
    0,
    night
      ? fade(line, h - line, "#3cbed4", "#244b99", "#20174e")
      : fade(line, h - line, "#55efde", "#058eb2", "#06366b"),
  );
  for (let i = 0; i < 9; i++) {
    c.save();
    c.translate((w * i) / 8 + sin(t + i) * 8, line);
    c.scale(w / 900, h / 700);
    path("M0 0H35L-90 410H-186Z", fade(0, 410, "#ffffff27", "#ffffff00"));
    c.restore();
  }
  for (let i = 0; i < 48; i++)
    oval(
      w * ((i * 0.371) % 1),
      line + sin(i + t * 2) * 4 + (i % 5) * 2,
      6 + (i % 7) * 4,
      1.4,
      "#ccfff6a8",
    );
  for (let i = 0; i < 45; i++) {
    const x = ((i * 0.731) % 1) * w,
      y = h - ((i * 0.257 + t * 0.04) % 1) * (h - line);
    oval(x, y, 1 + (i % 4), 1 + (i % 4), "#cefff939");
    oval(x + 1, y - 1, 1, 1, "#fffb");
  }
  for (let i = 0; i < 32; i++) {
    const x = (w * i) / 31;
    c.save();
    c.translate(x, h + 8);
    c.rotate(0.3 * sin(i * 2 + t));
    c.scale(0.6 + (i % 3) * 0.22, 0.45 + sin(i * 17) * 0.3);
    path(
      "M-14 0 Q-38 -39 3 -90 Q-5 -53 19 -44 Q33 -10 11 0",
      ["#0a4769", "#078287", "#0f565f", "#1b3666"][i % 4]!,
    );
    if (i % 5 === 0)
      path(
        "M0 0L-8 -70 M-5 -33Q14 -37 13 -59 M-6 -49 Q-26 -46 -25 -77",
        "",
        i % 2 ? "#fe7563" : "#cb84e7",
        8,
      );
    c.restore();
  }
  const scale = Math.min(w / 365, line / 108, 1.38),
    bob = sin(t * 2) * 2;
  const bx = w * (h < 350 ? 0.24 : 0.43),
    by = line + bob;
  c.save();
  c.translate(bx, by);
  c.scale(scale, scale);
  boat(c, t);
  c.restore();
  const busy = p.phase !== "ready",
    age = f.time - p.since;
  const size = Math.min(w / 400, h / 435, 1.32);
  for (const l of lanes) {
    const chosen = busy && p.lane === l;
    const k = chosen ? p.fish : fishAt(f, l),
      a = (f.time + Math.min(1, Math.max(0, elapsed))) * 0.009 * (1 + l * 0.12) + l * 2.82,
      dir = Math.cos(a) >= 0 ? 1 : -1;
    const blocked = !chosen && p.blocked === l && f.time < p.until;
    let x = w * 0.5 + sin(a) * w * 0.246,
      y = line + h * depth * (l + 0.61) + sin(t * 2 + l) * 3;
    const x0 = bx + 132 * scale,
      y0 = by - 72 * scale;
    if (chosen && p.phase === "caught") {
      const u = Math.min(1, age / 14);
      x += (bx - x) * u;
      y += (by - y) * u - 44 * sin(u * Math.PI);
    }
    if (chosen && p.phase === "reel") {
      y -= (y - line) * Math.min(1, p.progress / 100) * 0.48;
      x += sin(t * 14) * 5;
    }
    if (chosen && p.phase !== "lost") {
      const u = p.phase === "wait" ? Math.min(1, age / 12) : 1;
      const hx = x0 + (x - x0) * u,
        hy = y0 + (y - y0) * u;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(hx, y0 - 20, hx, hy);
      c.lineWidth = 2;
      c.strokeStyle = "#fffe";
      c.stroke();
      oval(hx, hy - 20 * size, 5, 9, "white");
      oval(hx, hy - 24 * size, 5, 6, "#fc443a");
      if (p.phase === "bite") {
        oval(hx, hy - 36, 16, 16, "#f9552b");
        text("!", hx, hy - 37, 22);
      }
    }
    c.save();
    if (blocked || (busy && !chosen)) c.globalAlpha = 0.43;
    c.translate(x, y);
    c.scale(dir * size, size);
    c.rotate(chosen && p.phase === "reel" ? 0.21 * sin(t * 12) : 0.04 * sin(t * 2 + l));
    fish(c, k, t);
    c.restore();
    if (!busy) {
      const r = Math.max(9, Math.min(15, h * 0.05)),
        offset = 57 * size + 25,
        xx =
          x - dir * offset < 61 || x - dir * offset > w - 24 ? x + dir * offset : x - dir * offset;
      rect(xx - 21, y - r, 42, r * 2, r, "#063459b8");
      text(
        blocked ? Math.ceil((p.until - f.time) / 20) + "s" : "+" + value[k],
        xx,
        y,
        Math.min(13, r + 2),
        k === 5 ? "#ffec64" : "white",
      );
      oval(21, y, r, r, "#05395caa");
      text(String(l + 1), 21, y, 13);
    }
  }
  if (p.phase === "reel") {
    const { center, width } = band(p, f.time, f.reef);
    const ax = w * 0.1,
      ay = h - 44,
      span = w * 0.8;
    rect(ax - 6, ay - 6, span + 12, 47, 14, "#012039ee");
    rect(ax, ay, span, 20, 9, "#ef7763");
    rect(ax + (span * (center - width)) / 100, ay, (span * width) / 50, 20, 7, "#3feb93");
    rect(ax + (span * p.tension) / 100 - 3, ay - 5, 6, 30, 3, "white");
    rect(ax, ay + 29, span, 6, 3, "#264562");
    rect(ax, ay + 29, (span * p.progress) / 100, 6, 3, "#ffdf58");
    if (p.danger > 0) rect(ax, ay - 5, (span * p.danger) / 40, 3, 1, "#ff483d");
  }
}
