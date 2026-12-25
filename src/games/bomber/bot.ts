import type { BotLevel, Rng } from "../types";
import { CELLS, COLS, ROWS, cellAt, fallRank } from "./arenas";
import {
  BURN_TICKS,
  DIRS,
  FUSE_TICKS,
  LIMITS,
  UNIT,
  blastArms,
  blastCells,
  cellOf,
  fallTick,
  stepOf,
  type Bomb,
  type BomberMove,
  type BomberView,
  type Dir,
  type Fighter,
  type ItemKind,
} from "./logic";

/**
 * Máy chơi: đoán ô nào sẽ cháy lúc nào, rồi chỉ đi những đường kịp tránh. Chỉ đặt bom khi chắc chắn
 * còn đường chạy. Mỗi lần nghĩ xong thì đi trọn một ô, nên không phải tính lại từng nhịp.
 */
type Skill = {
  /** Số nhịp chừa ra trước khi lửa tới. */
  margin: number;
  /** Tỉ lệ đứng ngẩn ra, để người mới có cửa thắng. */
  hesitate: number;
  hunt: number;
  /** Tính xem đối thủ còn đường chạy không trước khi đặt. */
  traps: boolean;
  /** Ngại ngõ cụt khi có đối thủ ở gần: vào đó là bị nhốt. */
  caution: number;
};
const SKILLS: Record<BotLevel, Skill> = {
  easy: { margin: 1, hesitate: 0.35, hunt: 4, traps: false, caution: 0 },
  medium: { margin: 2, hesitate: 0.28, hunt: 9, traps: false, caution: 2 },
  hard: { margin: 3, hesitate: 0, hunt: 22, traps: true, caution: 9 },
};

const ITEM_VALUE: Record<ItemKind, number> = {
  bombs: 26,
  fire: 24,
  speed: 22,
  kick: 16,
  shield: 34,
};
const REST_TICKS = 3;
const MAX_TICKS = 8;

/** Quãng một ô bị cháy: [bắt đầu, kết thúc]. `null` là không cháy. */
type Hazards = { burn: ([number, number] | null)[]; fall: number[]; solid: boolean[] };

function readHazards(view: BomberView, extra?: Bomb): Hazards {
  const burn = new Array<[number, number] | null>(CELLS).fill(null);
  const mark = (cell: number, from: number, to: number) => {
    const known = burn[cell];
    burn[cell] = known ? [Math.min(known[0], from), Math.max(known[1], to)] : [from, to];
  };
  for (const blast of view.blasts) {
    for (const cell of blastCells(blast)) mark(cell, view.tick, blast.at + BURN_TICKS);
  }

  const bombs = extra ? [...view.bombs, extra] : view.bombs;
  const spots = bombs.map((bomb) => ({
    cell: cellOf(bomb),
    fire: bomb.fire,
    at: Math.max(view.tick + 1, bomb.boomAt),
  }));
  // Cho nổ thử theo đúng thứ tự: quả trước phá thùng thì lửa quả sau đi xa hơn, và kéo nhau nổ sớm.
  const waiting = [...spots];
  let grid = view.grid;
  while (waiting.length > 0) {
    const at = Math.min(...waiting.map((spot) => spot.at));
    const burned = new Set<number>();
    for (let index = waiting.length - 1; index >= 0; index--) {
      const { cell, fire, at: due } = waiting[index]!;
      if (due !== at) continue;
      waiting.splice(index, 1);
      for (const hit of blastCells({ cell, arms: blastArms(grid, cell, fire) })) burned.add(hit);
    }
    for (const cell of burned) mark(cell, at, at + BURN_TICKS);
    grid = [...grid].map((tile, cell) => (tile === "x" && burned.has(cell) ? "." : tile)).join("");
    for (const spot of waiting) if (burned.has(spot.cell)) spot.at = Math.min(spot.at, at + 2);
  }

  const blocked = new Set(spots.map(({ cell }) => cell));
  return {
    burn,
    fall: Array.from({ length: CELLS }, (_, cell) => fallTick(view, cell)),
    solid: Array.from({ length: CELLS }, (_, cell) => view.grid[cell] !== "." || blocked.has(cell)),
  };
}

const distance = (a: number, b: number) =>
  Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));

type Reach = { arrive: number[]; from: number[] };

function neighbor(cell: number, dir: number): number | null {
  const [col, row] = [
    (cell % COLS) + DIRS[dir as Dir][0],
    Math.floor(cell / COLS) + DIRS[dir as Dir][1],
  ];
  return col < 0 || col >= COLS || row < 0 || row >= ROWS ? null : cellAt(col, row);
}

/** Đi tới được những ô nào, tới lúc nào, mà không bước vào lửa. */
function explore(
  hazards: Hazards,
  start: number,
  now: number,
  pace: number,
  margin: number,
): Reach {
  const arrive = new Array<number>(CELLS).fill(Infinity);
  const from = new Array<number>(CELLS).fill(-1);
  arrive[start] = now;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    const time = arrive[cell]! + pace;
    for (let dir = 0; dir < 4; dir++) {
      const next = neighbor(cell, dir);
      if (next === null || hazards.solid[next] || arrive[next] !== Infinity) continue;
      const burn = hazards.burn[next];
      if (burn && time + pace / 2 + margin >= burn[0] && time - pace / 2 <= burn[1]) continue;
      if (time + pace + margin >= hazards.fall[next]!) continue;
      arrive[next] = time;
      from[next] = cell;
      queue.push(next);
    }
  }
  return { arrive, from };
}

const isSafe = ({ burn, fall }: Hazards, cell: number, time: number) =>
  (burn[cell] === null || burn[cell]![1] < time) && fall[cell]! > time + 45;

/** Bước đầu tiên trên đường tới `target`. */
function firstStep({ from }: Reach, start: number, target: number): Dir | null {
  let cell = target;
  while (from[cell] !== start && from[cell] !== -1) cell = from[cell]!;
  const dir = [0, 1, 2, 3].find((candidate) => neighbor(start, candidate) === cell);
  return target === start || dir === undefined ? null : (dir as Dir);
}

/** Ô trú an toàn gần nhất; hết đường thì ô cháy muộn nhất. */
function shelter(hazards: Hazards, { arrive }: Reach): { cell: number; safe: boolean } {
  let best = { cell: -1, safe: false, score: -Infinity };
  arrive.forEach((time, cell) => {
    if (time === Infinity) return;
    const safe = isSafe(hazards, cell, time);
    const until = Math.min(hazards.burn[cell]?.[0] ?? Infinity, hazards.fall[cell]!);
    const score = safe ? 1e6 - time : until - time / 100;
    if (score > best.score) best = { cell, safe, score };
  });
  return best;
}

const wants = (player: Fighter, kind: ItemKind) =>
  kind === "kick" || kind === "shield" ? !player[kind] : player[kind] < LIMITS[kind];

export function chooseBomberMove(
  view: BomberView,
  seat: number,
  level: BotLevel,
  rng: Rng,
): BomberMove {
  const me = view.players[seat]!;
  const skill = SKILLS[level];
  const start = cellOf(me);
  const pace = Math.ceil(UNIT / stepOf(me));
  const move = (dir: Dir | null, bomb = false): BomberMove => {
    let ticks = REST_TICKS;
    if (dir !== null) {
      const [dx, dy] = DIRS[dir];
      const target = neighbor(start, dir)!;
      const alongTo = dx !== 0 ? (target % COLS) * UNIT : Math.floor(target / COLS) * UNIT;
      const [along, cross] = dx !== 0 ? [me.x, me.y] : [me.y, me.x];
      const off = Math.abs(cross - Math.round(cross / UNIT) * UNIT);
      const length = (alongTo - along) * (dx + dy) + off;
      ticks = Math.min(MAX_TICKS, Math.max(1, Math.ceil(length / stepOf(me))));
    }
    return { seq: me.ack, dir, bomb, ticks };
  };
  if (view.tick < 0) return move(null);

  const hazards = readHazards(view);
  const reach = explore(hazards, start, view.tick, pace, skill.margin);
  if (!isSafe(hazards, start, view.tick)) {
    if (rng() < skill.hesitate / 4) return move(null);
    return move(firstStep(reach, start, shelter(hazards, reach).cell));
  }
  if (rng() < skill.hesitate) return move(null);

  const rivals = view.players.flatMap((player, index) =>
    player.alive && index !== seat ? [{ player, cell: cellOf(player) }] : [],
  );
  const armed = view.bombs.filter(({ owner }) => owner === seat).length < me.bombs;
  const bombAt = (cell: number, time: number): Bomb => ({
    id: -1,
    owner: seat,
    x: (cell % COLS) * UNIT,
    y: Math.floor(cell / COLS) * UNIT,
    slide: null,
    fire: me.fire,
    boomAt: Math.round(time) + FUSE_TICKS,
  });

  const options = reach.arrive.flatMap((time, cell) => {
    if (time === Infinity || !isSafe(hazards, cell, time)) return [];
    const item = view.items.find((candidate) => candidate.cell === cell);
    let value = item && wants(me, item.kind) ? ITEM_VALUE[item.kind] : 0;
    // Đá sắp rơi thì vào giữa sân, chỗ đó rơi sau cùng.
    if (view.tick > view.shrinkAt - 200) value += fallRank(view.arena, cell) * 0.5;
    const exits = [0, 1, 2, 3].filter((dir) => {
      const next = neighbor(cell, dir);
      return next !== null && !hazards.solid[next];
    }).length;
    for (const { cell: rival } of rivals) {
      const gap = distance(rival, cell);
      value += Math.max(0, 8 - gap) * (skill.hunt / 14);
      if (gap <= 4 && exits <= 1) value -= skill.caution;
    }
    let harm = 0;
    if (armed) {
      const cells = blastCells({ cell, arms: blastArms(view.grid, cell, me.fire) });
      harm = cells.filter((hit) => view.grid[hit] === "x" && !hazards.burn[hit]).length * 11;
      harm += rivals.filter((rival) => cells.includes(rival.cell)).length * skill.hunt;
    }
    return [{ cell, time, harm, score: value + harm - (time - view.tick) * 0.9 + rng() * 2 }];
  });
  options.sort((a, b) => b.score - a.score);

  for (const { cell, time, harm } of options.slice(0, 6)) {
    if (harm > 0) {
      const planted = readHazards(view, bombAt(cell, time));
      const escape = explore(planted, cell, time, pace, skill.margin);
      const hide = shelter(planted, escape);
      if (!hide.safe) continue;
      if (cell === start) return move(firstStep(escape, start, hide.cell), true);
    }
    if (
      skill.traps &&
      armed &&
      cell !== start &&
      canTrap(view, seat, rivals, bombAt, start, pace)
    ) {
      const planted = readHazards(view, bombAt(start, view.tick));
      const escape = explore(planted, start, view.tick, pace, skill.margin);
      const hide = shelter(planted, escape);
      if (hide.safe) return move(firstStep(escape, start, hide.cell), true);
    }
    return move(firstStep(reach, start, cell));
  }
  return move(null);
}

/** Đặt ngay tại đây thì có ai hết đường chạy không. */
function canTrap(
  view: BomberView,
  seat: number,
  rivals: { player: Fighter; cell: number }[],
  bombAt: (cell: number, time: number) => Bomb,
  start: number,
  pace: number,
): boolean {
  const range = view.players[seat]!.fire + 1;
  const near = rivals.filter(({ cell }) => distance(cell, start) <= range);
  if (near.length === 0) return false;
  const planted = readHazards(view, bombAt(start, view.tick));
  return near.some(({ player, cell }) => {
    if (planted.burn[cell] === null) return false;
    const speed = Math.min(pace, Math.ceil(UNIT / stepOf(player)));
    return !shelter(planted, explore(planted, cell, view.tick, speed, 0)).safe;
  });
}
