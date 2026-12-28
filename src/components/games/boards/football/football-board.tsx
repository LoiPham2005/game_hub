"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import type { FootballMove, FootballView } from "@/games/football/game";
import { slotOf, teamOfSeat, type Goal } from "@/games/football/match";
import type { Team } from "@/games/football/pitch";
import { cn } from "@/lib/cn";
import { seatColor, seatName, type BoardProps } from "../types";
import { useFullStage } from "../use-full-stage";
import { MuteButton } from "../mute-button";
import { FootballInput } from "./controls";
import { FootballEngine } from "./engine";
import { clockText, hudOf, seatsOf, type Hud } from "./hud";
import { SHIRT_NUMBERS } from "./shirts";
import { TouchPad } from "./touch-pad";
import "./football.css";

const TEAMS: Team[] = [0, 1];

export function FootballBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<FootballView, FootballMove>) {
  const t = useTranslations("games.football");
  const stageRef = useRef<HTMLDivElement>(null);
  const radar = useRef<HTMLCanvasElement>(null);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const send = useRef(onMove);
  const [input] = useState(() => new FootballInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(view, you, false));
  const [isBroken, setIsBroken] = useState(false);

  const isPlaying = snapshot.status === "playing";
  const [wantsFull, setWantsFull] = useFullStage(isPlaying, you !== null);
  const isFull = wantsFull && !isBroken;
  const seatCount = view.seats.length;
  const myTeam = you === null ? null : teamOfSeat(you);

  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const runnerName = (runner: number, seat: number | null) =>
    seat === null ? t("shirt", { number: SHIRT_NUMBERS[slotOf(runner)]! }) : nameOf(seat);

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    let engine: FootballEngine;
    try {
      engine = new FootballEngine({
        stage: stageRef.current!,
        radar: radar.current!,
        live,
        input,
        you,
        colors: Array.from({ length: seatCount }, (_, seat) =>
          root.getPropertyValue(`--seat-${seat}`).trim(),
        ),
        anchors: anchors.current,
        onMove: (move) => send.current(move),
        // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
        onFrame: (frame, isReplay) => {
          const next = hudOf(frame, you, isReplay);
          const key = JSON.stringify(next);
          if (key === shown) return;
          shown = key;
          setHud(next);
        },
      });
    } catch (error) {
      // Trình duyệt tắt WebGL hoặc máy quá cũ.
      console.error("Football scene failed to start", error);
      const timer = setTimeout(() => setIsBroken(true));
      return () => clearTimeout(timer);
    }
    const unlisten = input.listen(() => engine.isPlaying);
    return () => {
      unlisten();
      input.release();
      engine.stop();
    };
  }, [live, input, you, seatCount]);

  const { stage, goals, moment } = hud;
  const goal = goals.at(-1);

  return (
    <section className={cn("fb-game", isFull && "fb-full")}>
      <div
        ref={stageRef}
        className="fb-stage"
        role="group"
        aria-label={t("board")}
        data-stage={stage}
      >
        {/* Khung 3D do FootballEngine tự đặt vào đây. */}
        {view.seats.map((_, seat) => (
          <span
            key={seat}
            ref={(element) => {
              anchors.current[seat] = element;
            }}
            className="fb-anchor"
            data-self={seat === you}
            style={{ "--seat": seatColor(seat) } as CSSProperties}
          >
            <span className="fb-tag">{nameOf(seat)}</span>
            {seat === you && (
              <>
                <i className="fb-stamina" />
                <i className="fb-charge" />
              </>
            )}
          </span>
        ))}
        {isBroken && <p className="fb-broken">{t("noWebgl")}</p>}

        <div className="fb-score" data-golden={hud.isGolden}>
          {TEAMS.map((team) => (
            <div key={team} className="fb-team" data-team={team}>
              <span>{t(`teams.${team}`)}</span>
              <b key={hud.score[team]}>{hud.score[team]}</b>
              <i
                className="fb-fever"
                data-ready={hud.fever[team] >= 100}
                style={{ "--fever": hud.fever[team] / 100 } as CSSProperties}
                title={t("fever")}
              />
            </div>
          ))}
          <p className="fb-clock" role="timer" data-low={hud.seconds <= 15 && stage === "play"}>
            {clockText(hud.seconds)}
          </p>
        </div>
        {hud.isGolden && stage !== "over" && <p className="fb-golden">{t("golden")}</p>}

        <div className="fb-tools">
          <MuteButton />
          <button
            type="button"
            hidden={!isPlaying || isBroken}
            aria-label={t(isFull ? "shrink" : "expand")}
            title={t(isFull ? "shrink" : "expand")}
            onClick={() => setWantsFull(!isFull)}
          >
            {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
        </div>

        <canvas ref={radar} className="fb-radar" aria-hidden="true" data-off={stage !== "play"} />

        {hud.isIntro && (
          <div className="fb-intro" role="status">
            {TEAMS.map((team) => (
              <div key={team} data-team={team}>
                <b>{t(`teams.${team}`)}</b>
                <ul>
                  {seatsOf(team, seatCount).map((seat) => (
                    <li key={seat} data-you={seat === you}>
                      <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} className="size-7" />
                      <span className="truncate">{nameOf(seat)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p>{myTeam === null ? t("watching") : t(`playFor.${myTeam}`)}</p>
          </div>
        )}
        {!hud.isIntro && hud.countdown !== null && (
          <p key={hud.countdown} className="fb-count">
            {hud.countdown}
          </p>
        )}
        {hud.isReplay && <p className="fb-replay">{t("replay")}</p>}
        {stage === "goal" && goal && (
          <GoalBanner key={goals.length} goal={goal} isSmall={hud.isReplay} nameOf={runnerName} />
        )}
        {moment && stage === "play" && (
          <p key={moment.id} className="fb-moment" data-type={moment.type} role="status">
            {t(`moments.${moment.type}`, {
              name: moment.runner === null ? "" : runnerName(moment.runner, moment.seat),
            })}
          </p>
        )}
        {stage === "over" && <FullTime hud={hud} nameOf={runnerName} />}

        {isPlaying && you !== null && stage !== "over" && (
          <TouchPad input={input} role={hud.role} />
        )}
      </div>
      {isPlaying && you !== null && <p className="fb-keys">{t("keys")}</p>}
    </section>
  );
}

type NameOf = (runner: number, seat: number | null) => string;

function GoalBanner({ goal, isSmall, nameOf }: { goal: Goal; isSmall: boolean; nameOf: NameOf }) {
  const t = useTranslations("games.football");
  return (
    <div className="fb-goal" data-team={goal.team} data-small={isSmall} role="status">
      <strong>{t(goal.isOwn ? "ownGoal" : "goal")}</strong>
      <p>
        {nameOf(goal.runner, goal.seat)} · {clockText(goal.second)}
        {goal.assist !== null && (
          <span>
            {t("assist", { name: t("shirt", { number: SHIRT_NUMBERS[slotOf(goal.assist)]! }) })}
          </span>
        )}
      </p>
    </div>
  );
}

function FullTime({ hud, nameOf }: { hud: Hud; nameOf: NameOf }) {
  const t = useTranslations("games.football");
  const [red, blue] = hud.score;
  const rows = [
    [t("possession"), `${hud.possession}%`, `${100 - hud.possession}%`],
    [t("shots"), hud.shots[0], hud.shots[1]],
  ] as const;
  return (
    <div className="fb-over" role="status">
      <p className="fb-over-title">
        {red === blue ? t("draw") : t("teamWins", { team: t(`teams.${red > blue ? 0 : 1}`) })}
      </p>
      <p className="fb-over-score">
        <span data-team="0">{red}</span> – <span data-team="1">{blue}</span>
      </p>
      {hud.goals.length > 0 && (
        <ul className="fb-scorers">
          {hud.goals.slice(-6).map((goal, index) => (
            <li key={index} data-team={goal.team}>
              ⚽ {nameOf(goal.runner, goal.seat)} {goal.isOwn && t("ownShort")}{" "}
              {clockText(goal.second)}
            </li>
          ))}
        </ul>
      )}
      <table>
        <tbody>
          {rows.map(([label, one, two]) => (
            <tr key={label}>
              <td>{one}</td>
              <th scope="row">{label}</th>
              <td>{two}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
