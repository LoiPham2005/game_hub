import type { Rng } from "../types";
import type { Body, Stick } from "./athlete";
import { RUN_SPEED } from "./athlete";
import {
  DOUBLES_HALF,
  HALF_LENGTH,
  SINGLES_HALF,
  STEP,
  sideOf,
  type Team,
  type VenueId,
} from "./court";
import { pathOf, type Flight, type Path, type Spot } from "./shuttle";

export const teamOf = (index: number): Team => (index % 2 === 0 ? 0 : 1);

export const SHOTS = ["smash", "clear", "drop"] as const;
/** Ba nút: đập, đánh cao sâu, bỏ nhỏ. */
export type Button = (typeof SHOTS)[number];
/** `x`, `z` là hướng cần gạt theo mặt sân. `shot` là nút vừa bấm ở nhịp này. */
export type BadmintonMove = { seq: number; x: number; z: number; shot: Button | null };
export type Buttons = Omit<BadmintonMove, "seq">;

/** Cú đánh thật sự ra được, tuỳ độ cao lúc chạm cầu. */
export type Stroke =
  "smash" | "thunder" | "clear" | "lift" | "drop" | "net" | "drive" | "serve" | "block";

export type Swing = {
  shot: Button;
  since: number;
  /** Cần gạt lúc bấm: hướng muốn đánh sang. */
  aim: number;
};
export type Player = Body & {
  /** Ghế điều khiển, `null` là máy đánh cặp cho đủ người. */
  seat: number | null;
  swing: Swing | null;
};

export type MatchEvent = {
  id: number;
  tick: number;
  type: "hit" | "whiff" | "net" | "tape" | "land" | "serve" | "point" | "matchPoint" | "over";
  player: number | null;
  stroke: Stroke | null;
  /** 0 tới 1: chạm cầu chuẩn tới đâu. */
  quality: number;
  /** Tốc độ lúc rời vợt, m/s. */
  speed: number;
  x: number;
  y: number;
  z: number;
};

export type Verdict = {
  team: Team;
  /** Vì sao có điểm: rơi trong sân, ra ngoài, hay vướng lưới. */
  reason: "in" | "out" | "net";
  /** Người đánh cú cuối cùng. */
  by: number;
  stroke: Stroke;
  spot: Spot;
  /** Cách vạch gần nhất bao nhiêu mét. */
  margin: number;
  hits: number;
};

export type SeatPlay = {
  queue: BadmintonMove[];
  credit: number;
  missed: number;
  ack: number;
  held: Buttons;
};
export type Stage = "intro" | "serve" | "rally" | "point" | "over";

export type BadmintonState = {
  venue: VenueId;
  target: number;
  tick: number;
  stage: Stage;
  since: number;
  until: number;
  isDoubles: boolean;
  players: Player[];
  shuttle: Flight;
  /** Đội phải đánh quả tiếp theo; người vừa đánh và cú vừa đánh. */
  turn: Team;
  last: { player: number; stroke: Stroke; at: number } | null;
  /** Số lần chạm vợt trong pha cầu. */
  hits: number;
  /** Người đang giao cầu. */
  server: number;
  score: [number, number];
  /** Nội lực; đầy 100 là cú đập kế tiếp thành đập sấm sét. */
  fever: [number, number];
  verdict: Verdict | null;
  best: { rally: number; speed: number; speedBy: number | null };
  smashes: [number, number];
  seats: SeatPlay[];
  events: MatchEvent[];
  nextEventId: number;
  places: number[] | null;
};

export const IDLE: Buttons = { x: 0, z: 0, shot: null };

export function note(
  state: BadmintonState,
  type: MatchEvent["type"],
  detail: Partial<Pick<MatchEvent, "player" | "stroke" | "quality" | "speed">> = {},
): void {
  const { x, y, z } = state.shuttle;
  state.events.push({
    id: state.nextEventId++,
    tick: state.tick,
    type,
    player: null,
    stroke: null,
    quality: 0,
    speed: 0,
    x,
    y,
    z,
    ...detail,
  });
}

export const halfWidth = (isDoubles: boolean) => (isDoubles ? DOUBLES_HALF : SINGLES_HALF);
/** Khoảng cách tới vạch gần nhất: dương là trong sân. */
export const marginOf = ({ x, z }: Spot, isDoubles: boolean) =>
  Math.min(HALF_LENGTH - Math.abs(x), halfWidth(isDoubles) - Math.abs(z));

/** Tầm với ngang và cao, tính từ chân người đánh. */
export const REACH = { near: 0.75, far: 1.3, high: 2.55, jump: 2.95 };

export const wobble = (rng: Rng) => rng() + rng() + rng() - 1.5;

export type Meeting = Spot & { y: number; time: number; slack: number };
/** Chỗ sớm nhất kịp chạy tới để đón cầu; `slack` là số giây còn dư. */
export function meet(player: Spot, path: Path, team: Team, top: number = REACH.high): Meeting {
  const side = sideOf(team);
  let last: Meeting | null = null;
  for (const [index, spot] of path.entries()) {
    if (spot.x * side < 0.25 || spot.y > top) continue;
    const time = (index + 1) * STEP;
    const need = Math.max(0, Math.hypot(spot.x - player.x, spot.z - player.z) - 0.55) / RUN_SPEED;
    const now = { x: spot.x, y: spot.y, z: spot.z, time, slack: time - need - 0.08 };
    // Tới kịp là đón ngay, cầu càng cao đánh càng hay; không kịp thì lao tới điểm thấp nhất.
    if (now.slack >= 0) return now;
    if (spot.y > 0.35 || !last) last = now;
  }
  return last ?? { x: side * 3, z: 0, y: 0, time: 9, slack: -9 };
}

/** Chỗ đứng chờ giữa hai cú đánh. */
export function homeOf(index: number, isDoubles: boolean, isAttacking = false): Spot {
  const side = sideOf(teamOf(index));
  if (!isDoubles) return { x: side * 3.5, z: 0 };
  // Đánh đôi: đang tấn công thì trước sau, đang đỡ thì đứng ngang.
  const isFront = index >= 2;
  if (isAttacking) return { x: side * (isFront ? 2 : 4.9), z: 0 };
  return { x: side * 3.8, z: (isFront ? 1 : -1) * 1.5 };
}

type Live = Pick<BadmintonState, "stage" | "turn" | "players" | "shuttle" | "isDoubles">;
/** Người của đội đang phải đỡ sẽ đánh quả này. */
export function chaserOf({ turn, players, isDoubles }: Live, path: Path): number {
  if (!isDoubles) return turn;
  const [one, two] = [turn, turn + 2];
  const [a, b] = [meet(players[one]!, path, turn), meet(players[two]!, path, turn)];
  if (a.slack < 0 && b.slack < 0) return a.slack >= b.slack ? one : two;
  const gap = (index: number, to: Spot) =>
    Math.hypot(players[index]!.x - to.x, players[index]!.z - to.z);
  return gap(one, a) <= gap(two, b) ? one : two;
}

/** Buông cần thì người của mình tự chạy tới chỗ cầu, chậm hơn tự lái một chút. */
const HELP = 0.82;
export function guided(state: Live, index: number, stick: Stick): Stick {
  if (Math.hypot(stick.x, stick.z) > 0.15 || state.stage !== "rally") return stick;
  const team = teamOf(index);
  const player = state.players[index]!;
  let goal = homeOf(index, state.isDoubles);
  if (state.turn === team) {
    const path = pathOf(state.shuttle);
    if (chaserOf(state, path) === index) goal = meet(player, path, team);
  }
  return toward(player, goal, HELP);
}

export function toward(from: Spot, to: Spot, pull: number): Stick {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const far = Math.hypot(dx, dz);
  if (far < 0.12) return { x: 0, z: 0 };
  const power = pull * Math.min(1, far / 0.5);
  return { x: (dx / far) * power, z: (dz / far) * power };
}
