import type { BotLevel, Rng } from "../types";
import { clamp } from "./court";
import {
  IDLE,
  REACH,
  chaserOf,
  homeOf,
  meet,
  teamOf,
  toward,
  wobble,
  type BadmintonState,
  type Button,
  type Buttons,
} from "./rally";
import { pathOf } from "./shuttle";

type Skill = {
  pace: number;
  /** Số nhịp ngẩn ra sau khi đối phương đánh. */
  react: number;
  /** Đứng lệch chỗ đón cầu bao nhiêu mét. */
  error: number;
  /** Xác suất hụt hẳn một quả. */
  miss: number;
  /** Đánh sát góc và chọn cú hiểm tới đâu. */
  cunning: number;
};
export const SKILLS: Record<BotLevel | "mate", Skill> = {
  easy: { pace: 0.76, react: 8, error: 0.65, miss: 0.12, cunning: 0.25 },
  mate: { pace: 0.92, react: 4, error: 0.3, miss: 0.03, cunning: 0.6 },
  medium: { pace: 0.88, react: 5, error: 0.4, miss: 0.06, cunning: 0.55 },
  hard: { pace: 1, react: 2, error: 0.17, miss: 0.015, cunning: 0.92 },
};

/** Số ngẫu nhiên cố định cho cả một quả cầu, để máy không đổi ý mỗi nhịp. */
function steady(state: BadmintonState, index: number, salt: number): number {
  const seed = (state.last?.at ?? state.since) * 12.9898 + index * 78.233 + salt * 37.719;
  const value = Math.sin(seed) * 43758.5453;
  return value - Math.floor(value);
}

/** Máy nghĩ một nhịp cho người chơi `index`: trả về đúng những nút mà người thật cũng bấm được. */
export function think(state: BadmintonState, index: number, skill: Skill, rng: Rng): Buttons {
  if (state.stage === "serve") return index === state.server ? toServe(state, index, rng) : IDLE;
  const { players, tick, last, isDoubles } = state;
  const team = teamOf(index);
  const player = players[index]!;
  const isAttacking = ["smash", "thunder", "drive", "drop"].includes(last?.stroke ?? "");
  const goHome = (pace: number): Buttons => ({
    ...toward(player, homeOf(index, isDoubles, state.turn !== team && isAttacking), pace),
    shot: null,
  });
  if (state.turn !== team) return goHome(skill.pace * 0.9);
  if (tick - (last?.at ?? 0) < skill.react) return goHome(skill.pace * 0.4);

  const path = pathOf(state.shuttle);
  if (chaserOf(state, path) !== index) return goHome(skill.pace * 0.85);
  // Cầu ra ngoài rõ ràng thì tránh; máy kém hay đỡ nhầm.
  const landing = path.at(-1)!;
  const isOut = isLeaving(landing, isDoubles) > 0.35;
  if (isOut && steady(state, index, 5) < skill.cunning) return { ...IDLE };

  const wantsJump = steady(state, index, 3) < skill.cunning * 0.7;
  const spot = meet(player, path, team, wantsJump ? REACH.jump : REACH.high);
  const offX = (steady(state, index, 1) - 0.5) * 2 * skill.error;
  const offZ = (steady(state, index, 2) - 0.5) * 2 * skill.error;
  const run = toward(player, { x: spot.x + offX, z: spot.z + offZ }, skill.pace);
  if (player.swing || player.act === "whiff") return { ...run, shot: null };
  if (steady(state, index, 4) < skill.miss + (last?.stroke === "thunder" ? 0.3 : 0))
    return { ...run, shot: null };

  const top = wantsJump ? REACH.jump : REACH.high;
  const isComing = path
    .slice(0, 2)
    .some(
      ({ x, y, z }) =>
        y < top && y > 0.1 && Math.hypot(x - player.x, z - player.z) < REACH.far - 0.1,
    );
  if (!isComing) return { ...run, shot: null };
  return aimShot(state, index, path[0]!.y, wantsJump, skill, rng);
}

const isLeaving = ({ x, z }: { x: number; z: number }, isDoubles: boolean) =>
  Math.max(Math.abs(x) - 6.7, Math.abs(z) - (isDoubles ? 3.05 : 2.59));

function aimShot(
  state: BadmintonState,
  index: number,
  height: number,
  wantsJump: boolean,
  skill: Skill,
  rng: Rng,
): Buttons {
  const team = teamOf(index);
  const rivals = state.players.filter((_, other) => teamOf(other) !== team);
  const depth = rivals.reduce((sum, { x }) => sum + Math.abs(x), 0) / rivals.length;
  const mine = Math.abs(state.players[index]!.x);
  const isFull = state.fever[team] >= 100;
  // Điểm cho từng cú: đối phương đứng xa lưới thì bỏ nhỏ, áp lưới thì cao sâu, cầu cao thì đập.
  const appeal: Record<Button, number> = {
    smash: height > 1.9 ? (isFull ? 9 : 1.5 - mine * 0.14 + Number(wantsJump) * 0.6) : 0.25,
    drop: 0.2 + Math.max(0, depth - 3) * 0.55 - Math.max(0, mine - 4.5) * 0.12,
    clear: 0.55 + Math.max(0, 3.9 - depth) * 0.6 + (height < 0.8 ? 0.4 : 0),
  };
  let shot: Button = "clear";
  let best = -Infinity;
  for (const button of ["smash", "drop", "clear"] as const) {
    const score = appeal[button] * (0.35 + skill.cunning) + rng() * (1.7 - skill.cunning * 0.8);
    if (score > best) [shot, best] = [button, score];
  }
  // Đánh vào bên trống hơn.
  const crowd = rivals.reduce((sum, { z }) => sum + z, 0) / rivals.length;
  const open = Math.abs(crowd) > 0.25 ? -Math.sign(crowd) : rng() < 0.5 ? 1 : -1;
  const aim = clamp(open * skill.cunning * (0.55 + rng() * 0.5) + wobble(rng) * 0.35, -0.8, 0.8);
  return { x: 0, z: aim, shot };
}

function toServe(state: BadmintonState, index: number, rng: Rng): Buttons {
  const age = state.tick - state.since;
  if (age < 22 + steady(state, index, 7) * 22) return IDLE;
  const roll = rng();
  const shot: Button = roll < 0.45 ? "drop" : roll < 0.9 ? "clear" : "smash";
  return { x: 0, z: rng() * 1.6 - 0.8, shot };
}
