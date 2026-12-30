import { shuffle, randomInt } from "../rng";
import type { Rng } from "../types";

export const W = 15,
  H = 11,
  SIZE = W * H,
  PREP = 120,
  END = PREP + 900;
export const forms = ["pot", "crate", "melon", "barrel", "chair", "pumpkin"] as const;
export const x = (i: number) => i % W,
  z = (i: number) => Math.floor(i / W);
export const distance = (a: number, b: number) => Math.abs(x(a) - x(b)) + Math.abs(z(a) - z(b));
export const cells = Array.from({ length: SIZE }, (_, i) => i);
export const walls = cells.filter((i) => [3, 7, 11].includes(x(i)) && [2, 3, 7, 8].includes(z(i)));
export const directions = [1, -1, W, -W];
export const valid = (a: number, b: number) =>
  b >= 0 && b < SIZE && distance(a, b) === 1 && !walls.includes(b);
export type Move = { target?: number; dir?: number; action?: "main" | "skill" };
type Player = {
  at: number;
  hunter: boolean;
  out: boolean;
  form: number;
  ready: number;
  skill: number;
  ghost: number;
  next: number;
  goal: number;
  decoy: number;
  input: Move;
};
type Signal = {
  at: number;
  until: number;
  kind: "hit" | "miss" | "ping" | "scan" | "cold" | "hot" | "smoke";
  seat: number;
};
export type State = {
  time: number;
  players: Player[];
  objects: number[];
  fakes: number[];
  checked: number[];
  signals: Signal[];
  places: number[] | null;
};
export function create(playerCount: number, start: number, rng: Rng): State {
  const spots = shuffle(
    cells.filter((i) => !walls.includes(i) && distance(i, 82) > 1),
    rng,
  );
  const objects = cells.map(() => 0);
  // Mỗi ô trống đều phải tới được từ giữa chợ.
  let count = 0;
  for (const i of [...spots]) {
    objects[i] = 1;
    const seen = new Set([82]);
    for (const a of seen)
      for (const d of directions) if (valid(a, a + d) && !objects[a + d]) seen.add(a + d);
    if (seen.size !== SIZE - walls.length - count - 1) {
      objects[i] = 0;
      continue;
    }
    spots.splice(spots.indexOf(i), 1);
    objects[i] = randomInt(rng, forms.length) + 1;
    if (++count === 42) break;
  }
  const players = Array.from({ length: playerCount }, (_, seat) => {
    const order = (seat - start - 1 + playerCount) % playerCount;
    const hunter = order < Math.ceil(playerCount / 3);
    return {
      at: hunter ? [82, 81, 83, 67][order]! : spots.pop()!,
      hunter,
      out: false,
      form: 1 + randomInt(rng, forms.length),
      ready: 0,
      skill: 0,
      ghost: 0,
      next: 0,
      goal: -1,
      decoy: -1,
      input: {},
    };
  });
  return {
    time: 0,
    fakes: cells.map(() => 0),
    checked: cells.map(() => 0),
    players,
    objects,
    signals: [],
    places: null,
  };
}

// Không gửi danh sách đạo cụ gốc, ghế hay thứ tự của người trốn trong lớp đồ vật.
export function view(s: State, seat: number | null) {
  const p = seat === null ? null : s.players[seat]!;
  const blind = s.time < PREP && !s.places && (!p || p.hunter);
  const board = blind ? [] : s.objects.slice();
  const hunters: number[] = [];
  const allies: number[] = [];
  let left = 0;
  for (const a of s.players) {
    if (a.hunter) {
      hunters.push(a.at);
      continue;
    }
    if (a.out) continue;
    left++;
    if (!blind && (a.ghost <= s.time || (p && !p.hunter) || s.places)) board[a.at] = a.form;
    if ((p && !p.hunter) || s.places) allies.push(a.at);
  }
  const me = p
    ? {
        at: p.at,
        hunter: p.hunter,
        out: p.out,
        form: p.form,
        ready: p.ready,
        skill: p.skill,
        ghost: p.ghost,
        goal: p.goal,
      }
    : null;
  return {
    checked: cells.filter((i) => s.checked[i]! > s.time),
    time: s.time,
    me,
    board,
    hunters,
    allies,
    left,
    signals: blind ? [] : s.signals,
    places: s.places,
  };
}
export type Frame = ReturnType<typeof view>;

// Tìm đường theo ô. Đích là vật cản thì dừng ở ô trống gần nhất.
export function step(at: number, goal: number, blocked: (i: number) => boolean) {
  const queue = [at],
    first = new Map([[at, at]]);
  let best = at;
  for (const a of queue) {
    if (distance(a, goal) < distance(best, goal)) best = a;
    if ((distance(best, goal) <= 1 && blocked(goal)) || best === goal) break;
    for (const d of directions) {
      const b = a + d;
      if (!valid(a, b) || first.has(b) || blocked(b)) continue;
      first.set(b, a === at ? b : first.get(a)!);
      queue.push(b);
    }
  }
  return first.get(best)!;
}
export function enqueue(s: State, seat: number, m: Move) {
  if (s.places) return s;
  const players = s.players.slice(),
    p = players[seat]!;
  players[seat] = { ...p, input: { ...p.input, ...m } };
  return { ...s, players };
}
export function tick(s: State): State {
  if (s.places) return s;
  const time = s.time + 1,
    players = s.players.map((p) => ({ ...p })),
    objects = s.objects.slice(),
    fakes = s.fakes.slice(),
    checked = s.checked.slice();
  const signals = s.signals.filter((e) => e.until > time);
  const emit = (kind: Signal["kind"], at: number, seat: number, duration = 10) =>
    signals.push({ kind, at, seat, until: time + duration });
  for (const i of cells) if (fakes[i] === time) objects[i] = 0;
  const hidden = () => players.filter((p) => !p.hunter && !p.out);
  for (const [seat, p] of players.entries()) {
    const { dir, target, action } = p.input;
    p.input = {};
    if (p.out || (p.hunter && time <= PREP)) continue;
    if (target !== undefined) p.goal = target;
    if (dir !== undefined) p.goal = -1;
    const from = p.at;
    if (p.next <= time && (dir || p.goal >= 0)) {
      const blocked = (i: number) => !!objects[i] || players.some((a) => !a.out && a.at === i);
      const b = dir ? p.at + dir : step(p.at, p.goal, blocked);
      if (valid(p.at, b) && !blocked(b)) {
        p.at = b;
        p.next = time + (p.hunter || p.ghost > time ? 2 : 3);
      } else if (!dir) p.goal = -1;
      if (p.at === p.goal) p.goal = -1;
    }
    if (from !== p.at && p.decoy === from) {
      objects[from] = p.form;
      fakes[from] = time + 70;
      p.decoy = -1;
    }
    if (p.ghost <= time) p.decoy = -1;
    if (action === "skill" && time >= p.skill) {
      if (p.hunter) {
        const nearest = Math.min(...hidden().map((a) => distance(a.at, p.at)));
        emit(nearest <= 3 ? "hot" : nearest <= 6 ? "scan" : "cold", p.at, seat, 18);
        p.skill = time + 120;
      } else if (time > PREP) {
        // Bóng giả ở lại tại chỗ khi người trốn chạy đi.
        if (from === p.at) p.decoy = p.at;
        else {
          objects[from] = p.form;
          fakes[from] = time + 70;
        }
        p.ghost = time + 24;
        p.skill = time + 280;
        emit("smoke", from, seat);
      }
    }
    if (action === "main" && time >= p.ready) {
      if (!p.hunter) {
        p.form = (p.form % forms.length) + 1;
        p.ready = time + 5;
        continue;
      }
      const targets = hidden().filter((a) => distance(p.at, a.at) <= 1 && a.ghost <= time);
      for (const a of targets) {
        a.out = true;
        emit("hit", a.at, seat, 15);
      }
      for (const d of directions) {
        const i = p.at + d;
        if (valid(p.at, i)) checked[i] = time + 520;
      }
      if (!targets.length) emit("miss", p.at, seat);
      p.ready = time + (targets.length ? 6 : Math.max(15, 36 - players.length * 2));
    }
  }
  if (time > PREP && (time - PREP) % 200 === 0) {
    for (const a of hidden()) {
      const center = Math.floor(x(a.at) / 5) * 5 + 2 + W * (Math.floor(z(a.at) / 4) * 4 + 1);
      emit("ping", center, -1, 30);
    }
  }
  const won = !hidden().length;
  const places = won || time >= END ? players.map((p) => (p.hunter === won ? 1 : 2)) : null;
  return { players, fakes, checked, objects, signals, time, places };
}
