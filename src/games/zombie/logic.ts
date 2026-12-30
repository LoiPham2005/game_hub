import type { Rng } from "../types";

export type Point = { x: number; z: number };
export const weapons = ["rifle", "shotgun", "rail"] as const;
export const actions = ["grenade", "wall", "upgrade", "switch"] as const;
export type Move = Point & { action?: (typeof actions)[number] };
export type Hero = Point & {
  hp: number;
  aim: number;
  kills: number;
  level: number;
  gun: number;
  cash: number;
  fire: number;
  wall: number;
  grenade: number;
  rescue: number;
  shield: number;
  swap: number;
};
export type Kind = "walker" | "runner" | "tank" | "spitter" | "boss";
export type Enemy = Point & {
  id: number;
  kind: Kind;
  hp: number;
  max: number;
  aim: number;
  attack: number;
  special: number;
};
type Zone = Point & { due: number; radius: number; boss: boolean };
type Effect = Point & {
  kind: "shot" | "blast" | "acid" | "kill" | "heal" | "build" | "smash" | "revive";
  seat: number;
};
export type Frame = {
  time: number;
  wave: number;
  waves: number;
  start: number;
  remaining: number;
  players: Hero[];
  foes: Enemy[];
  walls: (Point & { hp: number; owner: number; aim: number })[];
  zones: Zone[];
  kits: Point[];
  events: Effect[];
  places: number[] | null;
};
export type State = Frame & { inputs: (Move | null)[]; serial: number; spawn: number };
export const X = 12,
  Z = 9,
  PREP = 50,
  MAX_WAVE = 500;
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
export const cost = (p: Hero) => p.level * 30;
export const point = (p: Point) => ({ x: p.x, z: p.z });
export const nearest = <T extends Point>(p: Point, list: T[]) => {
  let best: T | undefined;
  for (const item of list) if (!best || distance(p, item) < distance(p, best)) best = item;
  return best;
};
// Sau đợt 5 súng đã gần tối đa. Tăng số lượng chậm hơn và giãn nhịp xuất hiện.
const count = (wave: number, n: number) =>
  Math.round((13 + Math.min(wave, 5) * 3 + Math.max(0, wave - 5) * 1.6) * (1 + (n - 1) * 0.69));
export function create(n: number, waves: number): State {
  const players = Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n,
      r = n === 1 ? 0 : 2;
    return {
      x: Math.sin(a) * r,
      z: Math.cos(a) * r,
      hp: 100,
      aim: a,
      kills: 0,
      level: 1,
      gun: 0,
      cash: 0,
      fire: 0,
      wall: 0,
      grenade: 0,
      rescue: 0,
      shield: 0,
      swap: 0,
    };
  });
  return {
    players,
    wave: 1,
    waves,
    time: 0,
    start: PREP,
    remaining: count(1, n),
    foes: [],
    walls: [],
    zones: [],
    events: [],
    kits: [],
    places: null,
    inputs: players.map(() => null),
    serial: 0,
    spawn: PREP,
  };
}
export function view(s: State): Frame {
  const { time, wave, waves, start, remaining, players, foes, walls, zones, kits, events, places } =
    s;
  return { time, wave, waves, start, remaining, players, foes, walls, zones, kits, events, places };
}
export function enqueue(s: State, seat: number, m: Move): State {
  if (s.places) return s;
  const inputs = s.inputs.slice(),
    action = m.action ?? inputs[seat]?.action;
  inputs[seat] = action ? { ...m, action } : m;
  return { ...s, inputs };
}
function spawn(s: State, rng: Rng) {
  const { time, wave, players } = s;
  const boss = wave % 5 === 0 && s.remaining === count(wave, players.length);
  const roll = rng();
  const kind: Kind = boss
    ? "boss"
    : wave >= 3 && roll < 0.14
      ? "spitter"
      : wave >= 2 && roll < 0.31
        ? "runner"
        : roll > 0.83
          ? "tank"
          : "walker";
  const max = Math.round(
    {
      boss: 620 + (players.length <= 4 ? 720 : 940) * (players.length - 1),
      runner: 33,
      walker: 52,
      tank: 120,
      spitter: 50,
    }[kind] *
      (1 + (Math.min(wave, 5) - 1) * 0.14 + Math.max(0, wave - 5) * 0.05),
  );
  const side = Math.floor(rng() * 4),
    offset = rng() * 2 - 1;
  const x = side < 2 ? (side ? X : -X) : offset * X,
    z = side >= 2 ? (side === 2 ? Z : -Z) : offset * Z;
  s.foes.push({
    x,
    z,
    id: ++s.serial,
    kind,
    max,
    hp: max,
    attack: time + 6,
    special: time + 20,
    aim: Math.atan2(-x, -z),
  });
  s.remaining--;
}
// Bắn trúng là tính sát thương ngay. Vệt đạn chỉ dùng để vẽ.
function fight(s: State, p: Hero, i: number, action: Move["action"]) {
  const { time, foes } = s;
  const target = nearest(
    p,
    foes.filter((e) => e.hp > 0),
  );
  if (target) p.aim = angle(p, target);
  const cue = (kind: Effect["kind"], at: Point) => s.events.push({ kind, seat: i, ...point(at) });
  if (action === "upgrade" && p.level < 5 && p.cash >= cost(p)) {
    p.cash -= cost(p);
    p.level++;
  }
  if (action === "switch" && p.swap <= time) {
    p.gun = (p.gun + 1) % 3;
    p.swap = time + 5;
  }
  if (action === "wall" && p.wall <= time) {
    const at = { x: p.x + Math.sin(p.aim) * 1.35, z: p.z + Math.cos(p.aim) * 1.35 };
    if (
      Math.abs(at.x) < X &&
      Math.abs(at.z) < Z &&
      s.walls.every((w) => w.owner === i || distance(w, at) > 1.4)
    ) {
      s.walls = s.walls.filter((w) => w.owner !== i);
      s.walls.push({ ...at, hp: 120, owner: i, aim: p.aim });
      p.wall = time + 130;
      cue("build", at);
    }
  }
  if (!target) return;
  if (action === "grenade" && p.grenade <= time) {
    const center = foes
      .filter((e) => e.hp > 0)
      .reduce(
        (best, e) =>
          foes.filter((a) => distance(a, e) < 3.2).length >
          foes.filter((a) => distance(a, best) < 3.2).length
            ? e
            : best,
        target,
      );
    for (const e of foes) if (distance(e, center) <= 3.2) e.hp -= 155;
    cue("blast", center);
    p.grenade = time + 105;
  }
  if (target.hp <= 0) return;
  const gun = weapons[p.gun]!;
  if (p.fire > time || distance(p, target) > { rifle: 9, shotgun: 5.6, rail: 15 }[gun]) return;
  p.fire = time + { rifle: 3, shotgun: 7, rail: 10 }[gun];
  for (const e of foes) {
    const d = distance(p, e),
      cos = Math.cos(angle(p, e) - p.aim);
    if (
      e === target ||
      (gun === "shotgun" && d <= 5.6 && cos > 0.76) ||
      (gun === "rail" && cos > 0 && d * Math.sqrt(Math.max(0, 1 - cos * cos)) < 0.82)
    ) {
      e.hp -= { rifle: 23, shotgun: 57, rail: 84 }[gun] * (1 + (p.level - 1) * 0.3);
      cue("shot", e);
    }
  }
}
function hurt(p: Hero, amount: number, time: number) {
  if (p.shield > time || p.hp <= 0) return;
  p.hp = Math.max(0, p.hp - amount);
  p.shield = time + 4;
}
function chase(s: State, e: Enemy, alive: Hero[]) {
  const { time } = s,
    target = nearest(e, alive);
  if (!target) return;
  const boss = e.kind === "boss",
    d = distance(e, target);
  e.aim = angle(e, target);
  if ((boss || e.kind === "spitter") && time >= e.special) {
    const victims = boss ? alive : [target];
    for (const p of victims)
      s.zones.push({ ...point(p), due: time + (boss ? 15 : 12), radius: boss ? 2.75 : 1.8, boss });
    e.special = time + (boss ? 34 : 42);
  }
  const wall = nearest(
    e,
    s.walls.filter((w) => w.hp > 0),
  );
  if (wall && distance(wall, e) < 1.45) {
    if (time >= e.attack) {
      wall.hp -= boss ? 60 : 18;
      e.attack = time + 9;
    }
    return;
  }
  if (d < (boss ? 1.65 : 1)) {
    if (time >= e.attack) {
      hurt(target, boss ? 30 : e.kind === "tank" ? 22 : 13, time);
      e.attack = time + 10;
    }
    return;
  }
  if (e.kind === "spitter" && d < 6) return;
  const speed =
    { walker: 0.16, runner: 0.37, tank: 0.125, spitter: 0.17, boss: 0.24 }[e.kind] *
    (1 + Math.min(6, s.wave) * 0.045);
  e.x += Math.sin(e.aim) * speed;
  e.z += Math.cos(e.aim) * speed;
}
export function tick(state: State, rng: Rng): State {
  if (state.places) return state.events.length ? { ...state, events: [] } : state;
  const s: State = {
    ...state,
    time: state.time + 1,
    players: state.players.map((p) => ({ ...p })),
    foes: state.foes.map((e) => ({ ...e })),
    walls: state.walls.map((w) => ({ ...w })),
    kits: state.kits.slice(),
    zones: state.zones.slice(),
    events: [],
    inputs: state.inputs.map(() => null),
  };
  const { players, time, wave } = s;
  if (time >= s.spawn && s.remaining > 0 && s.foes.length < 44) {
    const group = Math.min(s.remaining, Math.ceil(players.length / 2), 44 - s.foes.length);
    for (let j = 0; j < group; j++) spawn(s, rng);
    const duration = 175 + Math.max(0, wave - 5) * (players.length <= 4 ? 16 : 9);
    s.spawn = time + Math.max(2, Math.floor((duration * group) / count(wave, players.length)));
  }
  for (const [i, p] of players.entries()) {
    if (!p.hp) continue;
    const m = state.inputs[i];
    if (m) {
      const scale = 0.43 / Math.max(1, Math.hypot(m.x, m.z));
      p.x = Math.max(-X, Math.min(X, p.x + m.x * scale));
      p.z = Math.max(-Z, Math.min(Z, p.z + m.z * scale));
      if (m.x || m.z) p.aim = Math.atan2(m.x, m.z);
    }
    const kit = s.kits.findIndex((k) => distance(k, p) < 1);
    if (kit >= 0 && p.hp < 100) {
      s.kits.splice(kit, 1);
      p.hp = Math.min(100, p.hp + 35);
      s.events.push({ ...point(p), kind: "heal", seat: i });
    }
    fight(s, p, i, m?.action);
    s.foes = s.foes.filter((e) => {
      if (e.hp > 0) return true;
      p.kills++;
      s.events.push({ ...point(e), kind: "kill", seat: i });
      if (s.kits.length < 5 && rng() < 0.09) s.kits.push(point(e));
      for (const hero of players) hero.cash += Math.max(1, Math.ceil(4 / players.length));
      return false;
    });
  }
  const alive = players.filter((p) => p.hp > 0);
  for (const e of s.foes) chase(s, e, alive);
  // Tách đám đông để từng con còn nhìn thấy được khi áp sát.
  for (const [i, a] of s.foes.entries())
    for (let j = 0; j < i; j++) {
      const b = s.foes[j]!,
        d = distance(a, b);
      if (d > 0.84 || d === 0) continue;
      const push = ((0.84 - d) * 0.32) / d,
        dx = (a.x - b.x) * push,
        dz = (a.z - b.z) * push;
      a.x = Math.max(-X, Math.min(X, a.x + dx));
      a.z = Math.max(-Z, Math.min(Z, a.z + dz));
      b.x = Math.max(-X, Math.min(X, b.x - dx));
      b.z = Math.max(-Z, Math.min(Z, b.z - dz));
    }
  s.walls = s.walls.filter((w) => w.hp > 0);
  s.zones = s.zones.filter((zone) => {
    if (zone.due > time) return true;
    for (const p of players)
      if (distance(zone, p) < zone.radius) hurt(p, zone.boss ? 38 : 24, time);
    s.events.push({ ...point(zone), kind: zone.boss ? "smash" : "acid", seat: -1 });
    return false;
  });
  for (const [i, p] of players.entries()) {
    if (p.hp) continue;
    p.rescue = players.some((a) => a.hp && distance(a, p) < 1.9) ? p.rescue + 1 : 0;
    if (p.rescue >= 15) {
      p.hp = 55;
      p.rescue = 0;
      p.shield = time + 20;
      s.events.push({ ...point(p), kind: "revive", seat: i });
    }
  }
  if (!players.some((p) => p.hp) || time - s.start >= MAX_WAVE) s.places = players.map(() => 2);
  else if (!s.remaining && !s.foes.length) {
    if (wave === s.waves) s.places = players.map(() => 1);
    else {
      s.wave++;
      s.start = s.spawn = time + PREP;
      s.remaining = count(s.wave, players.length);
      s.zones = [];
      for (const p of players) {
        p.hp = Math.min(100, Math.max(40, p.hp + 18));
        p.rescue = 0;
        p.cash += 10;
      }
    }
  }
  return s;
}
