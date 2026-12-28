import type { BotLevel, Rng } from "../types";
import {
  WALK_TICKS,
  isGood,
  strikerOf,
  type Call,
  type CallWord,
  type ClaypotMove,
  type ClaypotState,
} from "./logic";
import { REACH, potAt, potUnderStick, wrapAngle, type PotKind } from "./yard";

/** Người hô thật mà nhầm. */
const SLIP: Record<BotLevel, number> = { easy: 0.2, medium: 0.08, hard: 0.02 };
/** Kẻ phá đám nói thật để lấy lòng tin, chỉ khi còn ở xa. */
const HONEST: Record<BotLevel, number> = { easy: 0, medium: 0.25, hard: 0.45 };

export function chooseClaypotMove(
  state: ClaypotState,
  seat: number,
  level: BotLevel,
  rng: Rng,
): ClaypotMove {
  if (seat === strikerOf(state)) return strike(state, level);
  const { word, distance } = truth(state);
  if (!state.foes[seat])
    return { type: "call", word: rng() < SLIP[level] ? lie(state, word, distance, rng) : word };
  const isHonest = distance > 3 && rng() < HONEST[level];
  return { type: "call", word: isHonest ? word : lie(state, word, distance, rng) };
}

/** Lời hô dẫn tới niêu gần nhất trong số muốn trúng, và còn cách nó bao xa. */
export function truth(
  { pose, pots, tick }: ClaypotState,
  isWanted: (kind: PotKind) => boolean = isGood,
): { word: CallWord; distance: number } {
  const under = potUnderStick(pose, pots, tick);
  const targets = pots
    .filter(({ kind }) => isWanted(kind))
    .map((pot) => {
      const [dx, dz] = [potAt(pot, tick) - pose.x, -pose.z];
      const distance = Math.hypot(dx, dz);
      const angle = wrapAngle(Math.atan2(dx, -dz) - pose.heading);
      const bonus = pot.kind === "gold" ? 0.8 : 0;
      return { distance, angle, cost: distance + Math.abs(angle) * 1.3 - bonus };
    })
    .toSorted((a, b) => a.cost - b.cost);
  const { distance, angle } = targets[0]!;
  if (under !== null && isWanted(pots[under]!.kind)) return { word: "hit", distance };
  const slack = distance > 3 ? 0.35 : 0.24;
  if (Math.abs(angle) > slack) return { word: angle < 0 ? "left" : "right", distance };
  return { word: distance < REACH ? "back" : "forward", distance };
}

function lie(state: ClaypotState, word: CallWord, distance: number, rng: Rng): CallWord {
  const under = potUnderStick(state.pose, state.pots, state.tick);
  // Gậy đang chĩa vào niêu bột, niêu nước: giục đập ngay. Chưa thì dụ sang đó.
  if (under !== null && !isGood(state.pots[under]!.kind)) return "hit";
  const lure = truth(state, (kind) => !isGood(kind)).word;
  if (lure !== word && rng() < 0.5) return lure;
  if (word === "hit") return rng() < 0.5 ? "forward" : rng() < 0.5 ? "left" : "right";
  if (distance < 3.2 && rng() < 0.4) return "hit";
  if (word === "left") return "right";
  if (word === "right") return "left";
  return rng() < 0.5 ? "left" : "right";
}

const RECENT = 26;
/** Hai người hô cách nhau dưới ngần này nhịp thì so được với nhau. */
const TOGETHER = 16;

/** Ai hay hô trùng với số đông thì đáng tin hơn. Chỉ dùng thứ người bịt mắt nghe được. */
export function trustOf(calls: readonly Call[], seat: number): number {
  let [agree, disagree] = [0, 0];
  for (const mine of calls) {
    if (mine.seat !== seat) continue;
    for (const other of calls) {
      if (other.seat === seat || Math.abs(other.tick - mine.tick) > TOGETHER) continue;
      if (other.word === mine.word) agree++;
      else disagree++;
    }
  }
  return (1 + agree) / (2 + agree + disagree);
}

function strike({ calls, tick, since }: ClaypotState, level: BotLevel): ClaypotMove {
  const votes = new Map<CallWord, number>();
  let total = 0;
  const latest = new Map<number, Call>();
  for (const call of calls) if (tick - call.tick <= RECENT) latest.set(call.seat, call);
  for (const { seat, word } of latest.values()) {
    const trust = level === "easy" ? 0.5 : trustOf(calls, seat) ** (level === "hard" ? 3 : 1.5);
    votes.set(word, (votes.get(word) ?? 0) + trust);
    total += trust;
  }
  const [word, weight] = [...votes].toSorted((a, b) => b[1] - a[1])[0] ?? ["stop", 0];
  const isLate = tick - since > WALK_TICKS * 0.85;
  if (word === "hit" && (weight / total > (level === "easy" ? 0.34 : 0.5) || isLate))
    return { type: "swing" };
  switch (word) {
    case "left":
      return { type: "steer", turn: -1, walk: 0, ticks: 5 };
    case "right":
      return { type: "steer", turn: 1, walk: 0, ticks: 5 };
    case "forward":
      return { type: "steer", turn: 0, walk: 1, ticks: 9 };
    case "back":
      return { type: "steer", turn: 0, walk: -1, ticks: 6 };
    default:
      return { type: "steer", turn: 0, walk: 0, ticks: 6 };
  }
}
