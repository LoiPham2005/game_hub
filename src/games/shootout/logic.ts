import type { Rng } from "../types";
import {
  blastDamage,
  launch,
  shellTouches,
  solidsOf,
  stepShell,
  traceShot,
  type Impact,
} from "./combat";
import {
  EYE_AT,
  createFighter,
  giveGrenades,
  giveGun,
  stepFighter,
  type ShootoutMove,
} from "./fighter";
import { BLASTS, GRENADE_MAX, type BlastKind, type Weapon } from "./guns";
import { ARENAS, type MapId, type PickupKind } from "./maps";
import {
  areRivals,
  teamOf,
  type MatchEvent,
  type Mode,
  type ShootoutState,
  type Soldier,
} from "./match";
import {
  TICKS_PER_SECOND,
  aimAt,
  canSee,
  directionOf,
  distance,
  floorAt,
  raycast,
  round,
  wrapAngle,
  type Block,
  type Point,
} from "./world";

const seconds = (value: number) => Math.round(value * TICKS_PER_SECOND);
export const INTRO_TICKS = seconds(3.5);
export const RESPAWN_TICKS = seconds(3);
/** Hồi cuối: mọi điểm nhân đôi. */
export const DOUBLE_TICKS = seconds(30);
export const POWER_TICKS = seconds(10);
export const HEALTH = 100;
export const ARMOR_MAX = 60;
const SHIELD_TICKS = seconds(2);
const REGEN_AFTER = seconds(5);
const REGEN_STEP = 0.8;
const KILL_HEAL = 25;
const CHAIN_TICKS = seconds(4.5);
const BARREL_HEALTH = 30;
const BARREL_TICKS = seconds(22);
const PICKUP_TICKS: Record<PickupKind, number> = {
  smg: seconds(14),
  shotgun: seconds(14),
  sniper: seconds(20),
  rocket: seconds(28),
  medkit: seconds(16),
  armor: seconds(18),
  grenades: seconds(14),
  power: seconds(40),
};
const PICKUP_REACH = 1.15;
/** Có từng này lần hạ gục mới đáng bị truy nã. */
const WANTED_KILLS = 3;
const STREAK = 3;
const QUEUE_MAX = 12;
const HISTORY = 12;
const EVENT_TICKS = seconds(0.5);
/** Tin hạ gục giữ lâu hơn để bảng tin đọc thẳng từ khung hình, tải lại trang cũng còn. */
export const FEED_TICKS = seconds(5);

type WithoutStamp<T> = T extends unknown ? Omit<T, "id" | "tick"> : never;

export function createShootoutState(
  playerCount: number,
  map: MapId,
  mode: Mode,
  minutes: number,
  rng: Rng,
): ShootoutState {
  const arena = ARENAS[map];
  const state: ShootoutState = {
    map,
    mode,
    stage: "intro",
    tick: -INTRO_TICKS,
    length: seconds(minutes * 60),
    soldiers: [],
    seats: Array.from({ length: playerCount }, () => ({ queue: [], ack: 0 })),
    pickups: arena.pickups.map(() => 0),
    barrels: arena.barrels.map(() => ({ health: BARREL_HEALTH, backAt: 0 })),
    shells: [],
    nextShellId: 1,
    events: [],
    nextEventId: 1,
    history: [],
    wanted: null,
    places: null,
  };
  for (let seat = 0; seat < playerCount; seat++)
    state.soldiers.push({
      ...freshSoldier(state, seat, rng),
      score: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      bestStreak: 0,
      chain: 0,
      killedAt: -1_000,
      nemesis: null,
    });
  return state;
}

type Life = Pick<
  Soldier,
  "body" | "health" | "armor" | "backAt" | "shieldUntil" | "powerUntil" | "hurtAt"
>;

function freshSoldier(state: ShootoutState, seat: number, rng: Rng): Life {
  const { blocks } = ARENAS[state.map];
  const { x, z } = pickSpawn(state, seat, rng);
  const y = floorAt(blocks, x, z, 0.3, 3);
  return {
    body: createFighter(x, y, z, round(openView(blocks, { x, y: y + EYE_AT, z }))),
    health: HEALTH,
    armor: 0,
    backAt: null,
    shieldUntil: Math.max(0, state.tick) + SHIELD_TICKS,
    powerUntil: 0,
    hurtAt: -1_000,
  };
}

/** Vừa sống lại thì quay mặt vào giữa sân, nhưng lệch sang bên nếu ngay trước mũi là bức tường. */
function openView(blocks: readonly Block[], from: Point): number {
  const { yaw } = aimAt(from, { x: 0, y: from.y, z: 0 });
  let best = yaw;
  let top = -Infinity;
  for (let turn = -1.4; turn <= 1.41; turn += 0.2) {
    const along = directionOf(yaw + turn, 0);
    const worth = raycast(blocks, from, along, 14) - Math.abs(turn) * 3;
    if (worth > top) [best, top] = [yaw + turn, worth];
  }
  return wrapAngle(best);
}

/** Sống lại ở chỗ xa địch nhất và khuất mắt họ. */
function pickSpawn({ map, mode, soldiers }: ShootoutState, seat: number, rng: Rng) {
  const { spawns, blocks } = ARENAS[map];
  const others = soldiers.flatMap(({ body, backAt }, other) =>
    other !== seat && backAt === null ? [{ body, isRival: areRivals(mode, seat, other) }] : [],
  );
  let best = spawns[0]!;
  let top = -Infinity;
  for (const spot of spawns) {
    const at = { ...spot, y: 0 };
    let worth = rng() * 4;
    let nearest = 26;
    for (const { body, isRival } of others) {
      const far = distance(at, body);
      if (far < 2) worth -= 100;
      if (!isRival) continue;
      nearest = Math.min(nearest, far);
      if (canSee(blocks, { ...at, y: EYE_AT }, { x: body.x, y: body.y + EYE_AT, z: body.z }))
        worth -= 9;
    }
    worth += nearest;
    if (worth > top) [best, top] = [spot, worth];
  }
  return best;
}

export function enqueue(state: ShootoutState, seat: number, move: ShootoutMove): ShootoutState {
  const { stage, seats, soldiers } = state;
  const { queue, ack } = seats[seat]!;
  const newest = queue.at(-1)?.seq ?? ack;
  if (stage !== "play" || soldiers[seat]!.backAt !== null || move.seq <= newest) return state;
  return {
    ...state,
    seats: seats.with(seat, { ack, queue: [...queue, move].slice(-QUEUE_MAX) }),
  };
}

export function tickShootout(before: ShootoutState, rng: Rng): ShootoutState {
  if (before.stage === "over") return before;
  // Từ đây sửa trên bản sao, cho gọn.
  const state: ShootoutState = {
    ...before,
    tick: before.tick + 1,
    soldiers: before.soldiers.map((soldier) => ({ ...soldier })),
    seats: before.seats.map((seat) => ({ ...seat })),
    pickups: [...before.pickups],
    barrels: before.barrels.map((barrel) => ({ ...barrel })),
    events: before.events.filter(
      ({ type, tick }) => tick > before.tick - (type === "kill" ? FEED_TICKS : EVENT_TICKS),
    ),
  };
  if (state.stage === "intro") {
    if (state.tick >= 0) state.stage = "play";
    return state;
  }
  revive(state, rng);
  remember(state);
  const start = Math.floor(rng() * state.seats.length);
  state.seats.forEach((_, index) => act(state, (start + index) % state.seats.length, rng));
  fly(state);
  collect(state);
  recover(state);
  if (state.tick === state.length - DOUBLE_TICKS) note(state, { type: "double" });
  if (state.tick >= state.length) finish(state);
  return state;
}

/** Chỉ còn máy chơi với nhau thì kết thúc luôn. */
export function hurryShootout(state: ShootoutState): ShootoutState {
  if (state.stage === "over") return state;
  const next = { ...state, events: [...state.events] };
  finish(next);
  return next;
}

export const isDouble = ({ tick, length }: Pick<ShootoutState, "tick" | "length">) =>
  tick >= length - DOUBLE_TICKS;

function note(state: ShootoutState, event: WithoutStamp<MatchEvent>): void {
  state.events.push({ ...event, id: state.nextEventId, tick: state.tick });
  state.nextEventId++;
}

const spotOf = ({ x, y, z }: Point): [number, number, number] => [round(x), round(y), round(z)];

function revive(state: ShootoutState, rng: Rng): void {
  state.soldiers.forEach((soldier, seat) => {
    if (soldier.backAt === null || state.tick < soldier.backAt) return;
    Object.assign(soldier, freshSoldier(state, seat, rng));
    note(state, { type: "spawn", seat });
  });
  state.barrels.forEach((barrel, index) => {
    if (barrel.backAt === 0 || state.tick < barrel.backAt) return;
    const spot = { ...ARENAS[state.map].barrels[index]!, y: 0 };
    // Có người đứng đúng chỗ thì chờ họ đi đã.
    if (state.soldiers.some(({ body }) => distance(body, spot) < 1.6)) return;
    state.barrels[index] = { health: BARREL_HEALTH, backAt: 0 };
  });
}

/** Ghi lại chỗ đứng của mọi người trước khi ai bắn, để xét trúng theo cái người bắn nhìn thấy. */
function remember(state: ShootoutState): void {
  const spots = state.soldiers.map(({ body, backAt, shieldUntil }) =>
    backAt === null && state.tick >= shieldUntil
      ? ([body.x, body.y, body.z, body.roll > 0] as [number, number, number, boolean])
      : null,
  );
  state.history = [...state.history.slice(1 - HISTORY), { tick: state.tick, spots }];
}

function spotsSeenBy(state: ShootoutState, seat: number, at: number) {
  const { history, mode, soldiers, tick } = state;
  const now = history.at(-1)!.spots;
  const after = history.find((shot) => shot.tick >= at) ?? history.at(-1)!;
  const before = history.findLast((shot) => shot.tick <= at) ?? after;
  const part = after.tick === before.tick ? 0 : (at - before.tick) / (after.tick - before.tick);
  return now.map((_, other) => {
    const { backAt, shieldUntil } = soldiers[other]!;
    const [from, to] = [before.spots[other], after.spots[other]];
    if (!areRivals(mode, seat, other) || backAt !== null || tick < shieldUntil || !to) return null;
    const [x, y, z] = from ?? to;
    return [x + (to[0] - x) * part, y + (to[1] - y) * part, z + (to[2] - z) * part, to[3]] as const;
  });
}

function act(state: ShootoutState, seat: number, rng: Rng): void {
  const play = state.seats[seat]!;
  // Lệnh dồn lại do mạng thì chạy bù từ từ, không cho đi nhanh hơn đồng hồ quá nhiều.
  const count = play.queue.length > 6 ? 3 : play.queue.length > 2 ? 2 : 1;
  const moves = play.queue.slice(0, count);
  play.queue = play.queue.slice(count);
  for (const move of moves) {
    play.ack = move.seq;
    const soldier = state.soldiers[seat]!;
    if (soldier.backAt !== null || state.stage !== "play") {
      play.ack = play.queue.at(-1)?.seq ?? move.seq;
      play.queue = [];
      return;
    }
    const solids = solidsOf(state.map, state.barrels);
    const old = soldier.body;
    const { fighter, shot, thrown } = stepFighter(old, move, solids);
    soldier.body = fighter;
    if (fighter.roll > old.roll) note(state, { type: "roll", seat });
    if (old.isGrounded && fighter.vy > 3) note(state, { type: "jump", seat });
    if (!old.isGrounded && fighter.isGrounded && old.vy < -5) note(state, { type: "land", seat });
    if (move.take) swapGround(state, seat);
    if (shot || thrown) soldier.shieldUntil = Math.min(soldier.shieldUntil, state.tick);
    if (thrown) {
      state.shells = [...state.shells, launch(state, seat, "grenade")];
      state.nextShellId++;
      note(state, { type: "throw", seat });
    }
    if (shot) shoot(state, seat, move.at, rng);
  }
}

function shoot(state: ShootoutState, seat: number, at: number, rng: Rng): void {
  const { body } = state.soldiers[seat]!;
  if (body.gun === "rocket") {
    const shell = launch(state, seat, "rocket");
    state.shells = [...state.shells, shell];
    state.nextShellId++;
    note(state, { type: "shot", seat, gun: "rocket", from: spotOf(shell), ends: [] });
    return;
  }
  const seen = Math.max(state.tick - HISTORY + 1, Math.min(state.tick, at));
  const { from, impacts } = traceShot(
    body,
    spotsSeenBy(state, seat, seen),
    state.map,
    state.barrels,
    rng,
  );
  note(state, {
    type: "shot",
    seat,
    gun: body.gun,
    from: spotOf(from),
    ends: impacts.map(({ at: end, on }) => [...spotOf(end), on]),
  });
  settle(state, seat, body.gun, impacts);
}

/** Gộp mọi viên của một phát: súng hoa cải trúng năm viên vẫn chỉ là một lần đau. */
function settle(state: ShootoutState, seat: number, gun: Weapon, impacts: Impact[]): void {
  const harm = new Map<number, { damage: number; isHead: boolean; at: Point }>();
  for (const impact of impacts) {
    if (impact.on === "barrel") hitBarrel(state, impact.barrel, impact.damage, seat);
    if (impact.on !== "body") continue;
    const sum = harm.get(impact.seat);
    harm.set(impact.seat, {
      damage: (sum?.damage ?? 0) + impact.damage,
      isHead: Boolean(sum?.isHead) || impact.isHead,
      at: impact.at,
    });
  }
  for (const [target, { damage, isHead, at }] of harm)
    hurt(state, target, seat, damage, gun, isHead, at);
}

function hurt(
  state: ShootoutState,
  seat: number,
  by: number,
  raw: number,
  weapon: Weapon,
  isHead: boolean,
  at: Point,
): void {
  const soldier = state.soldiers[seat]!;
  if (soldier.backAt !== null || state.tick < soldier.shieldUntil || state.stage !== "play") return;
  const hasPower = state.tick < state.soldiers[by]!.powerUntil;
  const damage = raw * (hasPower && by !== seat ? 1.75 : 1);
  const blocked = Math.min(soldier.armor, damage * 0.6);
  soldier.armor = round(soldier.armor - blocked);
  soldier.health = round(soldier.health - (damage - blocked));
  soldier.hurtAt = state.tick;
  note(state, {
    type: "hurt",
    seat,
    by,
    damage: Math.round(damage),
    isHead,
    isArmor: blocked > 0,
    at: spotOf(at),
  });
  if (soldier.health <= 0) defeat(state, seat, by, weapon, isHead);
}

function defeat(
  state: ShootoutState,
  seat: number,
  by: number,
  weapon: Weapon,
  isHead: boolean,
): void {
  const fallen = state.soldiers[seat]!;
  const lostStreak = fallen.streak;
  const wasWanted = state.wanted === seat;
  Object.assign(fallen, {
    health: 0,
    backAt: state.tick + RESPAWN_TICKS,
    deaths: fallen.deaths + 1,
    streak: 0,
    chain: 0,
    powerUntil: 0,
    nemesis: by,
  });
  const play = state.seats[seat]!;
  play.ack = play.queue.at(-1)?.seq ?? play.ack;
  play.queue = [];

  const isSelf = by === seat;
  const killer = state.soldiers[by]!;
  let points = 0;
  let feat: Extract<MatchEvent, { type: "kill" }>["feat"] = null;
  if (isSelf) fallen.score = Math.max(0, fallen.score - 1);
  else {
    const isFirst = state.soldiers.every(({ kills }) => kills === 0);
    points = (wasWanted ? 2 : 1) * (isDouble(state) ? 2 : 1);
    killer.score += points;
    killer.kills++;
    killer.streak++;
    killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
    killer.chain = state.tick - killer.killedAt <= CHAIN_TICKS ? killer.chain + 1 : 1;
    killer.killedAt = state.tick;
    if (killer.backAt === null) killer.health = Math.min(HEALTH, killer.health + KILL_HEAL);
    if (wasWanted) feat = "bounty";
    else if (isFirst) feat = "first";
    else if (lostStreak >= STREAK) feat = "stopper";
    else if (killer.nemesis === seat) feat = "revenge";
    if (killer.nemesis === seat) killer.nemesis = null;
  }
  note(state, {
    type: "kill",
    seat,
    by,
    weapon,
    isHead,
    points,
    streak: isSelf ? 0 : killer.streak,
    chain: isSelf ? 0 : killer.chain,
    feat,
  });
  state.wanted = wantedOf(state);
}

/** Người dẫn điểm một mình và đã hạ đủ nhiều. */
function wantedOf({ soldiers }: ShootoutState): number | null {
  const top = Math.max(...soldiers.map(({ score }) => score));
  const leaders = soldiers.flatMap(({ score }, seat) => (score === top ? [seat] : []));
  const [leader] = leaders;
  return leaders.length === 1 && soldiers[leader!]!.kills >= WANTED_KILLS ? leader! : null;
}

function hitBarrel(state: ShootoutState, index: number, damage: number, by: number): void {
  const barrel = state.barrels[index]!;
  if (barrel.backAt !== 0) return;
  barrel.health -= damage;
  if (barrel.health > 0) return;
  barrel.backAt = state.tick + BARREL_TICKS;
  const { x, z } = ARENAS[state.map].barrels[index]!;
  explode(state, "barrel", { x, y: 0.5, z }, by);
}

function explode(state: ShootoutState, kind: BlastKind, at: Point, by: number): void {
  note(state, { type: "blast", kind, at: spotOf(at) });
  const { blocks } = ARENAS[state.map];
  state.soldiers.forEach((soldier, seat) => {
    if (soldier.backAt !== null || (seat !== by && !areRivals(state.mode, by, seat))) return;
    const damage = blastDamage(kind, at, soldier.body, blocks);
    if (damage <= 0) return;
    // Sóng nổ hất văng, nên tự phóng xuống chân mình thì bay lên cao được.
    const push = (damage / BLASTS[kind].damage) * 9;
    const [dx, dz] = [soldier.body.x - at.x, soldier.body.z - at.z];
    const far = Math.max(0.4, Math.hypot(dx, dz));
    soldier.body = {
      ...soldier.body,
      vx: round(soldier.body.vx + (dx / far) * push),
      vy: round(Math.max(soldier.body.vy, push * 0.85)),
      vz: round(soldier.body.vz + (dz / far) * push),
      isGrounded: false,
      coyote: 0,
    };
    const { x, y, z } = soldier.body;
    hurt(state, seat, by, damage * (seat === by ? 0.45 : 1), kind, false, { x, y: y + 1, z });
  });
  ARENAS[state.map].barrels.forEach(({ x, z }, index) => {
    if (state.barrels[index]!.backAt !== 0) return;
    if (distance(at, { x, y: 0.5, z }) < BLASTS[kind].radius * 0.75)
      hitBarrel(state, index, 100, by);
  });
}

function fly(state: ShootoutState): void {
  const solids: Block[] = solidsOf(state.map, state.barrels);
  const kept = [];
  for (const old of state.shells) {
    const { shell, isHit, bounced } = stepShell(old, solids);
    if (bounced) note(state, { type: "bounce", at: spotOf(shell) });
    const isDirect =
      shell.kind === "rocket" &&
      state.soldiers.some(
        ({ body, backAt }, seat) =>
          backAt === null && areRivals(state.mode, old.seat, seat) && shellTouches(shell, body),
      );
    const isDone = state.tick >= shell.until || isDirect || (isHit && shell.kind === "rocket");
    if (isDone) explode(state, shell.kind, shell, shell.seat);
    else kept.push(shell);
  }
  state.shells = kept;
}

const EXTRA_GUNS = ["smg", "shotgun", "sniper", "rocket"] as const;
export const extraGunOf = (kind: PickupKind) => EXTRA_GUNS.find((gun) => gun === kind) ?? null;

/** Vật phẩm ngay dưới chân, còn đó hay không cũng kể. */
export function pickupNear(map: MapId, { x, y, z }: Point): number | null {
  const { pickups, blocks } = ARENAS[map];
  const index = pickups.findIndex(
    (spot) =>
      Math.hypot(spot.x - x, spot.z - z) < PICKUP_REACH &&
      Math.abs(floorAt(blocks, spot.x, spot.z, 0.1, 9) - y) < 1.3,
  );
  return index < 0 ? null : index;
}

function collect(state: ShootoutState): void {
  state.pickups.forEach((backAt, index) => {
    if (backAt !== 0 && state.tick >= backAt) state.pickups[index] = 0;
  });
  state.soldiers.forEach((soldier, seat) => {
    if (soldier.backAt !== null) return;
    const index = pickupNear(state.map, soldier.body);
    if (index === null || state.pickups[index] !== 0) return;
    const { kind } = ARENAS[state.map].pickups[index]!;
    const gun = extraGunOf(kind);
    // Đang có khẩu khác thì phải chủ động đổi, kẻo chạy ngang là mất súng.
    if (gun && soldier.body.extra && soldier.body.extra.gun !== gun) return;
    if (gun && soldier.body.roll > 0) return;
    if (!canUse(soldier, kind)) return;
    take(state, seat, index);
  });
}

function canUse({ health, armor, body }: Soldier, kind: PickupKind): boolean {
  if (kind === "medkit") return health < HEALTH;
  if (kind === "armor") return armor < ARMOR_MAX;
  if (kind === "grenades") return body.grenades < GRENADE_MAX;
  return true;
}

function swapGround(state: ShootoutState, seat: number): void {
  const index = pickupNear(state.map, state.soldiers[seat]!.body);
  if (index === null || state.pickups[index] !== 0) return;
  if (extraGunOf(ARENAS[state.map].pickups[index]!.kind)) take(state, seat, index);
}

function take(state: ShootoutState, seat: number, index: number): void {
  const soldier = state.soldiers[seat]!;
  const { kind } = ARENAS[state.map].pickups[index]!;
  const gun = extraGunOf(kind);
  if (gun) soldier.body = giveGun(soldier.body, gun);
  else if (kind === "medkit") soldier.health = Math.min(HEALTH, soldier.health + 60);
  else if (kind === "armor") soldier.armor = ARMOR_MAX;
  else if (kind === "grenades") soldier.body = giveGrenades(soldier.body);
  else soldier.powerUntil = state.tick + POWER_TICKS;
  state.pickups[index] = state.tick + PICKUP_TICKS[kind];
  note(state, { type: "pickup", seat, index });
}

function recover(state: ShootoutState): void {
  for (const soldier of state.soldiers)
    if (soldier.backAt === null && state.tick - soldier.hurtAt > REGEN_AFTER)
      soldier.health = Math.min(HEALTH, round(soldier.health + REGEN_STEP));
}

export const teamScore = (soldiers: readonly Pick<Soldier, "score">[], team: number) =>
  soldiers.reduce((sum, { score }, seat) => sum + (teamOf(seat) === team ? score : 0), 0);

function finish(state: ShootoutState): void {
  const { mode, soldiers } = state;
  state.stage = "over";
  state.shells = [];
  note(state, { type: "over" });
  if (mode === "team") {
    const scores = [teamScore(soldiers, 0), teamScore(soldiers, 1)] as const;
    const best = Math.max(...scores);
    const winners = soldiers.filter((_, seat) => scores[teamOf(seat)] === best).length;
    state.places = soldiers.map((_, seat) => (scores[teamOf(seat)] === best ? 1 : 1 + winners));
    return;
  }
  // Bằng điểm thì ai chết ít hơn đứng trên.
  const worth = ({ score, deaths }: Soldier) => score * 1_000 - deaths;
  state.places = soldiers.map(
    (soldier) => 1 + soldiers.filter((other) => worth(other) > worth(soldier)).length,
  );
}
