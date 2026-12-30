import type { BufferGeometry } from "three";
import { seededRng } from "@/games/rng";
import { cells, walls, x, z } from "@/games/prophunt/logic";
import { ball, box, cone, merge, round, tube } from "../three/shapes";

const wood = "#864132",
  cream = "#fff2c3",
  gold = "#ffbc26",
  leaf = "#339548",
  dark = "#39283c";
export function model(kind: number) {
  const a: BufferGeometry[] = [];
  const cube = (w: number, h: number, d: number, color: string, y: number) =>
    a.push(box(w, h, d, color).translate(0, y, 0));
  if (kind === 1) {
    a.push(
      tube(0.32, 0.2, 0.41, "#ef6941").translate(0, 0.22, 0),
      tube(0.35, 0.35, 0.1, cream).translate(0, 0.42, 0),
    );
    for (let i = 0; i < 6; i++)
      a.push(
        ball(0.17, i % 2 ? "#4ab73a" : "#197e56")
          .scale(0.65, 1.55, 0.65)
          .rotateZ(0.85)
          .translate(0.17, 0.61, 0)
          .rotateY(i * 1.047),
      );
    a.push(ball(0.17, "#ff4881").translate(0, 0.83, 0), ball(0.09, gold).translate(0, 0.93, 0.1));
  } else if (kind === 2) {
    cube(0.69, 0.64, 0.69, wood, 0.34);
    for (const v of [-1, 1]) {
      for (const y of [0.1, 0.6]) a.push(box(0.77, 0.13, 0.77, "#f3ad53").translate(0, y, 0));
      a.push(
        box(0.1, 0.63, 0.76, "#cf7336").translate(v * 0.31, 0.35, 0),
        box(0.11, 0.72, 0.09, "#ffc76e")
          .rotateZ(v * 0.8)
          .translate(0, 0.34, 0.35),
        box(0.1, 0.06, 0.85, "#ffdf89")
          .rotateY(v * 0.8)
          .translate(0, 0.68, 0),
      );
    }
  } else if (kind === 3 || kind === 6) {
    const pumpkin = kind === 6;
    for (let i = 0; i < 10; i++)
      a.push(
        round(0.245, pumpkin ? (i % 2 ? "#ff9811" : "#ff6918") : i % 2 ? "#128850" : "#7dcd3e", 9)
          .scale(0.86, pumpkin ? 1.23 : 1.6, 0.84)
          .translate(0.2, pumpkin ? 0.31 : 0.4, 0)
          .rotateY(i * 0.628),
      );
    a.push(
      tube(0.05, 0.065, 0.26, wood)
        .rotateZ(-0.3)
        .translate(0, pumpkin ? 0.66 : 0.77, 0),
      ball(0.1, leaf)
        .scale(1.5, 0.42, 0.92)
        .translate(0.13, pumpkin ? 0.64 : 0.77, 0),
    );
  } else if (kind === 4) {
    a.push(tube(0.32, 0.36, 0.73, "#3085bc", 12).translate(0, 0.38, 0));
    for (const y of [0.09, 0.57, 0.75])
      a.push(tube(0.36, 0.36, 0.065, "#15446a", 12).translate(0, y, 0));
    a.push(
      tube(0.31, 0.31, 0.035, "#67d5eb").translate(0, 0.79, 0),
      tube(0.075, 0.08, 0.05, cream).translate(0.14, 0.82, 0),
    );
  } else if (kind === 5) {
    cube(0.68, 0.12, 0.62, "#ff4c42", 0.44);
    for (const u of [-0.26, 0.26])
      for (const v of [-0.24, 0.24])
        a.push(box(0.09, v < 0 ? 1 : 0.44, 0.09, "#a62a32").translate(u, v < 0 ? 0.5 : 0.22, v));
    a.push(box(0.7, 0.24, 0.1, "#ff5141").translate(0, 0.9, -0.25));
  } else {
    // Người tìm đội mũ và đeo kính.
    for (const u of [-0.15, 0.15]) {
      a.push(
        ball(0.15, dark).scale(0.85, 0.9, 1.3).translate(u, 0.14, 0.05),
        round(0.125, "#ffbc87").translate(u * 2, 0.42, 0.1),
      );
    }
    a.push(
      tube(0.23, 0.29, 0.43, "#2064bf").translate(0, 0.42, 0),
      round(0.355, "#ffb77f").translate(0, 0.85, 0),
      tube(0.4, 0.43, 0.09, gold, 16).translate(0, 1, 0),
      round(0.35, "#ff8624").scale(1, 0.65, 1).translate(0, 1.03, 0),
    );
    for (const u of [-0.145, 0.145])
      a.push(
        round(0.15, dark).scale(1, 1, 0.52).translate(u, 0.85, 0.32),
        round(0.105, "#73efff").scale(1, 1, 0.5).translate(u, 0.86, 0.36),
        round(0.04, cream).translate(u - 0.035, 0.9, 0.395),
      );
    a.push(box(0.5, 0.11, 0.46, "#e62e41").translate(0, 0.61, 0));
  }
  return merge(a);
}
export function market() {
  const rng = seededRng(817),
    a: BufferGeometry[] = [];
  const add = (g: BufferGeometry, u: number, y: number, v: number) => a.push(g.translate(u, y, v));
  add(box(80, 0.2, 80, "#44c5c5"), 7, -0.58, 5);
  add(box(16.4, 0.55, 12.5, "#ac673c"), 7, -0.31, 5);
  add(box(16.6, 0.15, 12.6, "#86c445"), 7, -0.09, 5);
  add(box(15.1, 0.09, 11.1, "#b78562"), 7, -0.05, 5);
  for (const i of cells) {
    const u = x(i),
      v = z(i);
    add(
      box(0.985, 0.07, 0.985, ["#f7d698", "#f0c789", "#f2cf92", "#ffdfa3"][Math.floor(rng() * 4)]!),
      u,
      -0.035,
      v,
    );
    if (rng() < 0.4)
      add(box(0.14, 0.01, 0.06, "#dda775").rotateY(rng()), u + 0.32, 0.005, v - 0.36);
    if (!walls.includes(i)) continue;
    const color = u === 7 ? "#0f9997" : v < 5 ? "#eb4753" : "#8058bd";
    add(box(0.8, 0.58, 0.98, wood), u, 0.3, v);
    for (const d of [-0.35, 0.35]) add(box(0.065, 1, 0.07, wood), u + d, 0.55, v);
    for (let j = -2; j <= 2; j++) {
      add(box(0.95, 0.12, 0.2, j % 2 ? cream : color).rotateZ(0.18), u, 1.05, v + j * 0.2);
      add(box(0.12, 0.24, 0.2, j % 2 ? cream : color), u - 0.43, 0.89, v + j * 0.2);
    }
    for (const d of [-0.27, 0, 0.27]) add(ball(0.135, gold), u + 0.38, 0.64, v + d);
  }
  for (let i = 0; i < 110; i++) {
    const u = rng() * 26 - 6,
      v = rng() * 22 - 6;
    if (u > -1.5 && u < 15.5 && v > -1.5 && v < 11.5) continue;
    add(box(0.25 + rng() * 0.64, 0.01, 0.045, "#89ede2"), u, -0.47, v);
    if (i % 4 === 0) add(tube(0.26, 0.26, 0.04, "#5ebb6a"), u, -0.45, v);
  }
  for (const v of [-0.76, 10.76]) {
    for (let i = -1; i <= 15; i++) {
      add(box(0.11, 0.46, 0.11, wood), i, 0.19, v);
      add(box(0.14, 0.09, 0.14, cream), i, 0.43, v);
      if (i < 15) add(box(1, 0.1, 0.08, "#bd663e"), i + 0.5, 0.23, v);
      if (i % 3 === 0) {
        add(box(0.065, 1, 0.065, wood), i, 0.6, v);
        add(round(0.21, "#ff3237").scale(1, 1.25, 1), i, 1.03, v);
        add(tube(0.125, 0.125, 0.09, gold), i, 1.29, v);
      }
    }
  }
  for (const u of [-1, 15])
    for (let v = 0; v <= 10; v++) {
      add(ball(0.4, v % 2 ? leaf : "#80b733"), u, 0.12, v);
      if (v % 3 === 1) {
        add(tube(0.095, 0.16, 1, wood), u, 0.5, v);
        add(ball(0.61, "#19875d"), u, 0.94, v);
        add(ball(0.48, "#64bf38"), u, 1.39, v);
        add(cone(0.31, 0.45, "#ade243"), u, 1.78, v);
      } else
        for (const d of [-0.18, 0.15]) add(ball(0.09, d > 0 ? gold : "#ff81ad"), u + d, 0.48, v);
    }
  return merge(a);
}
