import type { BotLevel } from "../types";
import { cost, distance, nearest, type Frame, type Move } from "./logic";

export function think(s: Frame, i: number, level: BotLevel): Move {
  const p = s.players[i]!,
    hard = level === "hard",
    easy = level === "easy";
  const danger = s.zones.find((a) => distance(a, p) < a.radius + 0.45);
  const enemy = nearest(p, s.foes),
    friend = nearest(
      p,
      s.players.filter((a) => !a.hp),
    ),
    kit = nearest(p, s.kits);
  let x = 0,
    z = 0;
  const d = enemy ? distance(p, enemy) : 100;
  const goal = friend && !easy ? friend : kit && p.hp < 70 ? kit : null;
  if (danger && !easy) {
    x = p.x - danger.x;
    z = p.z - danger.z;
    if (Math.abs(x) + Math.abs(z) < 0.2) {
      x = p.x > 0 ? -1 : 1;
      z = p.z > 0 ? -1 : 1;
    }
  } else if (goal && d > 1.4) {
    if (distance(p, goal) > 0.65) {
      x = goal.x - p.x;
      z = goal.z - p.z;
    }
  } else if (enemy) {
    const retreat = d < (easy ? 1 : hard ? 4 : 2.8);
    const a =
      Math.atan2(enemy.x - p.x, enemy.z - p.z) + (retreat ? Math.PI * 0.78 : d > 7 ? 0 : 1.45);
    x = Math.sin(a) - p.x * 0.058;
    z = Math.cos(a) - p.z * 0.08;
  }
  // Chừa lối cho đồng đội, tránh cả nhóm dồn vào cùng một góc bắn.
  if (!danger)
    for (const ally of s.players) {
      if (ally === p || !ally.hp) continue;
      const d = distance(ally, p);
      if (d > 0 && d < 2.45) {
        x += ((p.x - ally.x) * (2.45 - d)) / d;
        z += ((p.z - ally.z) * (2.45 - d)) / d;
      }
    }
  const scale = (easy ? 0.45 : hard ? 1 : 0.8) / Math.max(1, Math.hypot(x, z));
  const m: Move = { x: x * scale, z: z * scale };
  if (p.cash >= cost(p) && p.level < 5) m.action = "upgrade";
  else if (p.grenade <= s.time && s.foes.length >= (easy ? 9 : hard ? 3 : 5)) m.action = "grenade";
  else if (!easy && p.wall <= s.time && d < 4) m.action = "wall";
  return m;
}
