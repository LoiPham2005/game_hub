import { advance, rank, start, type Match } from "../contest";
import type { Rng } from "../types";
export type Point = { x: number; y: number };
export type Move = Point & {
  round: number;
  action: "draw" | "release" | "cancel" | "focus" | "idle";
};
export type Shot = Point & {
  at: number;
  aim: Point;
  duration: number;
  ring: number;
  points: number;
  drift: number;
  drop: number;
};
export type Archer = {
  score: number;
  draw: number;
  focus: number;
  steady: boolean;
  shot: Shot | null;
  history: number[];
};
export type Frame = {
  time: number;
  start: number;
  round: number;
  rounds: number;
  wind: number;
  distance: number;
  moving: boolean;
  wild: boolean;
  players: Archer[];
  places: number[] | null;
};
export type State = Match<Frame, Move>;
export const LIMIT = 260;
function course(round: number, wild: boolean, rng: Rng) {
  const breeze =
    round === 1 && !wild ? 0 : (rng() < 0.5 ? -1 : 1) * (1 + Math.floor(rng() * (wild ? 6 : 4)));
  return {
    wind: breeze,
    distance: 18 + ((round - 1) % 3) * 6,
    moving: wild || round % 3 === 0 || round % 4 === 0,
  };
}
export function create(n: number, rounds: number, wild: boolean, rng: Rng): State {
  return start({
    time: -60,
    start: 0,
    round: 1,
    rounds,
    wild,
    ...course(1, wild, rng),
    players: Array.from({ length: n }, () => ({
      score: 0,
      draw: -1,
      focus: 2,
      steady: false,
      shot: null,
      history: [],
    })),
    places: null,
  });
}
export function target(f: Frame, time: number) {
  const t = (time - f.start) * (0.032 + (f.wild ? 0.011 : 0));
  return f.moving
    ? { x: 0.73 * Math.sin(t), y: f.wild ? 0.26 * Math.sin(t * 1.6) : 0 }
    : { x: 0, y: 0 };
}
export function flight(f: Frame, p: Archer, time: number) {
  const held = p.draw < 0 ? 0 : Math.max(0, time - p.draw),
    power = Math.min(1, held / 23);
  const seconds = f.distance / (42 + 29 * power);
  const duration = Math.round(20 * seconds) + 6;
  const drop = 4.9 * seconds * seconds;
  const drift = p.steady ? 0 : f.wind * seconds * seconds * 0.55;
  const shake = p.steady ? 0 : 0.028 + Math.min(0.14, Math.max(0, (held - 68) * 0.003));
  const dx = drift + Math.sin(time * 0.145) * shake,
    dy = -drop + Math.cos(time * 0.18) * shake;
  return { duration, power, drop, drift, dx, dy };
}
export function shoot(f: Frame, p: Archer, aim: Point, time: number): Shot {
  const { duration, drop, drift, dx, dy } = flight(f, p, time);
  const x = aim.x + dx,
    y = aim.y + dy;
  const c = target(f, time + duration);
  const ring = Math.max(0, 10 - Math.floor(Math.hypot(x - c.x, y - c.y) * 10));
  return {
    x,
    y,
    aim: { x: aim.x, y: aim.y },
    at: time,
    duration,
    drop,
    drift,
    ring,
    points: ring * (f.round === f.rounds ? 2 : 1),
  };
}
export function tick(s: State, rng: Rng): State {
  const f = s.frame;
  if (f.places) return s;
  const time = f.time + 1;
  let done = true;
  const players = f.players.map((old, i) => {
    const p = { ...old },
      m = s.inputs[i]![0];
    if (!p.shot && m?.round === f.round && time > f.start && time <= f.start + LIMIT) {
      if (m.action === "draw" && p.draw < 0) p.draw = time;
      if (m.action === "focus" && !p.steady && p.focus) {
        p.focus--;
        p.steady = true;
      }
      if (m.action === "cancel") p.draw = -1;
      if (m.action === "release" && p.draw >= 0) p.shot = shoot(f, p, m, time);
    }
    if (!p.shot && time >= f.start + LIMIT)
      p.shot = {
        x: 0,
        y: -4,
        aim: { x: 0, y: 0 },
        drift: 0,
        drop: 0,
        duration: 0,
        at: time,
        ring: 0,
        points: 0,
      };
    if (p.shot && time === p.shot.at + p.shot.duration) {
      p.score += p.shot.points;
      p.history = [...p.history, p.shot.ring];
    }
    if (!p.shot || time < p.shot.at + p.shot.duration + 32) done = false;
    return p;
  });
  if (!done) return advance(s, { ...f, time, players });
  if (f.round === f.rounds) return advance(s, { ...f, time, players, places: rank(players) });
  const round = f.round + 1;
  return advance(s, {
    ...f,
    time,
    start: time,
    round,
    ...course(round, f.wild, rng),
    players: players.map((p) => ({ ...p, draw: -1, shot: null, steady: false })),
  });
}
