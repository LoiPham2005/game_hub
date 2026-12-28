import type { FootballView } from "@/games/football/game";
import { CHEER_TICKS, INTRO_TICKS } from "@/games/football/logic";
import { teamOf, teamOfSeat, type Goal, type MatchEvent } from "@/games/football/match";
import { TICK_MS, type Team } from "@/games/football/pitch";

/** Những chuyện đáng để bình luận viên nói một câu. */
const NOTABLE = ["fire", "save", "burn", "post", "header", "golden"] as const;
type Notable = (typeof NOTABLE)[number];
export type Moment = { id: number; type: Notable; runner: number | null; seat: number | null };

export type Hud = {
  stage: FootballView["stage"];
  seconds: number;
  isGolden: boolean;
  score: [number, number];
  fever: [number, number];
  shots: [number, number];
  /** Phần trăm cầm bóng của đội 0. */
  possession: number;
  goals: Goal[];
  moment: Moment | null;
  /** Đếm ngược trước khi bóng lăn; `null` khi không đếm. */
  countdown: number | null;
  isIntro: boolean;
  isReplay: boolean;
  /** Đội của mình đang làm gì với bóng: quyết định nghĩa của hai nút. */
  role: "ball" | "attack" | "defend";
};

const isNotable = (event: MatchEvent): event is MatchEvent & { type: Notable } =>
  (NOTABLE as readonly string[]).includes(event.type);

/** Phần của khung hình mà chữ trên màn hình cần tới. */
export function hudOf(view: FootballView, you: number | null, isReplay: boolean): Hud {
  const { stage, ball, runners, possession, tick } = view;
  const isIntro = stage === "kickoff" && view.since === 0;
  const left = stage === "kickoff" ? Math.ceil(((view.until - tick) * TICK_MS) / 1000) : null;
  const total = possession[0] + possession[1];
  const event = view.events.findLast(isNotable);
  const mine = you === null ? null : view.seats[you]!.runner;
  const isRival: boolean =
    ball.owner !== null && you !== null && teamOf(ball.owner) !== teamOfSeat(you);
  return {
    stage,
    seconds: Math.max(0, Math.ceil((view.clock * TICK_MS) / 1000)),
    isGolden: view.isGolden,
    score: view.score,
    fever: view.fever.map((value) => Math.floor(value / 4) * 4) as [number, number],
    shots: view.shots,
    possession: total === 0 ? 50 : Math.round((possession[0] / total) * 100),
    goals: view.goals,
    moment: event
      ? {
          id: event.id,
          type: event.type,
          runner: event.runner,
          seat: event.runner === null ? null : runners[event.runner]!.seat,
        }
      : null,
    countdown: left !== null && left <= 3 ? Math.max(1, left) : null,
    isIntro: isIntro && tick < INTRO_TICKS - 60,
    isReplay: isReplay || (stage === "goal" && tick - view.since > CHEER_TICKS),
    role: ball.owner !== null && ball.owner === mine ? "ball" : isRival ? "defend" : "attack",
  };
}

export const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const seatsOf = (team: Team, count: number) =>
  Array.from({ length: count }, (_, seat) => seat).filter((seat) => teamOfSeat(seat) === team);
