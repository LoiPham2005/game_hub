import {
  CHAINS,
  TRAITS,
  attackOf,
  isAttack,
  lengthOf,
  type AttackKind,
  type FighterId,
} from "./moves";

/** Một nhịp của một võ sĩ, chưa tính va chạm. Server và phần đoán trước ở trình duyệt chạy chung. */
export const ARENA = 520;
export const BODY = 30;
export const SPECIAL_COST = 40;
export const ENERGY_MAX = 100;
export const GUARD_MAX = 100;
export const DASH_TICKS = 6;
const WALK = 13;
const RETREAT = 10;
const DASH = 29;
const JUMP = 41;
const JUMP_DRIFT = 15;
export const GRAVITY = 5.4;
const DOWN_TICKS = 13;
const RISE_TICKS = 6;
/** Bấm sớm hơn ngần này nhịp thì đòn được nhớ và tung ra ngay khi rảnh tay. */
const BUFFER = 5;

export type Button = "punch" | "kick" | "special";
export type Control = {
  x: -1 | 0 | 1;
  up: boolean;
  down: boolean;
  block: boolean;
  press: Button | null;
  dash: -1 | 0 | 1;
};
export const NEUTRAL: Control = {
  x: 0,
  up: false,
  down: false,
  block: false,
  press: null,
  dash: 0,
};

export type ActionKind =
  | AttackKind
  | "idle"
  | "walk"
  | "retreat"
  | "crouch"
  | "block"
  | "jump"
  | "land"
  | "dash"
  | "backdash"
  | "guarded"
  | "hurt"
  | "flung"
  | "down"
  | "rise"
  | "dizzy"
  | "win";

export type Fighter = {
  id: FighterId;
  x: number;
  /** Độ cao bàn chân so với mặt sàn. */
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  guard: number;
  energy: number;
  action: ActionKind;
  /** Đã ở trong động tác này bao nhiêu nhịp. */
  at: number;
  /** Choáng thì còn kéo dài tới nhịp nào của động tác. */
  until: number;
  /** Đòn đang tung đã trúng (hoặc bị đỡ) rồi. */
  landed: boolean;
  /** Đang bị dính liên hoàn bao nhiêu đòn. */
  taken: number;
  want: Button | null;
  wantFor: number;
};

const FREE: ReadonlySet<ActionKind> = new Set(["idle", "walk", "retreat", "crouch", "block"]);
export const isFree = ({ action }: Fighter) => FREE.has(action);
export const isAirborne = ({ y }: Fighter) => y > 0;

const round = (value: number) => Math.round(value * 10) / 10;

export function newFighter(id: FighterId, x: number, energy: number): Fighter {
  return {
    id,
    x,
    y: 0,
    vx: 0,
    vy: 0,
    face: x < 0 ? 1 : -1,
    hp: 100,
    guard: GUARD_MAX,
    energy,
    action: "idle",
    at: 0,
    until: 0,
    landed: false,
    taken: 0,
    want: null,
    wantFor: 0,
  };
}

export const enter = (
  fighter: Fighter,
  action: ActionKind,
  change: Partial<Fighter> = {},
): Fighter => ({ ...fighter, action, at: 0, until: 0, landed: false, ...change });

function attackFor(
  { energy }: Fighter,
  press: Button,
  down: boolean,
  from: AttackKind | null,
): AttackKind | null {
  if (press === "special") {
    if (energy >= ENERGY_MAX) return "super";
    return energy >= SPECIAL_COST ? "special" : null;
  }
  if (press === "kick") return down ? "sweep" : "kick";
  if (down) return "upper";
  return from === "jab1" ? "jab2" : from === "jab2" ? "jab3" : "jab1";
}

/** Tung đòn đang chờ nếu lúc này được phép. */
function strike(fighter: Fighter, control: Control): Fighter | null {
  const { want, action } = fighter;
  if (want === null) return null;
  const from = isAttack(action) ? action : null;
  const kind = attackFor(fighter, want, control.down, from);
  if (kind === null || (from && !CHAINS[from].includes(kind))) return null;
  const cost = kind === "super" ? ENERGY_MAX : kind === "special" ? SPECIAL_COST : 0;
  return enter(fighter, kind, { energy: fighter.energy - cost, want: null, wantFor: 0, vx: 0 });
}

function free(fighter: Fighter, control: Control, foeX: number): Fighter {
  const face = foeX === fighter.x ? fighter.face : foeX > fighter.x ? 1 : -1;
  const next = { ...fighter, face, taken: 0 };
  const struck = strike(next, control);
  if (struck) return struck;
  const { speed } = TRAITS[next.id];
  const keep = (action: ActionKind, vx: number): Fighter =>
    action === next.action ? { ...next, vx } : enter(next, action, { vx });
  if (control.up) {
    return enter(next, "jump", { vy: JUMP, vx: control.x * JUMP_DRIFT * speed, y: 0.1 });
  }
  if (control.dash !== 0) {
    const isForward = control.dash === face;
    return enter(next, isForward ? "dash" : "backdash", { vx: control.dash * DASH * speed });
  }
  if (control.block) return keep("block", 0);
  if (control.down) return keep("crouch", 0);
  if (control.x === 0) return keep("idle", 0);
  const isForward = control.x === face;
  return keep(isForward ? "walk" : "retreat", control.x * (isForward ? WALK : RETREAT) * speed);
}

export function advance(before: Fighter, control: Control, foeX: number): Fighter {
  let fighter: Fighter = {
    ...before,
    at: before.at + 1,
    want: control.press ?? (before.wantFor > 1 ? before.want : null),
    wantFor: control.press ? BUFFER : Math.max(0, before.wantFor - 1),
  };
  const { action, at, until, face } = fighter;

  if (FREE.has(action)) {
    fighter = free(fighter, control, foeX);
  } else if (isAttack(action)) {
    const attack = attackOf(fighter.id, action);
    const { lunge } = attack;
    if (action !== "airkick") {
      const isLunging = lunge && at >= lunge.from && at < lunge.to && !fighter.landed;
      fighter.vx = isLunging ? face * lunge.speed : fighter.vx * 0.5;
      // Hạc bay lên theo cú xoáy.
      if (fighter.id === "crane" && (action === "special" || action === "super")) {
        if (at === attack.startup - 1) fighter = { ...fighter, vy: 33, y: 0.1 };
      }
      const chained = fighter.landed && at > attack.startup ? strike(fighter, control) : null;
      if (chained) fighter = chained;
      else if (at >= lengthOf(attack)) fighter = free(enter(fighter, "idle"), control, foeX);
    }
  } else if (action === "jump") {
    if (fighter.want === "punch" || fighter.want === "kick") {
      fighter = enter(fighter, "airkick", { want: null, wantFor: 0 });
    }
  } else if (action === "dash" || action === "backdash") {
    const struck = at >= 2 && action === "dash" ? strike(fighter, control) : null;
    if (struck) fighter = struck;
    else if (at >= DASH_TICKS) fighter = free(enter(fighter, "idle"), control, foeX);
  } else if (action === "down") {
    fighter.vx *= 0.6;
    if (at >= DOWN_TICKS && fighter.hp > 0) fighter = enter(fighter, "rise", { taken: 0 });
  } else if (action === "rise") {
    if (at >= RISE_TICKS) fighter = free(enter(fighter, "idle"), control, foeX);
  } else if (action === "land") {
    if (at >= 2) fighter = free(enter(fighter, "idle"), control, foeX);
  } else if (action === "hurt" || action === "guarded" || action === "dizzy") {
    fighter.vx *= 0.72;
    if (at >= until) {
      const isHeld = action === "guarded" && control.block;
      fighter = isHeld ? enter(fighter, "block", { vx: 0 }) : free(fighter, control, foeX);
    }
  }
  return move(fighter);
}

function move(fighter: Fighter): Fighter {
  let { x, y, vy } = fighter;
  x = Math.max(-ARENA, Math.min(ARENA, x + fighter.vx));
  if (y > 0) {
    y += vy;
    vy -= GRAVITY;
    if (y <= 0) {
      const landed: Fighter = { ...fighter, x: round(x), y: 0, vy: 0 };
      if (fighter.action === "flung") return enter(landed, "down");
      // Cú xoáy của Hạc rơi xuống rồi vẫn phải thu đòn cho hết.
      if (fighter.action === "jump" || fighter.action === "airkick") {
        return enter(landed, "land", { vx: 0 });
      }
      return landed;
    }
  }
  return { ...fighter, x: round(x), y: round(y), vx: round(fighter.vx), vy: round(vy) };
}
