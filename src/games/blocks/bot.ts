import { seededRng } from "../rng";
import type { BotLevel, Rng } from "../types";
import {
  WIDTH,
  HEIGHT,
  fits,
  ghost,
  place,
  width,
  type Well,
  type Frame,
  type Move,
} from "./logic";
function evaluate(rows: string[], lines: number) {
  let holes = 0,
    peak = 0,
    sum = 0,
    uneven = 0,
    last = 0;
  for (let x = 0; x < WIDTH; x++) {
    let height = 0;
    for (let y = 0; y < HEIGHT; y++) {
      if (rows[y]![x] !== ".") height ||= HEIGHT - y;
      else if (height) holes++;
    }
    peak = Math.max(peak, height);
    sum += height;
    if (x) uneven += Math.abs(height - last);
    last = height;
  }
  return lines * 6 + lines * lines * 1.5 - holes * 11 - sum * 0.7 - uneven * 0.85 - peak * 1.8;
}
function plan(w: Well, skill: number, seat: number) {
  // Giữ sai số cố định cho một khối, tránh đổi hướng mỗi nhịp khi hai vị trí ngang điểm.
  const noise = seededRng(w.index * 31 + Number(w.kind) + seat * 913);
  let best = -Infinity,
    goal = { x: w.x, r: w.r };
  for (let k = 0; k < 4; k++) {
    const p = { kind: w.kind, r: k, x: 0, y: w.y },
      max = WIDTH - width(p);
    for (let x = 0; x <= max; x++) {
      p.x = x;
      if (!fits(w.rows, p)) continue;
      const laid = place(w.rows, { ...p, y: ghost(w.rows, p) });
      const v = evaluate(laid.rows, laid.cleared.length) + noise() * skill;
      if (v > best) {
        best = v;
        goal = { x, r: p.r };
      }
    }
  }
  return goal;
}
export function think(f: Frame, i: number, level: BotLevel, rng: Rng): Move {
  const p = f.players[i]!,
    easy = level === "easy",
    hard = level === "hard";
  if (p.pending && p.energy >= 3 && (!easy || rng() < 0.1)) return { action: "guard" };
  if (f.time - p.landed < (hard ? 9 : easy ? 29 : 18) || f.time % (hard ? 4 : easy ? 8 : 6) !== 0)
    return { action: "idle" };
  const g = plan(p, easy ? 6 : hard ? 0 : 1.2, i);
  if (g.r !== p.r) return { action: (g.r - p.r + 4) % 4 === 3 ? "back" : "turn" };
  if (p.x !== g.x) return { action: p.x < g.x ? "right" : "left" };
  return { action: "drop" };
}
