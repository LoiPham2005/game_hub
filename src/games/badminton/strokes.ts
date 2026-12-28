import type { Rng } from "../types";
import { JUMP_TICKS, LUNGE_TICKS, SWING_TICKS } from "./athlete";
import { DOUBLES_LONG_LINE, HALF_LENGTH, SHORT_LINE, clamp, rivalOf, sideOf } from "./court";
import {
  REACH,
  halfWidth,
  note,
  teamOf,
  wobble,
  type BadmintonState,
  type Button,
  type Stroke,
} from "./rally";
import { loft, strike, type Flight, type Spot } from "./shuttle";

/** Từ mức này là cú đánh chuẩn: nhanh hơn, sát vạch hơn, thêm nội lực. */
export const PERFECT = 0.82;
const THUNDER_SPEED = 52;

export function heat(state: BadmintonState, team: 0 | 1, amount: number): void {
  state.fever[team] = clamp(state.fever[team] + amount, 0, 100);
}

/** Nút bấm cộng với độ cao của cầu ra cú đánh nào. */
export function strokeFor(state: BadmintonState, index: number, button: Button): Stroke {
  const { shuttle, last, fever } = state;
  const { y } = shuttle;
  const isUnderFire = last?.stroke === "smash" || last?.stroke === "thunder";
  if (y >= 1.85) {
    if (button === "smash") return fever[teamOf(index)] >= 100 ? "thunder" : "smash";
    return button;
  }
  if (button === "smash") return y > 0.95 ? "drive" : "lift";
  if (button === "clear") return "lift";
  return isUnderFire ? "block" : "net";
}

function flightOf(
  from: Flight,
  stroke: Stroke,
  to: Spot,
  quality: number,
): { flight: Flight; speed: number } {
  const jump = from.y > REACH.high ? 4 : 0;
  const speeds: Partial<Record<Stroke, number>> = {
    smash: 27 + quality * 9 + jump,
    thunder: THUNDER_SPEED,
    drive: 17 + quality * 5,
  };
  const speed = speeds[stroke];
  const angles: Partial<Record<Stroke, number>> = {
    clear: 0.82,
    lift: 1.02,
    drop: 0.1,
    net: 0.72,
    block: 0.28,
  };
  const flight =
    speed === undefined
      ? loft(from, to, angles[stroke] ?? 0.4, stroke === "net" ? 0.12 : 0.2)
      : strike(from, to, speed, stroke === "drive" ? 0.16 : 0.08);
  return { flight, speed: Math.hypot(flight.vx, flight.vy, flight.vz) };
}

const DEPTH: Record<Stroke, number> = {
  smash: 4.9,
  thunder: 4.7,
  drive: 5.1,
  clear: HALF_LENGTH - 0.65,
  lift: HALF_LENGTH - 0.75,
  drop: 1.75,
  net: 0.95,
  block: 1.35,
  serve: 0,
};

/** `index` chạm được cầu: cầu bay sang sân bên kia, `aim` từ −1 tới 1 chọn bên. */
export function hit(
  state: BadmintonState,
  index: number,
  button: Button,
  aim: number,
  gap: number,
  rng: Rng,
): void {
  const { shuttle, players, last } = state;
  const player = players[index]!;
  const team = teamOf(index);
  const away = sideOf(rivalOf(team));
  const stroke = strokeFor(state, index, button);
  const late = state.tick - player.swing!.since;
  const isRunning = Math.hypot(player.vx, player.vz) > 3.4;
  const quality = clamp(
    1.02 -
      clamp((gap - 0.4) / 0.85, 0, 1) * 0.55 -
      Math.max(0, late - 3) * 0.05 -
      (isRunning ? 0.1 : 0) -
      (last?.stroke === "thunder" ? 0.4 : last?.stroke === "smash" ? 0.16 : 0) -
      (shuttle.y < 0.5 ? 0.12 : 0),
    0.05,
    1,
  );
  const slip = 1 - quality;
  const half = halfWidth(state.isDoubles);
  const spread = 0.3 + slip * 1.8;
  const to = {
    x: away * Math.max(0.5, DEPTH[stroke] + wobble(rng) * spread),
    z: aim * (half - 0.38) + wobble(rng) * spread * 0.85,
  };
  const { flight, speed } = flightOf(shuttle, stroke, to, quality);
  // Đánh gượng thì hụt lực: cầu ngắn đi, có khi rúc lưới.
  const loss = 1 - Math.max(0, slip - 0.22) * rng() * 0.34;
  Object.assign(shuttle, flight, {
    vx: flight.vx * loss,
    vy: flight.vy * loss,
    vz: flight.vz * loss,
  });

  const isJump = shuttle.y > REACH.high;
  const isLunge = gap > REACH.near + 0.12 && shuttle.y < 1.5;
  Object.assign(player, {
    swing: null,
    act: isJump ? "jump" : isLunge ? "lunge" : "swing",
    left: isJump ? JUMP_TICKS : isLunge ? LUNGE_TICKS : SWING_TICKS,
  });
  state.last = { player: index, stroke, at: state.tick };
  state.turn = rivalOf(team);
  state.hits += 1;
  if (stroke === "thunder") state.fever[team] = 0;
  else heat(state, team, quality >= PERFECT ? 6 : 2);
  if (stroke === "smash" || stroke === "thunder") {
    state.smashes[team] += 1;
    if (speed > state.best.speed) state.best = { ...state.best, speed, speedBy: index };
  }
  note(state, "hit", { player: index, stroke, quality, speed });
}

/** Giao cầu chéo sân: bỏ nhỏ là giao ngắn, cao sâu là giao dài, đập là giao nhanh. */
export function serve(state: BadmintonState, button: Button, aim: number, rng: Rng): void {
  const { server, shuttle, players, isDoubles } = state;
  const team = teamOf(server);
  const away = sideOf(rivalOf(team));
  const box = -Math.sign(players[server]!.z || 1);
  const half = halfWidth(isDoubles);
  const long = (isDoubles ? DOUBLES_LONG_LINE : HALF_LENGTH) - 0.45;
  // `aim` cùng phía với ô nhận thì ra góc ngoài, ngược lại thì vào sát vạch giữa.
  const z = box * clamp(half * 0.45 + aim * box * half * 0.42 + wobble(rng) * 0.2, 0.2, half - 0.3);
  const x = away * (button === "drop" ? SHORT_LINE + 0.35 : long + wobble(rng) * 0.3);
  const flight =
    button === "drop"
      ? loft(shuttle, { x, z }, 0.3, 0.14)
      : button === "clear"
        ? loft(shuttle, { x, z }, 1.05)
        : loft(shuttle, { x: x * 0.93, z }, 0.42, 0.3);
  Object.assign(shuttle, flight);
  Object.assign(players[server]!, { act: "swing", left: SWING_TICKS, swing: null });
  state.last = { player: server, stroke: "serve", at: state.tick };
  state.turn = rivalOf(team);
  state.hits = 1;
  note(state, "serve", { player: server, stroke: "serve", quality: 0.7, speed: 10 });
}
