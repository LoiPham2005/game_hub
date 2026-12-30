import type { BotLevel, Rng } from "../types";
import { cells, distance, PREP, walls, type Frame, type Move } from "./logic";

export function think(f: Frame, level: BotLevel, rng: Rng): Move {
  const { time, me: p, board, hunters, signals } = f;
  if (!p || p.out || (p.hunter && time < PREP)) return {};
  const hard = level === "hard",
    easy = level === "easy";
  const nearest = (i: number) => Math.min(...hunters.map((h) => distance(i, h)));
  if (!p.hunter) {
    if (time < PREP) {
      if (time % 15 !== 0 || p.goal >= 0 || nearest(p.at) >= 6) return {};
      const choices = cells.filter(
        (i) => !board[i] && !walls.includes(i) && nearest(i) >= (easy ? 4 : 6),
      );
      return { target: choices[Math.floor(rng() * choices.length)] ?? p.at };
    }
    if (easy || (nearest(p.at) > (hard ? 3 : 2) && p.ghost <= time)) return {};
    if (p.skill <= time) return { action: "skill" };
    if (p.ghost > time && time % 4 === 0) {
      const choices = cells.filter(
        (i) => !board[i] && !walls.includes(i) && distance(i, p.at) <= 5,
      );
      choices.sort((a, b) => nearest(b) - nearest(a));
      return { target: choices[0] ?? p.at };
    }
    return {};
  }
  if (time % (hard ? 2 : easy ? 14 : 9) !== 0) return {};
  const props = cells.filter((i) => board[i] && !f.checked.includes(i));
  if (p.ready <= time && props.some((i) => distance(p.at, i) === 1)) return { action: "main" };
  const clues = signals.filter((s) => s.kind === "ping" || s.kind === "hot");
  const score = (i: number) =>
    distance(i, p.at) +
    (easy
      ? 0
      : clues.length
        ? Math.min(...clues.map((c) => distance(c.at, i))) * (hard ? 4 : 2)
        : 0);
  if (!easy && p.skill <= time) return { action: "skill" };
  if (p.goal >= 0 && props.includes(p.goal) && !clues.length) return {};
  const ranked = props
    .map((i) => ({ i, cost: score(i) + rng() * (easy ? 10 : 2) }))
    .sort((a, b) => a.cost - b.cost);
  return { target: ranked[0]?.i ?? 82 };
}
