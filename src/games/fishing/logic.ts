import { advance, rank, start, type Match } from "../contest";
import { randomInt } from "../rng";
import type { Rng } from "../types";

export const species = ["clown", "tuna", "puffer", "koi", "marlin", "sunfish"] as const;
export const value = [55, 75, 95, 120, 155, 240];
export const lanes = [0, 1, 2, 3, 4];
export type Move = { cast?: number; pull?: boolean; calm?: boolean };
export type Angler = {
  score: number;
  phase: "ready" | "wait" | "bite" | "reel" | "caught" | "lost";
  since: number;
  lane: number;
  fish: number;
  weight: number;
  tension: number;
  progress: number;
  danger: number;
  streak: number;
  cool: number;
  haul: number;
  count: number;
  blocked: number;
  until: number;
  best: number;
};
export type Frame = {
  time: number;
  end: number;
  players: Angler[];
  places: number[] | null;
  gold: number;
  reef: boolean;
};
export type State = Match<Frame, Move> & { bites: number[] };
export function create(n: number, seconds: number, reef: boolean, rng: Rng): State {
  const players: Angler[] = Array.from({ length: n }, () => ({
    score: 0,
    phase: "ready",
    since: 0,
    lane: 0,
    fish: 0,
    weight: 0,
    tension: 50,
    progress: 0,
    danger: 0,
    streak: 0,
    cool: 0,
    haul: 0,
    count: 0,
    blocked: -1,
    until: 0,
    best: 0,
  }));
  return {
    ...start<Frame, Move>({
      time: -60,
      end: seconds * 20,
      players,
      places: null,
      gold: randomInt(rng, 5),
      reef,
    }),
    bites: players.map(() => 0),
  };
}
export function fishAt(f: Frame, lane: number) {
  return f.time >= 0 && f.time % 400 >= 260 && lane === f.gold ? 5 : lane;
}
export function band(p: Angler, time: number, reef: boolean) {
  const t = (time - p.since) * (0.037 + p.fish * 0.005) * (reef ? 1.2 : 1);
  const calm = p.cool - time > 350;
  return {
    center: calm ? 50 : 50 + Math.sin(t) * (9 + p.fish * 2.2),
    width: calm ? 34 : 23 - p.fish * 2,
  };
}
export function tick(s: State, rng: Rng): State {
  const f = s.frame;
  if (f.places) return s;
  const time = f.time + 1,
    bites = s.bites.slice();
  const players = f.players.map((old, i) => {
    const m = s.inputs[i]![0] ?? {},
      p = { ...old };
    const enter = (phase: Angler["phase"]) => {
      p.phase = phase;
      p.since = time;
    };
    const lose = () => {
      enter("lost");
      p.streak = 0;
    };
    const age = time - p.since;
    switch (p.phase) {
      case "ready":
        if (m.cast !== undefined && (p.blocked !== m.cast || time >= p.until)) {
          p.lane = m.cast;
          p.fish = fishAt(f, m.cast);
          p.weight = +((0.6 + p.fish * 0.85) * (0.8 + rng() * 0.6)).toFixed(1);
          bites[i] = time + 24 + randomInt(rng, 44);
          enter("wait");
        }
        break;
      case "wait":
        if (m.pull && time >= bites[i]!) {
          enter("reel");
          p.tension = 46;
          p.progress = p.danger = 0;
        } else if (m.pull && age > 5) lose();
        else if (time >= bites[i]!) enter("bite");
        break;
      case "bite":
        if (m.pull) {
          enter("reel");
          p.tension = 46;
          p.progress = p.danger = 0;
        } else if (age > 36 - p.fish * 2) lose();
        break;
      case "reel": {
        if (m.calm && time >= p.cool) p.cool = time + 420;
        const { center, width } = band(p, time, f.reef);
        p.tension = Math.max(
          0,
          Math.min(100, p.tension + (m.pull ? 2.3 : -1.75) + 0.42 * Math.sin(age * 0.16)),
        );
        const good = Math.abs(p.tension - center) <= width;
        p.progress = Math.max(0, p.progress + (good ? 100 / (52 + p.fish * 8) : -0.3));
        p.danger = Math.max(0, p.danger + (good ? -3 : p.tension < 6 || p.tension > 94 ? 3 : 1));
        if (p.danger >= 40 || age > 260) lose();
        else if (p.progress >= 100) {
          p.haul = Math.round(
            (value[p.fish]! + p.weight * 5) *
              (1 + Math.min(5, p.streak) * 0.1) *
              (f.reef ? 1.15 : 1),
          );
          p.streak++;
          p.count++;
          p.score += p.haul;
          p.best = Math.max(p.best, p.weight);
          p.blocked = p.lane;
          p.until = time + 150;
          enter("caught");
        }
        break;
      }
      default:
        if (age >= 24) enter("ready");
    }
    return p;
  });
  const next = {
    ...f,
    time,
    players,
    gold: time > 0 && time % 400 === 0 ? randomInt(rng, 5) : f.gold,
    places: time >= f.end ? rank(players) : null,
  };
  return { ...advance(s, next), bites };
}
