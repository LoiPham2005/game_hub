import { randomInt } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import {
  ARENA,
  BODY,
  ENERGY_MAX,
  GUARD_MAX,
  NEUTRAL,
  advance,
  enter,
  isAirborne,
  isFree,
  newFighter,
  type Control,
  type Fighter,
} from "./fighter";
import { FIGHTERS, TRAITS, attackOf, isAttack, type Attack, type FighterId } from "./moves";

export const TICK_MS = 50;
export const PICK_TICKS = 200;
/** Máy đợi người chọn trước, quá ngần này nhịp thì tự chọn. */
export const BOT_PICK_TICKS = 80;
export const INTRO_TICKS = 50;
export const ROUND_TICKS = 1_200;
const KO_TICKS = 56;
/** Trong lúc hạ gục, người thắng đứng tạo dáng sau ngần này nhịp. */
const POSE_AFTER = 24;
const START_X = 150;
const START_ENERGY = 20;
const MAX_ROUNDS = 5;
const QUEUE_MAX = 5;
const EVENT_TICKS = 12;
const COMBO_MAX = 8;
/** Mất lệnh thì giữ nguyên phím đang đè thêm ngần này nhịp rồi mới buông. */
const HOLD_TICKS = 4;

export const STAGES = ["temple", "rooftop", "bamboo"] as const;
export type StageId = (typeof STAGES)[number];

export type BrawlMove =
  { type: "pick"; fighter: FighterId } | ({ type: "control"; seq: number } & Control);
type Command = Extract<BrawlMove, { type: "control" }>;

export type Fireball = {
  id: number;
  seat: number;
  x: number;
  y: number;
  vx: number;
  isSuper: boolean;
};

export type BrawlEvent = { id: number; tick: number } & (
  | {
      type: "hit";
      by: number;
      seat: number;
      x: number;
      y: number;
      damage: number;
      combo: number;
      isBlocked: boolean;
      isHeavy: boolean;
    }
  | { type: "break"; seat: number }
  | { type: "clash"; x: number; y: number }
  | { type: "super"; seat: number }
  | { type: "round"; winner: number | null; isPerfect: boolean; byTime: boolean }
);

export type Phase = "pick" | "intro" | "fight" | "ko" | "over";
export type BrawlState = {
  tick: number;
  stage: StageId;
  phase: Phase;
  /** Nhịp bắt đầu của chặng này. */
  since: number;
  /** Hiệp này còn bao nhiêu nhịp. */
  clock: number;
  round: number;
  winsNeeded: number;
  wins: number[];
  picks: (FighterId | null)[];
  fighters: Fighter[];
  fireballs: Fireball[];
  events: BrawlEvent[];
  controls: { queue: Command[]; ack: number; held: Control; missed: number }[];
  nextId: number;
  places: number[] | null;
};
export type BrawlView = Omit<BrawlState, "controls" | "nextId"> & { acks: number[] };

type NewEvent = BrawlEvent extends infer E
  ? E extends BrawlEvent
    ? Omit<E, "id" | "tick">
    : never
  : never;

/** Ghế 0 luôn đứng bên trái. */
const lineUp = (picks: readonly (FighterId | null)[], energy: readonly number[]) =>
  picks.map((pick, seat) =>
    newFighter(pick ?? "dragon", seat === 0 ? -START_X : START_X, energy[seat]!),
  );

export function createBrawlState(winsNeeded: number, stage: StageId): BrawlState {
  const picks = [null, null];
  return {
    tick: 0,
    stage,
    phase: "pick",
    since: 0,
    clock: ROUND_TICKS,
    round: 1,
    winsNeeded,
    wins: [0, 0],
    picks,
    fighters: lineUp(picks, [START_ENERGY, START_ENERGY]),
    fireballs: [],
    events: [],
    controls: picks.map(() => ({ queue: [], ack: 0, held: NEUTRAL, missed: 0 })),
    nextId: 1,
    places: null,
  };
}

export function applyBrawlMove(state: BrawlState, seat: number, move: BrawlMove): BrawlState {
  if (state.phase === "over") throw new IllegalMoveError("invalidMove");
  if (move.type === "pick") {
    // Chọn trễ hoặc bấm hai lần thì bỏ qua cho êm.
    if (state.phase !== "pick" || state.picks[seat] !== null) return state;
    const picks = state.picks.with(seat, move.fighter);
    return { ...state, picks, fighters: lineUp(picks, [START_ENERGY, START_ENERGY]) };
  }
  const own = state.controls[seat]!;
  if (state.phase === "pick" || move.seq <= (own.queue.at(-1)?.seq ?? own.ack)) return state;
  const queue = [...own.queue, move].slice(-QUEUE_MAX);
  return { ...state, controls: state.controls.with(seat, { ...own, queue }) };
}

const goTo = (state: BrawlState, phase: Phase, change: Partial<BrawlState> = {}): BrawlState => ({
  ...state,
  phase,
  since: state.tick,
  ...change,
});

export function tickBrawl(before: BrawlState, rng: Rng): BrawlState {
  const tick = before.tick + 1;
  let state: BrawlState = {
    ...before,
    tick,
    events: before.events.filter((event) => event.tick > tick - EVENT_TICKS),
  };
  const spent = tick - state.since;
  if (state.phase === "over") return state;
  if (state.phase === "pick") {
    if (spent < PICK_TICKS && state.picks.includes(null)) return state;
    const picks = state.picks.map((pick) => pick ?? FIGHTERS[randomInt(rng, FIGHTERS.length)]!);
    const fighters = lineUp(picks, [START_ENERGY, START_ENERGY]);
    return goTo(state, "intro", { picks, fighters });
  }
  state = fight(state);
  if (state.phase === "intro" && spent >= INTRO_TICKS) return goTo(state, "fight");
  if (state.phase === "fight") return judge({ ...state, clock: state.clock - 1 });
  if (state.phase === "ko" && spent >= KO_TICKS) return nextRound(state);
  return state;
}

/** Lệnh của nhịp này. Ngoài lúc đánh thì vẫn nhận lệnh cho khớp số thứ tự nhưng không ai cử động. */
function takeControls(state: BrawlState): { controls: BrawlState["controls"]; inputs: Control[] } {
  const inputs: Control[] = [];
  const controls = state.controls.map((own) => {
    // Lệnh tới dồn thì gộp bớt lệnh cũ, nhưng không được làm rơi cú bấm nào.
    let { queue } = own;
    while (queue.length > 3) {
      const [first, second, ...rest] = queue as [Command, Command, ...Command[]];
      queue = [{ ...second, press: second.press ?? first.press }, ...rest];
    }
    const [command, ...rest] = queue;
    if (!command) {
      const held = own.missed < HOLD_TICKS ? own.held : NEUTRAL;
      inputs.push(held);
      return { ...own, held, missed: own.missed + 1 };
    }
    inputs.push(command);
    const { x, down, block } = command;
    return {
      queue: rest,
      ack: command.seq,
      held: { ...NEUTRAL, x, down, block },
      missed: 0,
    };
  });
  return { controls, inputs: state.phase === "fight" ? inputs : inputs.map(() => NEUTRAL) };
}

function fight(state: BrawlState): BrawlState {
  const { controls, inputs } = takeControls(state);
  let { nextId } = state;
  const events = [...state.events];
  const tell = (event: NewEvent) => void events.push({ ...event, id: nextId++, tick: state.tick });

  const [a, b] = state.fighters as [Fighter, Fighter];
  let fighters: Fighter[] = [advance(a, inputs[0]!, b.x), advance(b, inputs[1]!, a.x)];
  if (state.phase === "ko" && state.tick - state.since === POSE_AFTER) {
    fighters = fighters.map((fighter) =>
      fighter.hp > 0 && !isAirborne(fighter) ? enter(fighter, "win", { vx: 0 }) : fighter,
    );
  }
  fighters = separate(fighters);

  let fireballs = state.fireballs.map((ball) => ({ ...ball, x: ball.x + ball.vx }));
  fighters.forEach(({ id, action, at, face, x }, seat) => {
    if (action === "super" && at === 0) tell({ type: "super", seat });
    if (id !== "dragon" || (action !== "special" && action !== "super")) return;
    if (at !== attackOf(id, action).startup) return;
    const isSuper = action === "super";
    fireballs.push({
      id: nextId++,
      seat,
      x: x + face * 62,
      y: 105,
      vx: face * (isSuper ? 34 : 25),
      isSuper,
    });
  });

  const blows: { by: number; attack: Attack; x: number; y: number; ball?: number }[] = [];
  fighters.forEach((fighter, by) => {
    const foe = fighters[1 - by]!;
    const attack = strikeOf(fighter);
    if (!attack || !canBeHit(foe)) return;
    const reach = attack.reach + TRAITS[fighter.id].reach + BODY;
    const ahead = (foe.x - fighter.x) * fighter.face;
    if (ahead < -BODY || ahead > reach) return;
    const [low, high] = [fighter.y + attack.low, fighter.y + attack.high];
    const [foot, top] = bodySpan(foe);
    if (high < foot || low > top) return;
    const y = (Math.max(low, foot) + Math.min(high, top)) / 2;
    blows.push({ by, attack, x: foe.x - fighter.face * BODY * 0.6, y });
  });
  for (const ball of fireballs) {
    const foe = fighters[1 - ball.seat]!;
    if (!canBeHit(foe)) continue;
    const size = ball.isSuper ? 62 : 26;
    const [foot, top] = bodySpan(foe);
    const isNear = Math.abs(foe.x - ball.x) < BODY + size;
    if (!isNear || ball.y + size < foot || ball.y - size > top) continue;
    const attack = attackOf("dragon", ball.isSuper ? "super" : "special");
    blows.push({ by: ball.seat, attack, x: ball.x, y: ball.y, ball: ball.id });
  }
  const spentBalls = new Set(blows.flatMap(({ ball }) => (ball === undefined ? [] : [ball])));

  // Hai quả cầu gặp nhau thì nổ, quả lớn đi tiếp.
  for (const ball of fireballs) {
    const other = fireballs.find(
      (each) => each.seat !== ball.seat && Math.abs(each.x - ball.x) < 50 && ball.seat === 0,
    );
    if (!other) continue;
    tell({ type: "clash", x: (ball.x + other.x) / 2, y: ball.y });
    if (ball.isSuper === other.isSuper || other.isSuper) spentBalls.add(ball.id);
    if (ball.isSuper === other.isSuper || ball.isSuper) spentBalls.add(other.id);
  }
  fireballs = fireballs.filter(({ id, x }) => !spentBalls.has(id) && Math.abs(x) < ARENA + 90);

  if (state.phase === "fight") {
    // Tính hết đòn rồi mới áp, nên hai người đánh trúng nhau cùng lúc thì cùng dính.
    for (const blow of blows) fighters = land(fighters, blow, tell);
  }
  fighters = fighters.map((fighter) =>
    isFree(fighter) && fighter.action !== "block" && fighter.guard < GUARD_MAX
      ? { ...fighter, guard: Math.min(GUARD_MAX, fighter.guard + 0.7) }
      : fighter,
  );
  return { ...state, controls, fighters, fireballs, events, nextId };
}

/** Đòn đang ở đúng lúc chạm người, chưa trúng ai. */
function strikeOf(fighter: Fighter): Attack | null {
  const { action, at, landed, id } = fighter;
  if (!isAttack(action) || landed) return null;
  const attack = attackOf(id, action);
  const isActive = at >= attack.startup && at < attack.startup + attack.active;
  return isActive && attack.reach > 0 ? attack : null;
}

function canBeHit({ action, at, id, hp }: Fighter): boolean {
  if (hp <= 0 || action === "down" || action === "rise" || action === "win") return false;
  if (action === "backdash" && at < 4) return false;
  return !isAttack(action) || at >= (attackOf(id, action).safeFor ?? 0);
}

const bodySpan = ({ y, action }: Fighter): [number, number] => {
  if (action === "crouch" || action === "sweep") return [y, y + 92];
  if (action === "flung") return [y - 25, y + 95];
  return [y + (y > 0 ? 25 : 0), y + 165];
};

function land(
  fighters: Fighter[],
  { by, attack, x, y, ball }: { by: number; attack: Attack; x: number; y: number; ball?: number },
  tell: (event: NewEvent) => void,
): Fighter[] {
  const seat = 1 - by;
  const attacker = fighters[by]!;
  const foe = fighters[seat]!;
  const way = ball === undefined ? attacker.face : foe.x >= attacker.x ? 1 : -1;
  const isBlocked = foe.action === "block" || foe.action === "guarded";
  const isHeavy = attack.damage >= 10;
  const power = attack.damage * TRAITS[attacker.id].power;
  const damage = isBlocked
    ? Math.max(1, Math.round(power * 0.12))
    : Math.max(1, Math.round(power * 0.86 ** foe.taken));
  // Đòn đỡ được thì không ai chết vì nó.
  const hp = Math.max(isBlocked ? 1 : 0, foe.hp - damage);
  const taken = isBlocked ? 0 : foe.taken + 1;
  tell({ type: "hit", by, seat, x, y, damage, combo: taken, isBlocked, isHeavy });

  const isPaid = attacker.action === "special" || attacker.action === "super" || ball !== undefined;
  const gain = isPaid ? 0 : isBlocked ? 4 : damage * 1.5;
  const charged = {
    ...attacker,
    landed: ball === undefined ? true : attacker.landed,
    energy: Math.min(ENERGY_MAX, attacker.energy + gain),
  };
  const base: Fighter = {
    ...foe,
    hp,
    taken,
    face: way === 1 ? -1 : 1,
    energy: Math.min(ENERGY_MAX, foe.energy + damage * 0.9),
    want: null,
    wantFor: 0,
  };

  let next: Fighter;
  if (isBlocked) {
    const guard = foe.guard - attack.guard;
    if (guard <= 0) {
      tell({ type: "break", seat });
      next = enter(base, "dizzy", { guard: GUARD_MAX, until: 30, vx: way * 14 });
    } else next = enter(base, "guarded", { guard, until: 5, vx: way * attack.push * 0.8 });
  } else if (hp === 0 || attack.effect === "launch" || isAirborne(foe) || taken >= COMBO_MAX) {
    const lift = hp === 0 ? 24 : attack.effect === "launch" ? 36 : 17;
    next = enter(base, "flung", { y: foe.y + 0.1, vy: lift, vx: way * Math.max(8, attack.push) });
  } else if (attack.effect === "fall") {
    next = enter(base, "flung", { y: 0.1, vy: 13, vx: way * attack.push });
  } else {
    next = enter(base, "hurt", { until: attack.stun, vx: way * attack.push });
  }
  // Ép góc sàn thì người đánh bị đẩy ngược ra, không kẹp mãi được.
  if (ball === undefined && Math.abs(foe.x) > ARENA - 25 && !isAirborne(attacker)) {
    charged.vx = -way * attack.push * 0.7;
  }
  return by === 0 ? [charged, next] : [next, charged];
}

/** Hai người không đứng chồng lên nhau, trừ khi một người đang bay qua đầu. */
function separate(fighters: Fighter[]): Fighter[] {
  const [a, b] = fighters as [Fighter, Fighter];
  if (a.action === "down" || b.action === "down" || Math.abs(a.y - b.y) > 105) return fighters;
  const overlap = BODY * 2 - Math.abs(a.x - b.x);
  if (overlap <= 0) return fighters;
  const side = a.x === b.x ? -a.face : a.x < b.x ? -1 : 1;
  const place = (x: number) => Math.max(-ARENA, Math.min(ARENA, x));
  const ax = place(a.x + (side * overlap) / 2);
  const bx = place(ax - side * BODY * 2);
  return [
    { ...a, x: place(bx + side * BODY * 2) },
    { ...b, x: bx },
  ];
}

function judge(state: BrawlState): BrawlState {
  const [a, b] = state.fighters as [Fighter, Fighter];
  const isTimeUp = state.clock <= 0;
  if (a.hp > 0 && b.hp > 0 && !isTimeUp) return state;
  const winner = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
  const event: BrawlEvent = {
    id: state.nextId,
    tick: state.tick,
    type: "round",
    winner,
    isPerfect: winner !== null && state.fighters[winner]!.hp === 100,
    byTime: isTimeUp && a.hp > 0 && b.hp > 0,
  };
  return goTo(state, "ko", {
    wins: state.wins.map((count, seat) => count + Number(seat === winner)),
    events: [...state.events, event],
    nextId: state.nextId + 1,
    fireballs: [],
  });
}

function nextRound(state: BrawlState): BrawlState {
  const [a, b] = state.wins as [number, number];
  if (Math.max(a, b) >= state.winsNeeded || state.round >= MAX_ROUNDS) {
    return goTo(state, "over", { places: a === b ? [1, 1] : a > b ? [1, 2] : [2, 1] });
  }
  // Người thua hiệp trước được giữ nộ, có cơ hội lật lại.
  const energy = state.fighters.map((fighter) =>
    Math.max(START_ENERGY, Math.round(fighter.energy)),
  );
  return goTo(state, "intro", {
    round: state.round + 1,
    clock: ROUND_TICKS,
    fighters: lineUp(state.picks, energy),
  });
}

export function viewBrawl({ controls, nextId: _nextId, ...state }: BrawlState): BrawlView {
  return { ...state, acks: controls.map(({ ack }) => ack) };
}
