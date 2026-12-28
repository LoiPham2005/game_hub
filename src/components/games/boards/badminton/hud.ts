import { TICK_MS, type Team } from "@/games/badminton/court";
import type { BadmintonView } from "@/games/badminton/game";
import { isMatchPoint } from "@/games/badminton/logic";
import { teamOf, type MatchEvent, type Stroke, type Verdict } from "@/games/badminton/rally";
import { PERFECT } from "@/games/badminton/strokes";

/** Đổi tốc độ trong game ra con số trên bảng điện tử của giải thật. */
export const speedText = (speed: number) => Math.round(speed * 9);

/** Sát vạch chừng này thì gọi mắt diều hâu. */
const CLOSE = 0.35;
const HAWK_FROM = 13;
const HAWK_TO = 46;

export type Moment = {
  id: number;
  type: "smash" | "thunder" | "tape";
  player: number | null;
  speed: number;
};
export type Hud = {
  stage: BadmintonView["stage"];
  score: [number, number];
  fever: [number, number];
  server: number;
  isMatchPoint: boolean;
  /** Đếm chạm khi pha cầu đã dài. */
  rally: number | null;
  moment: Moment | null;
  /** Lời khen cho cú vừa đánh của mình. */
  praise: { id: number; type: "perfect" | "whiff" } | null;
  verdict: Verdict | null;
  isHawk: boolean;
  isIntro: boolean;
  best: BadmintonView["best"];
  smashes: [number, number];
};

const isSmash = (stroke: Stroke | null) => stroke === "smash" || stroke === "thunder";

/** Pha cầu sát vạch: máy quay soi vào chỗ cầu rơi. */
export const isHawkTime = ({ stage, verdict, tick, since }: BadmintonView, at = tick) =>
  stage === "point" &&
  verdict !== null &&
  verdict.reason !== "net" &&
  Math.abs(verdict.margin) < CLOSE &&
  at - since >= HAWK_FROM &&
  at - since < HAWK_TO;

function momentOf({ events }: BadmintonView): Moment | null {
  const event = events.findLast(
    ({ type, stroke }) => type === "tape" || (type === "hit" && isSmash(stroke)),
  );
  if (!event) return null;
  const { id, type, stroke, player, speed } = event;
  return { id, type: type === "tape" ? "tape" : (stroke as "smash" | "thunder"), player, speed };
}

/** Phần của khung hình mà chữ trên màn hình cần tới. */
export function hudOf(view: BadmintonView, you: number | null): Hud {
  const { stage, tick, until, hits } = view;
  const left = Math.ceil(((until - tick) * TICK_MS) / 1000);
  const isMine = (event: MatchEvent) =>
    you !== null &&
    event.player === you &&
    ((event.type === "hit" && event.quality >= PERFECT) || event.type === "whiff");
  const mine = view.events.findLast(isMine);
  return {
    stage,
    score: view.score,
    fever: view.fever.map((value) => Math.floor(value / 4) * 4) as [number, number],
    server: view.server,
    isMatchPoint: stage !== "over" && stage !== "point" && isMatchPoint(view),
    rally: stage === "rally" && hits >= 6 ? hits : null,
    moment: momentOf(view),
    praise: mine ? { id: mine.id, type: mine.type === "whiff" ? "whiff" : "perfect" } : null,
    verdict: view.verdict,
    isHawk: isHawkTime(view),
    isIntro: stage === "intro" && left > 1,
    best: view.best,
    smashes: view.smashes,
  };
}

/** Tên cú đánh ăn điểm, để băng chữ nói cho đúng. */
export function headlineOf({ reason, stroke }: Verdict) {
  if (reason !== "in") return reason;
  if (isSmash(stroke)) return "smash";
  if (stroke === "drop" || stroke === "net") return "drop";
  return stroke === "serve" ? "ace" : "in";
}

export const seatsOf = (team: Team, count: number) =>
  Array.from({ length: count }, (_, seat) => seat).filter((seat) => teamOf(seat) === team);
