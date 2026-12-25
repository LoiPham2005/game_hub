import { randomInt, shuffle } from "../rng";
import type { Rng } from "../types";
import {
  CELLS,
  COLS,
  FALL_ORDER,
  SPAWNS,
  cellAt,
  fallRank,
  inside,
  isSpawnArea,
  layoutOf,
  type ArenaId,
} from "./arenas";

/**
 * Luật đặt bom, chạy theo nhịp cố định. Trình duyệt dùng lại `walk` để nhân vật của mình chạy ngay
 * khi bấm, nên phần đi lại chỉ dùng số nguyên và không phụ thuộc đồng hồ.
 */
export const TICK_MS = 50;
/** Một ô dài chừng này đơn vị. */
export const UNIT = 100;
/** Đếm ngược trước ván; `tick` âm là chưa được đi. */
export const COUNTDOWN_TICKS = 70;
export const FUSE_TICKS = 50;
export const BURN_TICKS = 9;
const CHAIN_TICKS = 2;
const SAFE_TICKS = 32;
/** Sau ngần này thì đá bắt đầu rơi, sân thu hẹp dần tới hết. */
export const SHRINK_TICKS = 2_400;
export const FALL_EVERY = 6;
/** Còn ngần này ô thì đá nghỉ một lúc, để hai người cuối phân thắng bại chứ không cùng bị đè. */
const LAST_STAND_CELLS = 21;
const LAST_STAND_TICKS = 300;
/** Trong lúc đó bom rơi từ trời xuống, ngày càng dày. */
const RAIN = { every: 16, fuse: 36, fire: 2 } as const;
export const SKY = -1;
const HURRY_TICKS = 30;
/** Chia hết `UNIT` để bom trượt luôn dừng đúng giữa ô. */
const SLIDE_SPEED = 50;
const QUEUE_MAX = 10;
const CRATE_CHANCE = 0.8;
const ITEM_CHANCE = 0.45;

export const LIMITS = { bombs: 6, fire: 7, speed: 5 } as const;
const START = { bombs: 1, fire: 2, speed: 0 } as const;

export type Dir = 0 | 1 | 2 | 3;
/** Lên, phải, xuống, trái. */
export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export const ITEM_KINDS = ["bombs", "fire", "speed", "kick", "shield"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
const ITEM_WEIGHTS: Record<ItemKind, number> = {
  bombs: 30,
  fire: 30,
  speed: 22,
  kick: 8,
  shield: 10,
};

/** Lệnh cho một nhịp. `seq` để trình duyệt biết server đã chạy tới lệnh nào. */
export type BomberMove = {
  seq: number;
  dir: Dir | null;
  bomb: boolean;
  /** Lặp lại mấy nhịp; máy dùng để khỏi phải nghĩ từng nhịp. */
  ticks: number;
};

export type Fighter = {
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  alive: boolean;
  bombs: number;
  fire: number;
  speed: number;
  kick: boolean;
  shield: boolean;
  /** Bất tử tới nhịp này (vừa vỡ khiên). */
  safeUntil: number;
  ack: number;
  kills: number;
  diedAt: number | null;
  /** Ghế đã hạ mình; `null` là bị đá đè hoặc trúng bom từ trời. */
  killer: number | null;
};
export type Bomb = {
  id: number;
  /** Ghế đã đặt, hoặc `SKY`. */
  owner: number;
  x: number;
  y: number;
  slide: Dir | null;
  fire: number;
  boomAt: number;
};
export type Blast = {
  id: number;
  owner: number;
  cell: number;
  /** Lửa vươn mấy ô về mỗi hướng trong `DIRS`. */
  arms: [number, number, number, number];
  at: number;
};
export type Item = { cell: number; kind: ItemKind; at: number };

export type BomberState = {
  arena: ArenaId;
  tick: number;
  /** Mỗi ô một ký tự: `.` trống, `#` tường, `x` thùng. */
  grid: string;
  players: (Fighter & { queue: BomberMove[] })[];
  bombs: Bomb[];
  blasts: Blast[];
  items: Item[];
  shrinkAt: number;
  overAt: number | null;
  nextId: number;
};
export type BomberView = Omit<BomberState, "players" | "nextId"> & { players: Fighter[] };

export const stepOf = ({ speed }: Pick<Fighter, "speed">) => 20 + speed * 3;
export const cellOf = ({ x, y }: { x: number; y: number }) =>
  cellAt(Math.round(x / UNIT), Math.round(y / UNIT));
/** Nhịp mà ô này bị đá đè. */
export function fallTick(
  { arena, shrinkAt }: Pick<BomberState, "arena" | "shrinkAt">,
  cell: number,
) {
  const rank = fallRank(arena, cell);
  const rest = rank >= FALL_ORDER[arena].length - LAST_STAND_CELLS ? LAST_STAND_TICKS : 0;
  return shrinkAt + rank * FALL_EVERY + rest;
}

/** Nhịp bom bắt đầu rơi từ trời: lúc đá nghỉ, chỉ còn góc cuối cùng. */
export const rainTick = (state: Pick<BomberState, "arena" | "shrinkAt">) =>
  fallTick(state, FALL_ORDER[state.arena].at(-LAST_STAND_CELLS)!) - LAST_STAND_TICKS;

export function createBomberState(
  playerCount: number,
  arena: ArenaId,
  startSeat: number,
  rng: Rng,
): BomberState {
  const grid = [...layoutOf(arena)]
    .map((tile, cell) => (tile === "." && !isSpawnArea(cell) && rng() < CRATE_CHANCE ? "x" : tile))
    .join("");
  return {
    arena,
    tick: -COUNTDOWN_TICKS,
    grid,
    players: Array.from({ length: playerCount }, (_, seat) => {
      const [col, row] = SPAWNS[(seat + startSeat) % playerCount]!;
      return {
        x: col * UNIT,
        y: row * UNIT,
        dir: 2,
        moving: false,
        alive: true,
        ...START,
        kick: false,
        shield: false,
        safeUntil: 0,
        ack: 0,
        kills: 0,
        diedAt: null,
        killer: null,
        queue: [],
      };
    }),
    bombs: [],
    blasts: [],
    items: [],
    shrinkAt: SHRINK_TICKS,
    overAt: null,
    nextId: 1,
  };
}

// --- Đi lại ---------------------------------------------------------------------

type Solid = (col: number, row: number) => boolean;

export function solidFor({
  grid,
  bombs,
}: {
  grid: string;
  bombs: readonly { x: number; y: number }[];
}): Solid {
  const blocked = new Set(bombs.map(cellOf));
  return (col, row) =>
    !inside(col, row) || grid[cellAt(col, row)] !== "." || blocked.has(cellAt(col, row));
}

/**
 * Đi một nhịp. Nhân vật luôn bám hàng hoặc cột: đang lệch thì tự lách vào giữa rồi mới rẽ, nên không
 * phải canh đúng từng điểm ảnh. Ô đang đứng không bao giờ chặn mình (vừa đặt bom dưới chân).
 */
export function walk(
  { x, y }: { x: number; y: number },
  dir: Dir,
  distance: number,
  solid: Solid,
): { x: number; y: number } {
  const [dx, dy] = DIRS[dir];
  const horizontal = dx !== 0;
  const sign = dx + dy;
  let along = horizontal ? x : y;
  let cross = horizontal ? y : x;
  const cell = Math.round(along / UNIT);
  const lane = Math.round(cross / UNIT);
  const isOpen = (a: number, b: number) => (horizontal ? !solid(a, b) : !solid(b, a));

  const off = cross - lane * UNIT;
  const toCenter = (cell * UNIT - along) * sign;
  if (isOpen(cell + sign, lane)) {
    const shift = Math.min(distance, Math.abs(off));
    cross -= Math.sign(off) * shift;
    along += sign * (distance - shift);
  } else if (toCenter > 0) {
    along += sign * Math.min(distance, toCenter);
  } else if (Math.abs(off) >= 12) {
    // Trước mặt vướng nhưng đang lệch sang hàng bên cạnh, mà hàng đó thông: lách qua góc.
    const side = lane + Math.sign(off);
    if (isOpen(cell, side) && isOpen(cell + sign, side)) cross += Math.sign(off) * distance;
  }
  return horizontal ? { x: along, y: cross } : { x: cross, y: along };
}

/** Ghi nhận lệnh của một người; tới nhịp sau mới chạy. */
export function enqueue(state: BomberState, seat: number, move: BomberMove): BomberState {
  const players = state.players.map((player, index) =>
    index === seat && player.alive
      ? { ...player, queue: [...player.queue, move].slice(-QUEUE_MAX) }
      : player,
  );
  return { ...state, players };
}

// --- Bom và lửa -------------------------------------------------------------------

/** Lửa vươn tới đâu: dừng trước tường, dừng ngay tại thùng đầu tiên. */
export function blastArms(grid: string, cell: number, fire: number): Blast["arms"] {
  const [col, row] = [cell % COLS, Math.floor(cell / COLS)];
  return DIRS.map(([dx, dy]) => {
    for (let reach = 1; reach <= fire; reach++) {
      const [x, y] = [col + dx * reach, row + dy * reach];
      if (!inside(x, y) || grid[cellAt(x, y)] === "#") return reach - 1;
      if (grid[cellAt(x, y)] === "x") return reach;
    }
    return fire;
  }) as Blast["arms"];
}

export function blastCells({ cell, arms }: Pick<Blast, "cell" | "arms">): number[] {
  const cells = [cell];
  arms.forEach((length, dir) => {
    const [dx, dy] = DIRS[dir as Dir];
    for (let reach = 1; reach <= length; reach++) cells.push(cell + reach * (dy * COLS + dx));
  });
  return cells;
}

function rollItem(rng: Rng): ItemKind {
  let left = rng() * Object.values(ITEM_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
  return ITEM_KINDS.find((kind) => (left -= ITEM_WEIGHTS[kind]) < 0) ?? "fire";
}

function collect(player: Fighter, kind: ItemKind): void {
  if (kind === "kick" || kind === "shield") player[kind] = true;
  else player[kind] = Math.min(LIMITS[kind], player[kind] + 1);
}

// --- Một nhịp ---------------------------------------------------------------------

export function tickBomber(previous: BomberState, rng: Rng): BomberState {
  const now = previous.tick + 1;
  const state: BomberState = {
    ...previous,
    tick: now,
    players: previous.players.map((player) => ({
      ...player,
      queue: [...player.queue],
      moving: false,
    })),
    bombs: previous.bombs.map((bomb) => ({ ...bomb })),
    blasts: previous.blasts.filter(({ at }) => now < at + BURN_TICKS),
    items: [...previous.items],
  };
  state.players.forEach((_, seat) => runCommands(state, seat));
  if (now <= 0) return state;

  rainBombs(state, rng);
  slideBombs(state);
  explode(state, rng);
  const fallen = dropBlock(state);
  pickItems(state);
  if (state.overAt === null) {
    hurt(state, fallen, rng);
    if (state.players.filter(({ alive }) => alive).length <= 1) state.overAt = now;
  }
  return state;
}

function runCommands(state: BomberState, seat: number): void {
  const player = state.players[seat]!;
  if (!player.alive) {
    player.queue = [];
    return;
  }
  // Mạng dồn cục thì chạy bù hai lệnh một nhịp; không bao giờ hơn, nên gửi dồn cũng không đi nhanh.
  const runs = player.queue.length > 3 ? 2 : 1;
  for (let run = 0; run < runs; run++) {
    const command = player.queue[0];
    if (!command) return;
    player.ack = command.seq;
    if (command.ticks > 1) player.queue[0] = { ...command, ticks: command.ticks - 1, bomb: false };
    else player.queue.shift();
    if (state.tick <= 0) continue;
    if (command.bomb) placeBomb(state, seat);
    if (command.dir !== null) movePlayer(state, player, command.dir);
  }
}

function placeBomb(state: BomberState, seat: number): void {
  const player = state.players[seat]!;
  const cell = cellOf(player);
  const active = state.bombs.filter(({ owner }) => owner === seat).length;
  if (active >= player.bombs || state.bombs.some((bomb) => cellOf(bomb) === cell)) return;
  state.bombs.push({
    id: state.nextId++,
    owner: seat,
    x: (cell % COLS) * UNIT,
    y: Math.floor(cell / COLS) * UNIT,
    slide: null,
    fire: player.fire,
    boomAt: state.tick + FUSE_TICKS,
  });
}

function movePlayer(state: BomberState, player: Fighter, dir: Dir): void {
  const next = walk(player, dir, stepOf(player), solidFor(state));
  player.dir = dir;
  player.moving = true;
  if (next.x !== player.x || next.y !== player.y) {
    Object.assign(player, next);
    return;
  }
  if (!player.kick) return;
  const ahead = cellOf(player) + DIRS[dir][1] * COLS + DIRS[dir][0];
  const bomb = state.bombs.find((candidate) => cellOf(candidate) === ahead);
  if (bomb && bomb.slide === null && canSlide(state, bomb, dir)) bomb.slide = dir;
}

function canSlide(state: BomberState, bomb: Bomb, dir: Dir): boolean {
  const [col, row] = [bomb.x / UNIT + DIRS[dir][0], bomb.y / UNIT + DIRS[dir][1]];
  return (
    !solidFor(state)(col, row) &&
    !state.players.some((player) => player.alive && cellOf(player) === cellAt(col, row))
  );
}

function slideBombs(state: BomberState): void {
  for (const bomb of state.bombs) {
    if (bomb.slide === null) continue;
    const centered = bomb.x % UNIT === 0 && bomb.y % UNIT === 0;
    if (centered && !canSlide(state, bomb, bomb.slide)) {
      bomb.slide = null;
      continue;
    }
    bomb.x += DIRS[bomb.slide][0] * SLIDE_SPEED;
    bomb.y += DIRS[bomb.slide][1] * SLIDE_SPEED;
  }
}

function explode(state: BomberState, rng: Rng): void {
  const now = state.tick;
  const due = state.bombs.filter(({ boomAt }) => boomAt <= now);
  if (due.length > 0) {
    state.bombs = state.bombs.filter(({ boomAt }) => boomAt > now);
    const blasts = due.map(({ id, owner, fire, ...bomb }): Blast => {
      const cell = cellOf(bomb);
      return { id, owner, cell, arms: blastArms(state.grid, cell, fire), at: now };
    });
    const burned = new Set(blasts.flatMap(blastCells));
    state.items = state.items.filter(({ cell }) => !burned.has(cell));
    // Tính xong mọi đường lửa rồi mới phá thùng: hai quả nổ cùng lúc không xuyên thêm được ô nào.
    state.grid = [...state.grid]
      .map((tile, cell) => {
        if (tile !== "x" || !burned.has(cell)) return tile;
        if (rng() < ITEM_CHANCE) state.items.push({ cell, kind: rollItem(rng), at: now });
        return ".";
      })
      .join("");
    state.blasts.push(...blasts);
  }
  const burning = new Set(state.blasts.flatMap(blastCells));
  for (const bomb of state.bombs) {
    if (burning.has(cellOf(bomb))) bomb.boomAt = Math.min(bomb.boomAt, now + CHAIN_TICKS);
  }
}

/** Hết giờ: mỗi lần một tảng đá rơi xuống, đè nát mọi thứ trong ô. Trả ô vừa rơi. */
function dropBlock(state: BomberState): number | null {
  if (state.tick < state.shrinkAt || state.overAt !== null) return null;
  const cell = FALL_ORDER[state.arena].find(
    (candidate) => fallTick(state, candidate) === state.tick,
  );
  if (cell === undefined) return null;
  state.grid = `${state.grid.slice(0, cell)}#${state.grid.slice(cell + 1)}`;
  state.items = state.items.filter((item) => item.cell !== cell);
  state.bombs = state.bombs.filter((bomb) => cellOf(bomb) !== cell);
  return cell;
}

/** Sân chỉ còn một góc nhỏ: bom rơi ngẫu nhiên vào ô trống. */
function rainBombs(state: BomberState, rng: Rng): void {
  const elapsed = state.tick - rainTick(state);
  if (elapsed < 0 || state.overAt !== null) return;
  if (elapsed % (elapsed > LAST_STAND_TICKS / 2 ? RAIN.every / 2 : RAIN.every) !== 0) return;
  const used = new Set(state.bombs.map(cellOf));
  const free = FALL_ORDER[state.arena]
    .slice(-LAST_STAND_CELLS)
    .filter((cell) => state.grid[cell] === "." && !used.has(cell));
  if (free.length === 0) return;
  const cell = free[randomInt(rng, free.length)]!;
  state.bombs.push({
    id: state.nextId++,
    owner: SKY,
    x: (cell % COLS) * UNIT,
    y: Math.floor(cell / COLS) * UNIT,
    slide: null,
    fire: RAIN.fire,
    boomAt: state.tick + RAIN.fuse,
  });
}

function pickItems(state: BomberState): void {
  for (const player of state.players) {
    if (!player.alive) continue;
    const item = state.items.find(({ cell }) => cell === cellOf(player));
    if (!item) continue;
    collect(player, item.kind);
    state.items = state.items.filter((other) => other !== item);
  }
}

function hurt(state: BomberState, fallen: number | null, rng: Rng): void {
  const now = state.tick;
  const dead: { player: Fighter; seat: number }[] = [];
  state.players.forEach((player, seat) => {
    if (!player.alive) return;
    const cell = cellOf(player);
    const crushed = cell === fallen;
    const blast = state.blasts.find((candidate) => blastCells(candidate).includes(cell));
    if (!crushed && (!blast || now < player.safeUntil)) return;
    if (!crushed && player.shield) {
      player.shield = false;
      player.safeUntil = now + SAFE_TICKS;
      return;
    }
    dead.push({ player, seat });
    player.killer = crushed || blast!.owner === SKY ? null : blast!.owner;
  });
  for (const { player, seat } of dead) {
    Object.assign(player, { alive: false, diedAt: now, moving: false });
    if (player.killer !== null && player.killer !== seat) state.players[player.killer]!.kills++;
  }
  for (const { player } of dead) scatter(state, player, rng);
}

/** Người chết đánh rơi đồ đã nhặt, để người còn lại có cái mà giành. */
function scatter(state: BomberState, player: Fighter, rng: Rng): void {
  const loot: ItemKind[] = [
    ...new Array<ItemKind>(player.bombs - START.bombs).fill("bombs"),
    ...new Array<ItemKind>(player.fire - START.fire).fill("fire"),
    ...new Array<ItemKind>(player.speed - START.speed).fill("speed"),
    ...(player.kick ? (["kick"] as const) : []),
  ];
  const taken = new Set([
    ...state.items.map(({ cell }) => cell),
    ...state.bombs.map(cellOf),
    ...state.blasts.flatMap(blastCells),
    ...state.players.filter(({ alive }) => alive).map(cellOf),
  ]);
  const free = Array.from({ length: CELLS }, (_, cell) => cell).filter(
    (cell) => state.grid[cell] === "." && !taken.has(cell),
  );
  for (const kind of shuffle(loot, rng).slice(0, 4)) {
    if (free.length === 0) return;
    const [cell] = free.splice(randomInt(rng, free.length), 1);
    state.items.push({ cell: cell!, kind, at: state.tick });
  }
}

/** Không còn người thật nào sống: cho đá rơi luôn, khỏi bắt họ ngồi xem máy đấu nhau. */
export function hurryBomber(state: BomberState): BomberState {
  const shrinkAt = Math.max(state.tick, 0) + HURRY_TICKS;
  return shrinkAt < state.shrinkAt ? { ...state, shrinkAt } : state;
}

/** Hạng theo thứ tự ngã xuống; ngã cùng một nhịp thì cùng hạng. */
export function placesOf({ players }: Pick<BomberState, "players">): number[] {
  const lasted = players.map(({ diedAt }) => diedAt ?? Infinity);
  return lasted.map((own) => 1 + lasted.filter((other) => other > own).length);
}
