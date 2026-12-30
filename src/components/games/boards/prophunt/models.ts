import type { BufferGeometry } from "three";
import { seededRng } from "@/games/rng";
import { cells, walls, x, z } from "@/games/prophunt/logic";
import { ball, box, cone, merge, round, tube } from "../three/shapes";
import { bevel, gradient, oval, rim, Sculpt } from "../three/sculpt";

const wood = "#864132",
  cream = "#fff2c3",
  gold = "#ffbc26",
  leaf = "#339548";
const sides = [-1, 1];

export function model(kind: number) {
  const a = new Sculpt();
  if (kind === 1) {
    a.add(gradient(tube(0.318, 0.209, 0.421, "#ee6142", 16), "#bf3b25", "#ff8754"), 0, 0.222, 0);
    a.add(tube(0.347, 0.347, 0.096, cream, 18), 0, 0.415, 0);
    a.add(tube(0.307, 0.307, 0.022, wood, 18), 0, 0.472, 0);
    for (let i = 0; i < 7; i++) {
      const angle = (i * 2 * Math.PI) / 7;
      a.add(
        oval(0.105, 0.098, 0.207, i % 2 ? "#68c830" : "#198353", 8)
          .rotateX(-0.38)
          .translate(0, 0.564, 0.173)
          .rotateY(angle),
      );
    }
    for (let i = 0; i < 6; i++) {
      a.add(
        oval(0.103, 0.083, 0.151, i % 2 ? "#ff5086" : "#ff7c98", 8)
          .translate(0, 0.802, 0.13)
          .rotateY((i * Math.PI) / 3),
      );
    }
    a.add(oval(0.132, 0.108, 0.135, "#ffd330", 12), 0, 0.854, 0);
  } else if (kind === 2) {
    a.add(bevel(0.695, 0.61, 0.695, 0.042, wood), 0, 0.341, 0);
    for (const s of sides) {
      a.add(bevel(0.764, 0.096, 0.764, 0.023, "#fabc62"), 0, 0.35 + s * 0.284, 0);
      a.add(bevel(0.091, 0.563, 0.744, 0.015, "#d8883f"), s * 0.317, 0.345, 0);
      for (const j of sides) {
        a.add(box(0.084, 0.678, 0.043, "#f0953e").rotateZ(s * 0.817), 0, 0.35, j * 0.352);
        a.add(oval(0.029, 0.018, 0.029, wood, 7), s * 0.295, 0.693, j * 0.294);
      }
    }
    for (let i = -1; i <= 1; i++) a.add(box(0.182, 0.03, 0.569, "#c16d2c"), i * 0.192, 0.679, 0);
    for (const s of sides)
      a.add(bevel(0.087, 0.031, 0.711, 0.009, "#ffcb76").rotateY(s * 0.785), 0, 0.707, 0);
  } else if (kind === 3 || kind === 6) {
    const pumpkin = kind === 6;
    if (pumpkin) {
      for (let j = 0; j < 9; j++)
        a.add(
          oval(0.176, 0.323, 0.151, j % 2 ? "#ff761c" : "#ff9917", 10)
            .translate(0, 0.333, 0.266)
            .rotateY((j * 2 * Math.PI) / 9),
        );
    } else {
      const g = oval(0.399, 0.401, 0.415, leaf, 24);
      const pos = g.getAttribute("position"),
        colors = g.getAttribute("color");
      for (let i = 0; i < pos.count; i++) {
        const angle = Math.atan2(pos.getX(i), pos.getZ(i));
        const stripe = Math.cos(8 * angle) > 0.1;
        colors.setXYZ(i, stripe ? 0.259 : 0.018, stripe ? 0.727 : 0.25, stripe ? 0.053 : 0.067);
      }
      a.add(g, 0, 0.404, 0);
    }
    const y = pumpkin ? 0.66 : 0.82;
    a.add(tube(0.044, 0.069, 0.246, wood).rotateZ(-0.34), 0, y - 0.029, 0);
    a.add(oval(0.158, 0.043, 0.095, "#69b72b").rotateZ(0.35), 0.128, y, 0.015);
  } else if (kind === 4) {
    a.add(gradient(tube(0.345, 0.348, 0.714, "#2081d6", 20), "#1f528c", "#39a5ea"), 0, 0.38, 0);
    for (const y of [0.069, 0.248, 0.576, 0.741])
      a.add(rim(0.345, 0.027, "#143f72").rotateX(-Math.PI / 2), 0, y, 0);
    a.add(tube(0.325, 0.325, 0.029, "#62cdee", 20), 0, 0.748, 0);
    a.add(tube(0.068, 0.081, 0.05, cream, 12), 0.142, 0.784, -0.103);
    a.add(tube(0.036, 0.036, 0.02, "#23558d"), 0.142, 0.813, -0.103);
  } else {
    a.add(bevel(0.719, 0.133, 0.639, 0.052, "#ff4542"), 0, 0.437, 0);
    for (const u of sides) {
      for (const v of sides)
        a.add(
          bevel(0.092, v < 0 ? 0.984 : 0.44, 0.093, 0.028, "#bd2537"),
          u * 0.26,
          v < 0 ? 0.495 : 0.22,
          v * 0.241,
        );
      a.add(bevel(0.13, 0.093, 0.66, 0.042, "#ef3645"), u * 0.284, 0.409, 0);
    }
    a.add(bevel(0.711, 0.275, 0.11, 0.05, "#ff5941"), 0, 0.884, -0.25);
    a.add(bevel(0.247, 0.061, 0.028, 0.015, cream), 0, 0.908, -0.186);
  }
  return a.build();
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
