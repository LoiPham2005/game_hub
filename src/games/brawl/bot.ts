import type { BotLevel, Rng } from "../types";
import { NEUTRAL, SPECIAL_COST, isAirborne, isFree, type Control } from "./fighter";
import type { BrawlMove, BrawlState } from "./logic";
import { FIGHTERS, attackOf, isAttack, lengthOf } from "./moves";
import { randomInt } from "../rng";

type Skill = {
  /** Đối thủ ra đòn được mấy nhịp thì mới kịp nhận ra. */
  reaction: number;
  /** Khả năng đỡ một đòn đã nhìn thấy. */
  defends: number;
  /** Khả năng ra tay mỗi nhịp khi đã vừa tầm. */
  attacks: number;
  /** Khả năng nối đòn khi đòn trước đã trúng. */
  chains: number;
  /** Có chờ đối thủ đánh hụt để phản đòn không. */
  punishes: number;
  special: number;
};
const SKILLS: Record<BotLevel, Skill> = {
  easy: { reaction: 6, defends: 0.2, attacks: 0.05, chains: 0.2, punishes: 0.08, special: 0.02 },
  medium: { reaction: 4, defends: 0.55, attacks: 0.11, chains: 0.6, punishes: 0.3, special: 0.06 },
  hard: { reaction: 3, defends: 0.84, attacks: 0.17, chains: 0.95, punishes: 0.75, special: 0.13 },
};

/** Số giả ngẫu nhiên giữ nguyên trong vài nhịp, để máy có ý định chứ không giật cục. */
function mood(state: BrawlState, seat: number, span: number, salt: number): number {
  let hash = Math.floor(state.tick / span) * 73_856_093 + seat * 19_349_663 + salt * 83_492_791;
  hash = Math.imul(hash ^ (hash >>> 13), 1_274_126_177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4_294_967_296;
}

export function chooseBrawlMove(
  state: BrawlState,
  seat: number,
  level: BotLevel,
  rng: Rng,
): BrawlMove {
  if (state.phase === "pick") {
    // Chọn khác đối thủ cho trận đấu đỡ giống nhau.
    const others = FIGHTERS.filter((id) => !state.picks.includes(id));
    return { type: "pick", fighter: others[randomInt(rng, others.length)]! };
  }
  const { ack, queue } = state.controls[seat]!;
  const seq = (queue.at(-1)?.seq ?? ack) + 1;
  return { type: "control", seq, ...decide(state, seat, SKILLS[level], rng) };
}

function decide(state: BrawlState, seat: number, skill: Skill, rng: Rng): Control {
  const [me, foe] = [state.fighters[seat]!, state.fighters[1 - seat]!];
  const toward = foe.x >= me.x ? 1 : -1;
  const gap = Math.abs(foe.x - me.x);
  const go = (change: Partial<Control>): Control => ({ ...NEUTRAL, ...change });
  if (state.phase !== "fight") return NEUTRAL;

  // Đòn đã trúng: nối tiếp.
  if (isAttack(me.action)) {
    if (!me.landed || me.want || rng() > skill.chains) return NEUTRAL;
    if (me.action === "jab1") return go({ press: "punch" });
    if (me.action === "jab2") return go({ press: rng() < 0.5 ? "punch" : "kick" });
    if (me.energy >= SPECIAL_COST && rng() < 0.6) return go({ press: "special" });
    return NEUTRAL;
  }
  if (isAirborne(me)) {
    const isClose = gap < 120 && me.y < 120 && me.vy < 5;
    return go({ press: isClose && rng() < skill.attacks * 4 ? "kick" : null });
  }
  if (!isFree(me)) return NEUTRAL;

  // Cầu lửa đang tới: nhảy qua hoặc đỡ.
  const ball = state.fireballs.find(
    ({ seat: owner, x, vx }) => owner !== seat && (me.x - x) * vx > 0 && Math.abs(me.x - x) < 190,
  );
  if (ball && mood(state, seat, 12, 1) < skill.defends) {
    if (mood(state, seat, 12, 2) < 0.45 && !ball.isSuper) return go({ up: true, x: toward });
    return go({ block: true });
  }

  if (isAttack(foe.action)) {
    const attack = attackOf(foe.id, foe.action);
    const isSeen = foe.at >= skill.reaction;
    const isDone = foe.at >= attack.startup + attack.active && foe.action !== "airkick";
    const isInReach = gap < attack.reach + 90 + (attack.lunge ? 110 : 0);
    if (isSeen && !isDone && isInReach && mood(state, seat, 9, 3) < skill.defends) {
      return go({ block: true });
    }
    // Đánh hụt: còn đang thu đòn thì xông vào.
    if (isDone && isSeen && lengthOf(attack) - foe.at > 3 && rng() < skill.punishes) {
      if (gap < 105) return go({ press: "punch" });
      if (gap < 150) return go({ press: "kick" });
      if (gap < 230) return go({ dash: toward });
    }
  }
  if (foe.action === "dizzy" && gap < 110) return go({ press: "punch" });
  if (foe.action === "dizzy") return go({ x: toward });
  // Đối thủ nhảy vào: móc lên.
  if (isAirborne(foe) && foe.action !== "flung" && gap < 105 && foe.vy < 8) {
    if (rng() < skill.punishes * 0.7) return go({ press: "punch", down: true });
  }
  if (foe.action === "down" || foe.action === "rise") {
    return go({ x: gap < 130 ? (-toward as 1 | -1) : 0 });
  }

  if (me.energy >= SPECIAL_COST && rng() < skill.special) {
    const isReady =
      me.id === "dragon"
        ? gap > 170
        : me.id === "monkey"
          ? gap < 280
          : gap < (me.id === "tiger" ? 230 : 100);
    if (isReady) return go({ press: "special" });
  }
  if (gap < 112 && rng() < skill.attacks * 1.6) {
    const roll = rng();
    if (foe.action === "block")
      return go(roll < 0.6 ? { press: "kick", down: true } : { press: "kick" });
    if (roll < 0.62) return go({ press: "punch" });
    if (roll < 0.82) return go({ press: "kick" });
    return go({ press: "kick", down: true });
  }
  if (gap < 150 && rng() < skill.attacks) return go({ press: "kick" });

  // Đi lại: tiến lui thất thường quanh tầm đá.
  const intent = mood(state, seat, 11, 4);
  if (gap > 330 && intent < 0.25) return go({ dash: toward });
  if (gap > 170)
    return go(intent < 0.08 ? { up: true, x: toward } : { x: intent < 0.86 ? toward : 0 });
  if (intent < 0.5) return go({ x: toward });
  if (intent < 0.75) return go({ x: -toward as 1 | -1 });
  if (intent < 0.79) return go({ up: true, x: toward });
  return NEUTRAL;
}
