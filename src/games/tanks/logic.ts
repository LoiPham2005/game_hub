import { randomInt } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import { round } from "../shootout/world";
import {
  FIRST_FOE,
  GIFT_KINDS,
  isFoe,
  sideOf,
  teamOf,
  type BattleEvent,
  type Cause,
  type Feat,
  type Foe,
  type GiftKind,
  type Mode,
  type Player,
  type Shell,
  type ShellKind,
  type TanksState,
  type Team,
} from "./battle";
import { BASES, BASE_RADIUS, COLUMNS, FIELDS, ROWS, blockAt, type MapId, type Spot } from "./field";
import { thinkFoe } from "./brain";
import { alive, isRival, othersOf } from "./sight";
import { SHELL_LIFE, SHELL_RADIUS, flyShell, launch } from "./shells";
import {
  SPECS,
  STEP,
  LEVEL_MAX,
  createTank,
  girthOf,
  muzzleOf,
  pushOut,
  stepTank,
  ticksOf,
  type Buttons,
  type DriveMove,
  type FoeKind,
  type Tank,
  type TankKind,
} from "./tank";
import { WAVES, crowdOf, isBossWave, sting, toughness, waveOf } from "./waves";

export const PICK_TICKS = ticksOf(12);
export const INTRO_TICKS = ticksOf(3.5);
export const DOUBLE_TICKS = ticksOf(30);
export const RESPAWN_TICKS = ticksOf(3.5);
export const REST_TICKS = ticksOf(6);
const SHIELD_TICKS = ticksOf(2);
const GIFT_SHIELD = ticksOf(6);
const TURBO_TICKS = ticksOf(8);
const REGROW_TICKS = ticksOf(28);
const BARREL_TICKS = ticksOf(20);
const GIFT_TICKS = ticksOf(13);
export const STRIKE_TICKS = ticksOf(1.5);
const STRIKES = 4;
const MINES_MAX = 3;
const MINE_ARM = ticksOf(0.7);
const CHAIN_TICKS = ticksOf(5);
const SEEN_TICKS = ticksOf(1.1);
const BASE_HEALTH: Record<"team" | "defend", number> = { team: 2000, defend: 700 };
const GIFT_REACH = 1.35;
const REGEN_AFTER = ticksOf(5);
const REGEN_STEP = 0.9;
const KILL_HEAL = 22;
const RAM_DAMAGE = 26;
const QUEUE_MAX = 12;
const EVENT_TICKS = ticksOf(0.5);
export const FEED_TICKS = ticksOf(5);
/** Những tin còn phải hiện chữ một lúc, nên giữ lại lâu hơn. */
const LASTING = new Set<BattleEvent["type"]>(["kill", "gift", "wave", "cleared", "double"]);
const STREAK = 3;
const BLASTS = {
  heavy: { radius: 2.7, damage: 62 },
  mine: { radius: 2.3, damage: 55 },
  strike: { radius: 2.6, damage: 60 },
  barrel: { radius: 2.8, damage: 55 },
} as const;
/** Bậc càng cao càng nhiều phần thưởng tới tay. */
const GIFT_ODDS: Record<GiftKind, number> = {
  star: 5,
  repair: 4,
  shield: 2,
  turbo: 2,
  strike: 2,
  wall: 2,
};
const FOE_POINTS: Record<FoeKind, number> = { grunt: 1, runner: 1, brute: 3, boss: 10 };

type WithoutStamp<T> = T extends unknown ? Omit<T, "id" | "tick"> : never;

export function createTanksState(
  playerCount: number,
  map: MapId,
  mode: Mode,
  minutes: number,
  rng: Rng,
): TanksState {
  const field = FIELDS[map];
  const state: TanksState = {
    map,
    mode,
    salt: Math.floor(rng() * 1_000),
    stage: "pick",
    tick: -PICK_TICKS - INTRO_TICKS,
    length: mode === "defend" ? null : ticksOf(minutes * 60),
    players: [],
    seats: Array.from({ length: playerCount }, () => ({ queue: [], ack: 0 })),
    foes: [],
    nextFoeId: FIRST_FOE,
    broken: field.crumbles.map(() => 0),
    shells: [],
    mines: [],
    strikes: [],
    nextThingId: 1,
    gifts: field.pickups.map(() => ({ kind: "star", backAt: 0 })),
    bases: [],
    siege:
      mode === "defend"
        ? { wave: 0, waves: WAVES[minutes] ?? 6, queue: [], nextAt: 0, restUntil: ticksOf(1.5) }
        : null,
    events: [],
    nextEventId: 1,
    places: null,
  };
  if (mode !== "solo") {
    const health = BASE_HEALTH[mode];
    const sides: Team[] = mode === "team" ? [0, 1] : [0];
    state.bases = sides.map((side) => ({ side, health, healthMax: health, hurtAt: -1_000 }));
  }
  // Bốc lần lượt để `rollGift` thấy những ô đã bốc trước đó.
  state.gifts.forEach((_, index) => {
    state.gifts[index] = { kind: rollGift(state, rng), backAt: 0 };
  });
  for (let seat = 0; seat < playerCount; seat++) {
    const spot = pickSpawn(state, seat, rng);
    state.players.push({
      tank: createTank("ranger", spot, facingOf(spot)),
      pick: null,
      health: SPECS.ranger.health,
      backAt: null,
      shieldUntil: SHIELD_TICKS,
      turboUntil: 0,
      seenUntil: 0,
      hurtAt: -1_000,
      score: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      bestStreak: 0,
      chain: 0,
      killedAt: -1_000,
      nemesis: null,
    });
  }
  return state;
}

/** Quay mặt vào giữa sân. */
const facingOf = ({ x, z }: Spot) => round(Math.atan2(ROWS / 2 - z, COLUMNS / 2 - x));

function rollGift({ bases, gifts }: Pick<TanksState, "bases" | "gifts">, rng: Rng): GiftKind {
  // Mỗi lúc chỉ có một lượt gọi máy bay nằm trên sân.
  const hasStrike = gifts.some(({ kind, backAt }) => kind === "strike" && backAt === 0);
  const kinds = GIFT_KINDS.filter(
    (kind) => (kind !== "wall" || bases.length > 0) && !(kind === "strike" && hasStrike),
  );
  let roll = rng() * kinds.reduce((sum, kind) => sum + GIFT_ODDS[kind], 0);
  return kinds.find((kind) => (roll -= GIFT_ODDS[kind]) < 0) ?? "star";
}

/** Chỗ ra sân xa địch nhất, trong nửa sân của mình nếu có phe. */
function pickSpawn(state: TanksState, id: number, rng: Rng): Spot {
  const { spawns } = FIELDS[state.map];
  const side = state.mode === "solo" ? null : sideOf(state.mode, id);
  let best = spawns[0]!;
  let top = -Infinity;
  for (const spot of spawns) {
    if (side !== null && spot.z > ROWS / 2 !== (side === 0)) continue;
    let worth = rng() * 3;
    let nearest = 24;
    for (const { id: other, tank } of alive(state)) {
      if (other === id) continue;
      const far = Math.hypot(tank.x - spot.x, tank.z - spot.z);
      if (far < 2.2) worth -= 100;
      if (isRival(state, id, other)) nearest = Math.min(nearest, far);
    }
    worth += nearest;
    if (worth > top) [best, top] = [spot, worth];
  }
  return best;
}

export function choose(state: TanksState, seat: number, pick: TankKind): TanksState {
  if (state.stage !== "pick") throw new IllegalMoveError("tooLate");
  const player = state.players[seat]!;
  return { ...state, players: state.players.with(seat, { ...player, pick }) };
}

export function enqueue(state: TanksState, seat: number, move: DriveMove): TanksState {
  const { queue, ack } = state.seats[seat]!;
  const newest = queue.at(-1)?.seq ?? ack;
  if (state.stage !== "play" || state.players[seat]!.backAt !== null || move.seq <= newest)
    return state;
  return {
    ...state,
    seats: state.seats.with(seat, { ack, queue: [...queue, move].slice(-QUEUE_MAX) }),
  };
}

export function tickTanks(before: TanksState, rng: Rng): TanksState {
  if (before.stage === "over") return before;
  // Từ đây sửa trên bản sao, cho gọn.
  const state: TanksState = {
    ...before,
    tick: before.tick + 1,
    players: before.players.map((player) => ({ ...player })),
    seats: before.seats.map((seat) => ({ ...seat })),
    foes: before.foes.map((foe) => ({ ...foe })),
    broken: [...before.broken],
    gifts: before.gifts.map((gift) => ({ ...gift })),
    bases: before.bases.map((base) => ({ ...base })),
    siege: before.siege && { ...before.siege },
    events: before.events.filter(
      ({ type, tick }) => tick > before.tick - (LASTING.has(type) ? FEED_TICKS : EVENT_TICKS),
    ),
  };
  if (state.stage === "pick") return pickStage(state);
  if (state.stage === "intro") {
    if (state.tick >= 0) state.stage = "play";
    return state;
  }
  revive(state, rng);
  const start = randomInt(rng, state.seats.length);
  state.seats.forEach((_, index) => drive(state, (start + index) % state.seats.length));
  moveFoes(state, rng);
  flyAll(state);
  fuse(state);
  collect(state, rng);
  recover(state);
  if (state.siege) march(state, rng);
  if (state.length !== null && state.tick === state.length - DOUBLE_TICKS)
    note(state, { type: "double" });
  if (state.length !== null && state.tick >= state.length) finish(state, null);
  return state;
}

/** Ai cũng chọn xong thì vào luôn; hết giờ mà chưa chọn thì nhận xe thường. */
function pickStage(state: TanksState): TanksState {
  const isReady = state.players.every(({ pick }) => pick !== null);
  if (isReady) state.tick = Math.max(state.tick, -INTRO_TICKS);
  if (state.tick < -INTRO_TICKS) return state;
  state.stage = "intro";
  for (const player of state.players) {
    player.pick ??= "ranger";
    player.tank = { ...player.tank, kind: player.pick };
    player.health = SPECS[player.pick].health;
  }
  return state;
}

/** Không còn người thật: chốt ván cho nhanh. */
export function hurryTanks(state: TanksState): TanksState {
  if (state.stage === "over") return state;
  const next = { ...state, events: [...state.events] };
  finish(next, next.mode === "defend" ? 1 : null);
  return next;
}

export const isDouble = ({ tick, length }: Pick<TanksState, "tick" | "length">) =>
  length !== null && tick >= length - DOUBLE_TICKS;

function note(state: TanksState, event: WithoutStamp<BattleEvent>): void {
  state.events.push({ ...event, id: state.nextEventId, tick: state.tick });
  state.nextEventId++;
}
const placeOf = ({ x, z }: Spot): [number, number] => [round(x), round(z)];

function revive(state: TanksState, rng: Rng): void {
  state.players.forEach((player, seat) => {
    player.tank = { ...player.tank, isTurbo: state.tick < player.turboUntil };
    if (player.backAt === null || state.tick < player.backAt) return;
    const spot = pickSpawn(state, seat, rng);
    // Mất xe thì tụt một bậc súng, không về không.
    const level = Math.max(0, player.tank.level - 1);
    Object.assign(player, {
      tank: createTank(player.tank.kind, spot, facingOf(spot), level),
      health: SPECS[player.tank.kind].health,
      backAt: null,
      shieldUntil: state.tick + SHIELD_TICKS,
    });
    note(state, { type: "spawn", target: seat });
  });
  const { crumbles } = FIELDS[state.map];
  const bodies = alive(state);
  state.broken.forEach((backAt, index) => {
    if (backAt === 0 || state.tick < backAt) return;
    const { column, row } = crumbles[index]!;
    // Có xe đứng đúng chỗ thì chờ họ đi đã.
    const isBusy = bodies.some(
      ({ tank }) =>
        Math.hypot(tank.x - column - 0.5, tank.z - row - 0.5) < SPECS[tank.kind].radius + 0.9,
    );
    if (!isBusy) state.broken[index] = 0;
  });
}

const baseSpots = (state: TanksState) => state.bases.map(({ side }) => BASES[side]);
function drive(state: TanksState, seat: number): void {
  const play = state.seats[seat]!;
  // Lệnh dồn lại do mạng thì chạy bù từ từ, không cho đi nhanh hơn đồng hồ quá nhiều.
  const count = play.queue.length > 6 ? 3 : play.queue.length > 2 ? 2 : 1;
  const moves = play.queue.slice(0, count);
  play.queue = play.queue.slice(count);
  for (const move of moves) {
    play.ack = move.seq;
    const player = state.players[seat]!;
    if (player.backAt !== null || state.stage !== "play") {
      play.ack = play.queue.at(-1)?.seq ?? move.seq;
      play.queue = [];
      return;
    }
    act(state, seat, player, move);
  }
}

function act(state: TanksState, seat: number, player: Player, move: Buttons): void {
  const { tank, shot, skill } = stepTank(player.tank, move, {
    ground: state,
    bases: baseSpots(state),
    others: othersOf(state, seat),
  });
  player.tank = tank;
  if (shot || skill) {
    player.shieldUntil = Math.min(player.shieldUntil, state.tick);
    player.seenUntil = state.tick + SEEN_TICKS;
  }
  if (skill) {
    note(state, { type: "skill", seat, kind: tank.kind as TankKind });
    if (tank.kind === "heavy") fire(state, seat, tank, "heavy");
    if (tank.kind === "ranger") layMine(state, seat, tank);
  }
  if (shot) fire(state, seat, tank, "shell");
  if (tank.dash > 0) ram(state, seat, tank);
}

function fire(state: TanksState, by: number, tank: Tank, kind: ShellKind): void {
  const pain = isFoe(by) && state.siege ? sting(state.siege.wave, state.players.length) : 1;
  const launched = launch(tank, kind);
  state.shells = [
    ...state.shells,
    ...launched.map((shell) => ({
      ...shell,
      id: state.nextThingId++,
      by,
      damage: round(shell.damage * pain),
      until: state.tick + SHELL_LIFE,
    })),
  ];
  note(state, {
    type: "shot",
    by,
    kind,
    at: placeOf(muzzleOf(tank)),
    aim: tank.aim,
    isTwin: launched.length > 1,
  });
}

function layMine(state: TanksState, by: number, { x, z }: Spot): void {
  const own = state.mines.filter((mine) => mine.by === by);
  const extra = own.length >= MINES_MAX ? own[0]!.id : null;
  state.mines = [
    ...state.mines.filter(({ id }) => id !== extra),
    { id: state.nextThingId++, by, x, z, armedAt: state.tick + MINE_ARM },
  ];
}

/** Xe trinh sát lao trúng ai thì húc văng, mỗi cú lao chỉ tính một lần. */
function ram(state: TanksState, seat: number, tank: Tank): void {
  for (const { id, tank: other } of alive(state)) {
    if (!isRival(state, seat, id)) continue;
    const [dx, dz] = [other.x - tank.x, other.z - tank.z];
    const far = Math.hypot(dx, dz) || 1e-6;
    if (far > SPECS[other.kind].radius + SPECS[tank.kind].radius + 0.22) continue;
    if (Math.cos(tank.hull) * dx + Math.sin(tank.hull) * dz < 0) continue;
    const player = state.players[seat]!;
    player.tank = { ...player.tank, dash: 0, vx: -player.tank.vx * 0.3, vz: -player.tank.vz * 0.3 };
    shove(state, id, (dx / far) * 11, (dz / far) * 11);
    hurt(state, id, seat, RAM_DAMAGE, "ram", other);
    return;
  }
}

function shove(state: TanksState, id: number, vx: number, vz: number): void {
  const owner = isFoe(id) ? state.foes.find((foe) => foe.id === id) : state.players[id];
  if (!owner) return;
  const { tank } = owner;
  const weight =
    tank.kind === "boss" ? 0.15 : tank.kind === "heavy" || tank.kind === "brute" ? 0.6 : 1;
  const at = pushOut(
    state,
    { x: tank.x + vx * STEP * weight, z: tank.z + vz * STEP * weight },
    girthOf(tank.kind),
    baseSpots(state),
  );
  Object.assign(owner, {
    tank: {
      ...tank,
      x: round(at.x),
      z: round(at.z),
      vx: round(tank.vx + vx * weight),
      vz: round(tank.vz + vz * weight),
    },
  });
}

function moveFoes(state: TanksState, rng: Rng): void {
  for (const { id } of state.foes) {
    const foe = state.foes.find((each) => each.id === id);
    if (!foe || state.tick < foe.readyAt || state.stage !== "play") continue;
    // Trùm ủi vỡ gạch trên đường đi.
    if (foe.tank.kind === "boss") crumble(state, foe.tank, 1.7, id);
    const { tank, shot } = stepTank(foe.tank, thinkFoe(state, foe, rng), {
      ground: state,
      bases: baseSpots(state),
      others: othersOf(state, id),
    });
    foe.tank = { ...tank, kind: foe.tank.kind };
    if (shot) fire(state, id, tank, "shell");
  }
}

function flyAll(state: TanksState): void {
  const kept: Shell[] = [];
  const doomed = clashes(state);
  for (const old of state.shells) {
    if (doomed.has(old.id) || state.stage !== "play") continue;
    const flight = flyShell(state, old);
    if (flight.bounced) note(state, { type: "spark", at: placeOf(flight.at), on: "steel" });
    if (strikeBody(state, old, flight.path)) continue;
    if (flight.hit) land(state, old, flight.hit, flight.at);
    else if (state.tick < old.until) kept.push(flight.shell);
    else if (old.kind === "heavy") explode(state, "heavy", flight.at, old.by);
  }
  state.shells = kept;
}

/** Hai viên khác phe gặp nhau thì nổ cả đôi: bắn chặn được đạn địch. */
function clashes(state: TanksState): Set<number> {
  const doomed = new Set<number>();
  const { shells } = state;
  shells.forEach((one, index) => {
    for (const two of shells.slice(index + 1)) {
      if (doomed.has(one.id) || doomed.has(two.id) || !isRival(state, one.by, two.by)) continue;
      // Xét chỗ gần nhau nhất trong nhịp này, vì hai viên lao vào nhau rất nhanh.
      const [px, pz] = [two.x - one.x, two.z - one.z];
      const [vx, vz] = [two.vx - one.vx, two.vz - one.vz];
      const pace = vx * vx + vz * vz;
      const when = pace === 0 ? 0 : Math.max(0, Math.min(STEP, -(px * vx + pz * vz) / pace));
      if (Math.hypot(px + vx * when, pz + vz * when) > 0.42) continue;
      const at = { x: one.x + one.vx * when, z: one.z + one.vz * when };
      if (one.kind !== "heavy") doomed.add(one.id);
      if (two.kind !== "heavy") doomed.add(two.id);
      note(state, { type: "spark", at: placeOf(at), on: "shell" });
    }
  });
  return doomed;
}

/** Viên đạn chạm xe hoặc căn cứ địch trên đường bay. */
function strikeBody(state: TanksState, shell: Shell, path: readonly Spot[]): boolean {
  const bodies = alive(state).filter(({ id }) => isRival(state, shell.by, id));
  const base = state.bases.find(({ side }) => side !== sideOf(state.mode, shell.by));
  for (const at of path) {
    for (const { id, tank } of bodies) {
      const reach = SPECS[tank.kind].radius + SHELL_RADIUS;
      if (Math.hypot(tank.x - at.x, tank.z - at.z) > reach) continue;
      if (shell.kind === "heavy") explode(state, "heavy", at, shell.by);
      else {
        const speed = Math.hypot(shell.vx, shell.vz);
        shove(state, id, (shell.vx / speed) * 1.6, (shell.vz / speed) * 1.6);
        hurt(state, id, shell.by, shell.damage, "shell", at);
      }
      return true;
    }
    if (base) {
      const spot = BASES[base.side];
      if (Math.hypot(spot.x - at.x, spot.z - at.z) > BASE_RADIUS + SHELL_RADIUS) continue;
      if (shell.kind === "heavy") explode(state, "heavy", at, shell.by);
      else hurtBase(state, base.side, shell.damage);
      note(state, { type: "spark", at: placeOf(at), on: "base" });
      return true;
    }
  }
  return false;
}

function land(state: TanksState, shell: Shell, tile: string, at: Spot): void {
  if (shell.kind === "heavy") return explode(state, "heavy", at, shell.by);
  if (tile === "brick" || tile === "barrel") crumble(state, at, 0.78, shell.by);
  note(state, {
    type: "spark",
    at: placeOf(at),
    on: tile === "steel" || tile === "rock" ? tile : "brick",
  });
}

/** Phá mọi khối gạch quanh một điểm; trúng thùng dầu thì nó nổ theo. */
function crumble(state: TanksState, at: Spot, reach: number, by: number): void {
  const { crumbles, crumbleAt } = FIELDS[state.map];
  const far = Math.ceil(reach);
  for (let row = Math.floor(at.z) - far; row <= Math.floor(at.z) + far; row++)
    for (let column = Math.floor(at.x) - far; column <= Math.floor(at.x) + far; column++) {
      if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) continue;
      const index = crumbleAt[row * COLUMNS + column]!;
      if (index < 0 || state.broken[index] !== 0) continue;
      const isHere = Math.floor(at.x) === column && Math.floor(at.z) === row;
      if (!isHere && Math.hypot(column + 0.5 - at.x, row + 0.5 - at.z) > reach) continue;
      const { isBarrel } = crumbles[index]!;
      state.broken[index] = state.tick + (isBarrel ? BARREL_TICKS : REGROW_TICKS);
      if (isBarrel) explode(state, "barrel", { x: column + 0.5, z: row + 0.5 }, by);
    }
}

function explode(state: TanksState, cause: keyof typeof BLASTS, at: Spot, by: number): void {
  const { radius, damage } = BLASTS[cause];
  note(state, { type: "blast", at: placeOf(at), cause });
  crumble(state, at, radius * 0.72, by);
  for (const { id, tank } of alive(state)) {
    if (!isRival(state, by, id)) continue;
    const [dx, dz] = [tank.x - at.x, tank.z - at.z];
    const far = Math.max(0, Math.hypot(dx, dz) - SPECS[tank.kind].radius);
    if (far > radius) continue;
    const part = 1 - (far / radius) * 0.6;
    const size = Math.hypot(dx, dz) || 1;
    shove(state, id, (dx / size) * 6 * part, (dz / size) * 6 * part);
    hurt(state, id, by, damage * part, cause, tank);
  }
  for (const { side } of state.bases) {
    if (side === sideOf(state.mode, by)) continue;
    const spot = BASES[side];
    const far = Math.max(0, Math.hypot(spot.x - at.x, spot.z - at.z) - BASE_RADIUS);
    if (far < radius) hurtBase(state, side, damage * (1 - (far / radius) * 0.6));
  }
}

function hurt(
  state: TanksState,
  target: number,
  by: number,
  raw: number,
  cause: Cause,
  at: Spot,
): void {
  if (state.stage !== "play") return;
  if (isFoe(target)) return hurtFoe(state, target, by, raw, cause, at);
  const player = state.players[target]!;
  if (player.backAt !== null) return;
  if (state.tick < player.shieldUntil)
    return note(state, { type: "block", target, at: placeOf(at) });
  player.health = round(player.health - raw);
  player.hurtAt = state.tick;
  player.seenUntil = Math.max(player.seenUntil, state.tick + SEEN_TICKS);
  note(state, { type: "hurt", target, by, damage: Math.round(raw), at: placeOf(at) });
  if (player.health > 0) return;
  const lostStreak = player.streak;
  Object.assign(player, {
    health: 0,
    backAt: state.tick + RESPAWN_TICKS,
    deaths: player.deaths + 1,
    streak: 0,
    chain: 0,
    turboUntil: 0,
    nemesis: isFoe(by) ? null : by,
  });
  const play = state.seats[target]!;
  play.ack = play.queue.at(-1)?.seq ?? play.ack;
  play.queue = [];
  credit(state, target, by, cause, 1, lostStreak);
}

function hurtFoe(
  state: TanksState,
  target: number,
  by: number,
  raw: number,
  cause: Cause,
  at: Spot,
): void {
  const foe = state.foes.find(({ id }) => id === target);
  if (!foe || state.tick < foe.readyAt) return;
  foe.health = round(foe.health - raw);
  note(state, { type: "hurt", target, by, damage: Math.round(raw), at: placeOf(at) });
  if (foe.health > 0) return;
  credit(state, target, by, cause, FOE_POINTS[foe.tank.kind], 0);
  state.foes = state.foes.filter(({ id }) => id !== target);
}

/** Ghi công cho người hạ và báo tin. */
function credit(
  state: TanksState,
  target: number,
  by: number,
  cause: Cause,
  worth: number,
  lostStreak: number,
): void {
  const foe = isFoe(target) ? state.foes.find(({ id }) => id === target)! : null;
  const at = placeOf((foe ?? state.players[target]!).tank);
  const base = { type: "kill", target, by, cause, foe: foe?.tank.kind ?? null, at } as const;
  if (isFoe(by)) return note(state, { ...base, points: 0, streak: 0, chain: 0, feat: null });
  const killer = state.players[by]!;
  const isFirst = state.players.every(({ kills }) => kills === 0);
  const points = worth * (isDouble(state) ? 2 : 1);
  killer.score += points;
  killer.kills++;
  killer.streak++;
  killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
  killer.chain = state.tick - killer.killedAt <= CHAIN_TICKS ? killer.chain + 1 : 1;
  killer.killedAt = state.tick;
  if (killer.backAt === null && !foe)
    killer.health = Math.min(SPECS[killer.tank.kind].health, killer.health + KILL_HEAL);
  let feat: Feat = null;
  if (isFirst) feat = "first";
  else if (lostStreak >= STREAK) feat = "stopper";
  else if (killer.nemesis === target) feat = "revenge";
  if (killer.nemesis === target) killer.nemesis = null;
  note(state, { ...base, points, streak: killer.streak, chain: killer.chain, feat });
}

function hurtBase(state: TanksState, side: Team, raw: number): void {
  const base = state.bases.find((each) => each.side === side);
  if (!base || state.stage !== "play") return;
  base.health = round(Math.max(0, base.health - raw));
  base.hurtAt = state.tick;
  if (base.health > 0) return;
  note(state, { type: "fallen", side });
  finish(state, side === 0 ? 1 : 0);
}

/** Mìn chờ người giẫm, bom chờ tới giờ rơi. */
function fuse(state: TanksState): void {
  for (const mine of state.mines) {
    if (state.tick < mine.armedAt || state.stage !== "play") continue;
    const isStepped = alive(state).some(
      ({ id, tank }) =>
        isRival(state, mine.by, id) &&
        Math.hypot(tank.x - mine.x, tank.z - mine.z) < SPECS[tank.kind].radius + 0.35,
    );
    if (!isStepped) continue;
    state.mines = state.mines.filter(({ id }) => id !== mine.id);
    explode(state, "mine", mine, mine.by);
  }
  const due = state.strikes.filter(({ at }) => at <= state.tick);
  if (due.length === 0) return;
  state.strikes = state.strikes.filter(({ at }) => at > state.tick);
  for (const strike of due) if (state.stage === "play") explode(state, "strike", strike, strike.by);
}

function collect(state: TanksState, rng: Rng): void {
  const { pickups } = FIELDS[state.map];
  state.gifts.forEach((gift, index) => {
    if (gift.backAt !== 0) {
      if (state.tick < gift.backAt) return;
      state.gifts[index] = { kind: rollGift(state, rng), backAt: 0 };
      return;
    }
    const spot = pickups[index]!;
    const seat = state.players.findIndex(
      ({ tank, backAt }) =>
        backAt === null && Math.hypot(tank.x - spot.x, tank.z - spot.z) < GIFT_REACH,
    );
    if (seat < 0 || !canUse(state, state.players[seat]!, gift.kind)) return;
    note(state, { type: "gift", seat, kind: gift.kind, at: placeOf(spot) });
    gift.backAt = state.tick + GIFT_TICKS;
    open(state, seat, gift.kind);
  });
}

function canUse({ bases }: TanksState, { tank, health }: Player, kind: GiftKind): boolean {
  if (kind === "star") return tank.level < LEVEL_MAX;
  if (kind === "repair") return health < SPECS[tank.kind].health;
  return kind !== "wall" || bases.length > 0;
}

function open(state: TanksState, seat: number, kind: GiftKind): void {
  const player = state.players[seat]!;
  const { tank } = player;
  if (kind === "star") player.tank = { ...tank, level: tank.level + 1 };
  if (kind === "repair") player.health = Math.min(SPECS[tank.kind].health, player.health + 70);
  if (kind === "shield") player.shieldUntil = state.tick + GIFT_SHIELD;
  if (kind === "turbo") player.turboUntil = state.tick + TURBO_TICKS;
  if (kind === "wall") rebuild(state, sideOf(state.mode, seat) as Team, 0.2);
  if (kind === "strike") {
    const targets = alive(state)
      .filter(({ id }) => isRival(state, seat, id))
      // Chỗ đang có bom sắp rơi thì thôi, khỏi dồn hai quả vào một xe.
      .filter(({ tank: { x, z } }) =>
        state.strikes.every((each) => Math.hypot(each.x - x, each.z - z) > BLASTS.strike.radius),
      )
      .map(({ tank: { x, z } }) => ({ x, z, far: Math.hypot(x - tank.x, z - tank.z) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, STRIKES);
    state.strikes = [
      ...state.strikes,
      ...targets.map(({ x, z }, index) => ({
        id: state.nextThingId++,
        by: seat,
        x,
        z,
        at: state.tick + STRIKE_TICKS + index * 4,
      })),
    ];
  }
}

/** Dựng lại tường quanh căn cứ và vá căn cứ. */
function rebuild(state: TanksState, side: Team, heal: number): void {
  const spot = BASES[side];
  const base = state.bases.find((each) => each.side === side);
  if (base) base.health = Math.min(base.healthMax, base.health + base.healthMax * heal);
  FIELDS[state.map].crumbles.forEach(({ column, row }, index) => {
    if (Math.hypot(column + 0.5 - spot.x, row + 0.5 - spot.z) < 6 && state.broken[index] !== 0)
      state.broken[index] = state.tick;
  });
}

function recover(state: TanksState): void {
  for (const player of state.players) {
    if (player.backAt !== null || state.tick - player.hurtAt < REGEN_AFTER) continue;
    player.health = round(Math.min(SPECS[player.tank.kind].health, player.health + REGEN_STEP));
  }
}

/** Điều xe địch ra sân theo từng đợt. */
function march(state: TanksState, rng: Rng): void {
  const siege = state.siege!;
  if (state.stage !== "play") return;
  const count = state.players.length;
  if (siege.restUntil > 0) {
    if (state.tick < siege.restUntil) return;
    siege.restUntil = 0;
    siege.wave++;
    siege.queue = waveOf(siege.wave, siege.waves, count, rng);
    siege.nextAt = state.tick;
    note(state, { type: "wave", wave: siege.wave, hasBoss: isBossWave(siege.wave, siege.waves) });
    return;
  }
  if (siege.queue.length === 0 && state.foes.length === 0) {
    note(state, { type: "cleared", wave: siege.wave });
    if (siege.wave >= siege.waves) return finish(state, 0);
    siege.restUntil = state.tick + REST_TICKS;
    rebuild(state, 0, 0.25);
    for (const player of state.players) {
      if (player.backAt === null) player.health = SPECS[player.tank.kind].health;
      else player.backAt = state.tick;
    }
    return;
  }
  if (siege.queue.length === 0 || state.tick < siege.nextAt) return;
  if (state.foes.length >= crowdOf(siege.wave, count)) return;
  const spot = foeSpawn(state, rng);
  if (!spot) return;
  const [kind, ...queue] = siege.queue;
  siege.queue = queue;
  siege.nextAt = state.tick + ticksOf(Math.max(0.5, 1.5 - siege.wave * 0.1 - count * 0.06));
  const spec = SPECS[kind!];
  const health = Math.round(spec.health * toughness(kind!, siege.wave, count));
  const foe: Foe = {
    id: state.nextFoeId,
    tank: { ...createTank(kind!, spot, Math.PI / 2), kind: kind! },
    health,
    healthMax: health,
    readyAt: state.tick + ticksOf(1.1),
    isHunter: kind === "boss" ? false : rng() < 0.35,
  };
  // Đỡ cả hàng xe bắn cùng một nhịp.
  foe.tank.reload = randomInt(rng, spec.reload);
  state.nextFoeId = state.nextFoeId >= 9_000 ? FIRST_FOE : state.nextFoeId + 1;
  state.foes = [...state.foes, foe];
  note(state, { type: "spawn", target: foe.id });
}

/** Mép trên của sân, chỗ còn trống. */
function foeSpawn(state: TanksState, rng: Rng): Spot | null {
  const bodies = alive(state);
  const spots = [2.5, 8.5, 13.5, 26.5, 31.5, 37.5]
    .map((x) => ({ x, z: 1.6 }))
    .filter(
      (spot) =>
        bodies.every(({ tank }) => Math.hypot(tank.x - spot.x, tank.z - spot.z) > 3) &&
        [-1, 0, 1].every((dx) =>
          [-1, 0, 1].every(
            (dz) => blockAt(state, Math.floor(spot.x + dx), Math.floor(spot.z + dz)) === null,
          ),
        ),
    );
  return spots.length === 0 ? null : spots[randomInt(rng, spots.length)]!;
}

export function teamScores({ players }: Pick<TanksState, "players">): [number, number] {
  const sums: [number, number] = [0, 0];
  players.forEach(({ score }, seat) => (sums[teamOf(seat)] += score));
  return sums;
}

/** `winner` là phe thắng ngay; `null` là hết giờ nên so điểm. */
function finish(state: TanksState, winner: Team | null): void {
  if (state.stage === "over") return;
  const { players, mode } = state;
  state.stage = "over";
  state.shells = [];
  state.strikes = [];
  if (mode === "defend") state.places = players.map(() => (winner === 0 ? 1 : 2));
  else if (mode === "team") {
    const [red, blue] = teamScores(state);
    const best = winner ?? (red === blue ? leadingBase(state) : red > blue ? 0 : 1);
    const winners = players.filter((_, seat) => best === null || teamOf(seat) === best).length;
    state.places = players.map((_, seat) =>
      best === null || teamOf(seat) === best ? 1 : 1 + winners,
    );
  } else {
    const worth = ({ score, deaths }: Player) => score * 1_000 - deaths;
    state.places = players.map(
      (player) => 1 + players.filter((other) => worth(other) > worth(player)).length,
    );
  }
  note(state, { type: "over" });
}

/** Bằng điểm thì xem căn cứ bên nào còn lành hơn. */
function leadingBase({ bases }: TanksState): Team | null {
  const [one, two] = bases;
  if (!one || !two || one.health === two.health) return null;
  return one.health > two.health ? one.side : two.side;
}
