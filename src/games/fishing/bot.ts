import type { BotLevel, Rng } from "../types";
import { band, fishAt, lanes, type Frame, type Move } from "./logic";
export function think(f: Frame, i: number, level: BotLevel, rng: Rng): Move {
  const p = f.players[i]!,
    age = f.time - p.since;
  const skill = level === "hard" ? 2 : level === "medium" ? 1 : 0;
  if (p.phase === "ready" && age >= 43 - skill * 17) {
    const available = lanes.filter((l) => p.blocked !== l || f.time >= p.until);
    const rates = available.map((l) => fishAt(f, l) * (skill * skill * 0.65 + 0.1) + rng() * 5);
    return { cast: available[rates.indexOf(Math.max(...rates))]! };
  }
  if (p.phase === "bite") return { pull: age >= 19 - skill * 7 && rng() < 0.2 + skill * 0.25 };
  if (p.phase !== "reel") return {};
  const goal = band(p, f.time + 3, f.reef).center;
  const noise = (2 - skill) * 12 * Math.sin(age * 0.11 + i);
  return {
    pull: p.tension < (skill === 0 ? 50 : goal) + noise,
    calm: p.fish >= 3 && skill > 0 && age > 10,
  };
}
