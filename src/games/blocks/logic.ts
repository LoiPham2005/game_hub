import { advance, rank, start, type Match } from "../contest";
import { randomInt, shuffle } from "../rng";
import type { Rng } from "../types";
export const WIDTH = 9,
  HEIGHT = 17,
  EMPTY = ".".repeat(WIDTH);
export const actions = [
  "left",
  "right",
  "down",
  "turn",
  "back",
  "drop",
  "hold",
  "guard",
  "idle",
] as const;
export type Move = { action: (typeof actions)[number] };
type Cell = [number, number];
const gems = [
  "11",
  "11/1.",
  "111",
  "11/11",
  "111/.1.",
  ".11/11.",
  "1111/1...",
  ".1./111/.1.",
  "1.1/111",
];
export const bag = gems.map((_, i) => String(i + 1));
export function rotations(form: string) {
  let cells: Cell[] = form
    .split("/")
    .flatMap((row, y) => [...row].flatMap((v, x): Cell[] => (v === "1" ? [[x, y]] : [])));
  return Array.from({ length: 4 }, () => {
    const prev = cells,
      max = Math.max(...cells.map((c) => c[1]));
    cells = cells.map(([x, y]) => [max - y, x]);
    return prev;
  });
}
const shapes = gems.map(rotations);
export type Piece = { kind: string; x: number; y: number; r: number };
export const shape = (p: Piece) => shapes[Number(p.kind) - 1]![p.r]!;
export const width = (p: Piece) => 1 + Math.max(...shape(p).map(([x]) => x));
export type Well = Piece & {
  rows: string[];
  held: string;
  swapped: boolean;
  next: string;
  index: number;
  fall: number;
  lock: number;
  pending: number;
  grace: number;
  energy: number;
  combo: number;
  lines: number;
  score: number;
  out: boolean;
  cleared: number[];
  flash: number;
  attack: number;
  shields: number;
  landed: number;
};
export type Frame = {
  time: number;
  end: number;
  fast: boolean;
  players: Well[];
  places: number[] | null;
};
export type State = Match<Frame, Move> & { stock: string };
export function spawn(kind: string): Piece {
  const p = { kind, x: 0, y: 0, r: 0 };
  return { ...p, x: Math.floor((WIDTH - width(p)) / 2) };
}
export function create(fast: boolean, rng: Rng): State {
  const stock = shuffle(bag, rng).join("");
  const players = Array.from({ length: 2 }, (): Well => ({
    ...spawn(stock[0]!),
    rows: Array.from({ length: HEIGHT }, () => EMPTY),
    held: "",
    swapped: false,
    next: stock.slice(1, 4),
    index: 1,
    fall: 0,
    lock: 0,
    pending: 0,
    grace: 0,
    energy: 2,
    combo: 0,
    lines: 0,
    score: 0,
    out: false,
    cleared: [],
    flash: -60,
    attack: 0,
    shields: 0,
    landed: -60,
  }));
  return {
    ...start<Frame, Move>({ time: -60, end: fast ? 1800 : 3000, fast, players, places: null }),
    stock,
  };
}
export function fits(rows: string[], p: Piece) {
  return shape(p).every(([x, y]) => rows[p.y + y]?.[p.x + x] === ".");
}
export function ghost(rows: string[], p: Piece) {
  let y = p.y;
  while (fits(rows, { ...p, y: y + 1 })) y++;
  return y;
}
export function place(rows: string[], p: Piece) {
  const next = rows.slice();
  for (const [dx, dy] of shape(p)) {
    const y = p.y + dy,
      x = p.x + dx,
      row = next[y]!;
    next[y] = row.slice(0, x) + p.kind + row.slice(x + 1);
  }
  const cleared = next.flatMap((row, y) => (row.includes(".") ? [] : [y]));
  return {
    rows: [...cleared.map(() => EMPTY), ...next.filter((row) => row.includes("."))],
    cleared,
  };
}
export function interval(f: Frame) {
  return Math.max(3, (f.fast ? 10 : 16) - Math.floor(f.time / (f.fast ? 220 : 200)));
}
// Xử lý từng giếng trước khi gửi đá sang bên kia để hai bên có thể phản đòn cùng nhịp.
function step(f: Frame, w: Well, m: Move | undefined, stock: string, rng: Rng) {
  const p = { ...w, attack: 0 },
    a = m?.action;
  const next = () => {
    const kind = stock[p.index++]!;
    p.next = stock.slice(p.index, p.index + 3);
    return spawn(kind);
  };
  if (a === "guard" && p.energy >= 3 && p.pending) {
    p.pending = Math.max(0, p.pending - 3);
    p.energy -= 3;
    p.shields++;
  }
  if (a === "hold" && !p.swapped) {
    const fresh = p.held ? spawn(p.held) : next();
    p.held = p.kind;
    p.swapped = true;
    p.lock = p.fall = 0;
    Object.assign(p, fresh);
    p.out = !fits(p.rows, p);
    return p;
  }
  if (a === "turn" || a === "back") {
    for (const kick of [0, -1, 1, -2, 2]) {
      const rot = { ...p, r: (p.r + (a === "turn" ? 1 : 3)) % 4, x: p.x + kick };
      if (fits(p.rows, rot)) {
        p.r = rot.r;
        p.x = rot.x;
        break;
      }
    }
  }
  if (a === "left" || a === "right") {
    const x = p.x + (a === "left" ? -1 : 1);
    if (fits(p.rows, { ...p, x })) p.x = x;
  }
  if (a === "drop") p.y = ghost(p.rows, p);
  else {
    p.fall++;
    if (fits(p.rows, { ...p, y: p.y + 1 })) {
      p.lock = 0;
      if (a === "down" || p.fall >= interval(f)) {
        p.y++;
        p.fall = 0;
      }
      return p;
    }
    if (++p.lock < 9) return p;
  }
  const { rows, cleared } = place(p.rows, p),
    n = cleared.length;
  p.rows = rows;
  p.landed = f.time + 1;
  p.swapped = false;
  p.fall = p.lock = 0;
  p.combo = n ? p.combo + 1 : 0;
  p.lines += n;
  p.score += 5 + 100 * n * n + Math.max(0, p.combo - 1) * 50;
  if (n) {
    p.energy = Math.min(6, p.energy + n);
    p.cleared = cleared;
    p.flash = f.time + 1;
    const force = n + Math.floor(n / 2) + (p.combo >= 2 ? 1 : 0);
    p.attack = Math.max(0, force - p.pending);
    p.pending = Math.max(0, p.pending - force);
  }
  if (p.pending && --p.grace <= 0) {
    const hole = randomInt(rng, WIDTH);
    for (let j = 0; j < p.pending; j++) {
      if (p.rows.shift() !== EMPTY) p.out = true;
      p.rows.push("#".repeat(hole) + "." + "#".repeat(WIDTH - hole - 1));
    }
    p.pending = 0;
  }
  Object.assign(p, next());
  p.out ||= !fits(p.rows, p);
  return p;
}
export function tick(s: State, rng: Rng): State {
  const f = s.frame;
  if (f.places) return s;
  const time = f.time + 1;
  if (time <= 0) return { ...s, frame: { ...f, time } };
  let stock = s.stock;
  if (f.players.some((p) => p.index + 4 > stock.length)) stock += shuffle(bag, rng).join("");
  const players = f.players.map((p, i) => step(f, p, s.inputs[i]![0], stock, rng));
  const cancel = Math.min(players[0]!.attack, players[1]!.attack);
  players.forEach((p, i) => {
    const incoming = players[1 - i]!.attack - cancel;
    if (incoming > 0) {
      if (!p.pending) p.grace = 2;
      p.pending = Math.min(6, p.pending + incoming);
    }
  });
  const places =
    players[0]!.out !== players[1]!.out
      ? players.map((p) => (p.out ? 2 : 1))
      : time >= f.end || players[0]!.out
        ? rank(players)
        : null;
  return { ...advance(s, { ...f, time, players, places }), stock };
}
