import type { BotLevel, Rng } from "../types";
import { flight, target, type Frame, type Move } from "./logic";
export function think(f: Frame, i: number, level: BotLevel, rng: Rng): Move {
  const p = f.players[i]!,
    time = f.time + 1;
  const m: Move = { x: 0, y: 0, round: f.round, action: "idle" };
  if (p.shot || time - f.start < 34 + ((i * 17 + f.round * 11) % 44)) return m;
  if (p.draw < 0) return { ...m, action: "draw" };
  if (
    !p.steady &&
    p.focus &&
    level !== "easy" &&
    (f.round === f.rounds || (Math.abs(f.wind) >= 4 && p.focus > 1))
  )
    return { ...m, action: "focus" };
  if (time - p.draw < 40 + ((i * 19 + f.round * 7) % 51)) return m;
  const a = flight(f, p, time),
    skill = level === "easy" ? 0.23 : level === "medium" ? 0.52 : 0.93;
  const c = target(f, time + skill * a.duration),
    error = () => (rng() - 0.5) * (1.48 - 1.12 * skill);
  return {
    round: f.round,
    action: "release",
    x: c.x - skill * a.dx + error(),
    y: c.y - (0.6 + 0.4 * skill) * a.dy + error(),
  };
}
