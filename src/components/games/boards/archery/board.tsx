"use client";
import { useTranslations } from "next-intl";
import { Crosshair, Wind } from "lucide-react";
import { LIMIT, type Frame, type Move } from "@/games/archery/logic";
import { playSound } from "../../sound";
import type { BoardProps } from "../types";
import { Arena, useContest } from "../contest";
import { mount } from "./engine";
import "./style.css";

function hud(f: Frame, i: number) {
  const p = f.players[i]!,
    s = p.shot;
  return {
    seconds: Math.max(0, Math.ceil((LIMIT - Math.max(0, f.time - f.start)) / 20)),
    round: f.round,
    total: f.rounds,
    wind: f.wind,
    moving: f.moving,
    meters: f.distance,
    history: p.history,
    steady: p.steady,
    focus: p.focus,
    shot: !!s,
    landed: p.history.length === f.round,
    points: s?.points,
    ring: s?.ring,
    drawing: p.draw >= 0,
    full: p.draw >= 0 && f.time - p.draw >= 23,
    opponent: f.players[i === 0 ? 1 : 0]!.history.length,
  };
}
function cue(a: Frame, b: Frame, i: number) {
  const p = a.players[i]!,
    q = b.players[i]!;
  if (p.shot !== null && q.history.length > p.history.length)
    playSound(q.shot?.ring === 10 ? "cheer" : q.shot?.ring ? "wood" : "aww");
  else if (!p.shot && q.shot) playSound("whoosh");
  else if (!p.steady && q.steady) playSound("shield");
  else if (p.draw === -1 && q.draw >= 0) playSound("charge");
  else if (a.round !== b.round) playSound("bell");
}
export function ArcheryBoard(props: BoardProps<Frame, Move>) {
  const t = useTranslations("games.archery"),
    { h, canvas, active, scores, places, count } = useContest(props, hud, mount, cue);
  return (
    <Arena
      scores={scores}
      places={places}
      count={count}
      snapshot={props.snapshot}
      you={props.you}
      seconds={h.seconds}
    >
      <div
        className="gc-field"
        data-round={h.round}
        data-shot={h.shot}
        data-focus={h.steady}
        data-rival={h.opponent}
      >
        <canvas ref={canvas} aria-label={t("draw")} />
        <div className="ga-wind">
          <b>{t("round", { n: h.round, total: h.total })}</b>
          <span>{h.meters} m</span>
          <span>
            <Wind />
            {h.wind < 0 ? "←" : h.wind > 0 ? "→" : "·"} {Math.abs(h.wind)} m/s
          </span>
          {h.moving && <span>{t("moving")}</span>}
          {h.round === h.total && <em>{t("double")}</em>}
        </div>
        <div className="gc-hint" data-impact={h.landed}>
          {h.shot ? (
            h.landed ? (
              h.points ? (
                (h.ring === 10 ? t("bull") + " " : "") + "+" + h.points
              ) : (
                t("miss")
              )
            ) : (
              t("flying")
            )
          ) : props.you === null ? (
            t("watch")
          ) : h.drawing ? (
            t(h.full ? "full" : "aim")
          ) : (
            <>
              <span>{t("draw")}</span>
              <span>{t("touch")}</span>
            </>
          )}
        </div>
        <div className="ga-error">{t("failed")}</div>
      </div>
      <footer>
        <div className="ga-history">
          {Array.from({ length: h.total }, (_, j) => (
            <b key={j} data-high={(h.history[j] ?? 0) >= 9}>
              {h.history[j] ?? (j === h.total - 1 ? "×2" : "·")}
            </b>
          ))}
        </div>
        {props.you !== null && (
          <button
            disabled={!active || h.shot || !h.focus || h.steady}
            data-on={h.steady}
            onClick={() => props.onMove({ action: "focus", x: 0, y: 0, round: h.round })}
          >
            <Crosshair />
            {h.steady ? t("steady") : t("focus") + " ×" + h.focus}
            <kbd>E</kbd>
          </button>
        )}
      </footer>
    </Arena>
  );
}
