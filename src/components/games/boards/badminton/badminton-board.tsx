"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import type { Team } from "@/games/badminton/court";
import type { BadmintonMove, BadmintonView } from "@/games/badminton/game";
import { teamOf, type Verdict } from "@/games/badminton/rally";
import { cn } from "@/lib/cn";
import { seatColor, seatName, type BoardProps } from "../types";
import { useFullStage } from "../use-full-stage";
import { MuteButton } from "../mute-button";
import { BadmintonInput } from "./controls";
import { BadmintonEngine } from "./engine";
import { headlineOf, hudOf, seatsOf, speedText, type Hud } from "./hud";
import { TouchPad } from "./touch-pad";
import "./badminton.css";

const TEAMS: Team[] = [0, 1];

export function BadmintonBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<BadmintonView, BadmintonMove>) {
  const t = useTranslations("games.badminton");
  const stageRef = useRef<HTMLDivElement>(null);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const send = useRef(onMove);
  const [input] = useState(() => new BadmintonInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(view, you));
  const [isBroken, setIsBroken] = useState(false);

  const isPlaying = snapshot.status === "playing";
  const [wantsFull, setWantsFull] = useFullStage(isPlaying, you !== null);
  const isFull = wantsFull && !isBroken;
  const seatCount = view.seats.length;

  const nameOf = (player: number) => {
    if (player >= seatCount) return t("partner");
    return player === you ? t("you") : seatName(snapshot, player);
  };
  const teamName = (team: Team) => seatsOf(team, seatCount).map(nameOf).join(" & ");

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    let engine: BadmintonEngine;
    try {
      engine = new BadmintonEngine({
        stage: stageRef.current!,
        live,
        input,
        you,
        colors: Array.from({ length: seatCount }, (_, seat) =>
          root.getPropertyValue(`--seat-${seat}`).trim(),
        ),
        anchors: anchors.current,
        onMove: (move) => send.current(move),
        // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
        onFrame: (frame) => {
          const next = hudOf(frame, you);
          const key = JSON.stringify(next);
          if (key === shown) return;
          shown = key;
          setHud(next);
        },
      });
    } catch (error) {
      // Trình duyệt tắt WebGL hoặc máy quá cũ.
      console.error("Badminton scene failed to start", error);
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

  const { stage, score, verdict, moment, praise } = hud;

  const isServing = stage === "serve" && hud.server === you;
  const myFever = you === null ? 0 : hud.fever[teamOf(you)];

  return (
    <section className={cn("bd-game", isFull && "bd-full")}>
      <div
        ref={stageRef}
        className="bd-stage"
        role="group"
        aria-label={t("board")}
        data-stage={stage}
      >
        {/* Khung 3D do BadmintonEngine tự đặt vào đây. */}
        {view.players.map((_, player) => (
          <span
            key={player}
            ref={(element) => {
              anchors.current[player] = element;
            }}
            className="bd-anchor"
            style={{ "--seat": seatColor(player) } as CSSProperties}
          >
            {player === you ? (
              praise && (
                <span key={praise.id} className="bd-praise" data-type={praise.type}>
                  {t(praise.type)}
                </span>
              )
            ) : (
              <span className="bd-tag">{nameOf(player)}</span>
            )}
          </span>
        ))}
        {isBroken && <p className="bd-broken">{t("noWebgl")}</p>}

        <div className="bd-score">
          {TEAMS.map((team) => (
            <div
              key={team}
              className="bd-team"
              data-team={team}
              data-serving={teamOf(hud.server) === team && stage !== "intro" && stage !== "over"}
            >
              <span>{teamName(team)}</span>
              <b key={score[team]}>{score[team]}</b>
              <i
                className="bd-fever"
                data-ready={hud.fever[team] >= 100}
                style={{ "--fever": hud.fever[team] / 100 } as CSSProperties}
                title={t("fever")}
              />
            </div>
          ))}
          <p>{hud.isMatchPoint ? t("matchPoint") : t("target", { points: view.target })}</p>
        </div>

        <div className="bd-tools">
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

        {hud.isIntro && (
          <div className="bd-intro" role="status">
            {TEAMS.map((team) => (
              <ul key={team} data-team={team}>
                {seatsOf(team, view.players.length).map((player) => (
                  <li key={player} data-you={player === you}>
                    {player < seatCount && (
                      <Avatar id={snapshot.seats[player]?.avatar ?? "rat"} className="size-8" />
                    )}
                    <span className="truncate">{nameOf(player)}</span>
                  </li>
                ))}
              </ul>
            ))}
            <p>{you === null ? t("watching") : t("goal", { points: view.target })}</p>
          </div>
        )}
        {stage === "serve" && (
          <p className="bd-hint" role="status">
            {isServing ? t("yourServe") : t("theirServe", { name: nameOf(hud.server) })}
          </p>
        )}
        {hud.rally !== null && (
          <p className="bd-rally">
            <b key={hud.rally}>{hud.rally}</b> {t("touches")}
          </p>
        )}
        {moment && stage === "rally" && (
          <p key={moment.id} className="bd-moment" data-type={moment.type} role="status">
            {t(`moments.${moment.type}`, {
              name: moment.player === null ? "" : nameOf(moment.player),
              speed: speedText(moment.speed),
            })}
          </p>
        )}
        {stage === "point" && verdict && (
          <PointBanner
            key={score[0] + score[1]}
            verdict={verdict}
            isHawk={hud.isHawk}
            teamName={teamName}
          />
        )}
        {stage === "over" && <MatchCard hud={hud} nameOf={nameOf} teamName={teamName} />}

        {isPlaying && you !== null && stage !== "over" && (
          <TouchPad input={input} isServing={isServing} isHot={myFever >= 100} />
        )}
      </div>
      {isPlaying && you !== null && <p className="bd-keys">{t("keys")}</p>}
    </section>
  );
}

type TeamName = (team: Team) => string;

function PointBanner({
  verdict,
  isHawk,
  teamName,
}: {
  verdict: Verdict;
  isHawk: boolean;
  teamName: TeamName;
}) {
  const t = useTranslations("games.badminton");
  const { team, hits, margin, reason } = verdict;
  if (isHawk)
    return (
      <div className="bd-hawk" data-in={reason === "in"} role="status">
        <span>{t("hawk")}</span>
        <strong>{t(`calls.${reason}`)}</strong>
        <span>{t("margin", { cm: Math.max(1, Math.round(Math.abs(margin) * 100)) })}</span>
      </div>
    );
  return (
    <div className="bd-point" data-team={team} role="status">
      <strong>{t(`headlines.${headlineOf(verdict)}`)}</strong>
      <p>{t("pointFor", { name: teamName(team), hits })}</p>
    </div>
  );
}

function MatchCard({
  hud: { score, best, smashes },
  nameOf,
  teamName,
}: {
  hud: Hud;
  nameOf: (player: number) => string;
  teamName: TeamName;
}) {
  const t = useTranslations("games.badminton");
  const [one, two] = score;
  return (
    <div className="bd-over" role="status">
      <p className="bd-over-title">
        {one === two ? t("draw") : t("wins", { name: teamName(one > two ? 0 : 1) })}
      </p>
      <p className="bd-over-score">
        <span data-team="0">{one}</span> – <span data-team="1">{two}</span>
      </p>
      <dl>
        <div>
          <dt>{t("longest")}</dt>
          <dd>{t("hits", { hits: best.rally })}</dd>
        </div>
        {best.speedBy !== null && (
          <div>
            <dt>{t("fastest")}</dt>
            <dd>
              {speedText(best.speed)} km/h · {nameOf(best.speedBy)}
            </dd>
          </div>
        )}
        <div>
          <dt>{t("smashes")}</dt>
          <dd>
            {smashes[0]} – {smashes[1]}
          </dd>
        </div>
      </dl>
    </div>
  );
}
